
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreatePembayaranInvoiceDto,
  UpdatePembayaranInvoiceDto,
} from './dto/create-pembayaran-invoice.dto';
import { Prisma } from '@prisma/client';
import { createPembayaranInvoice } from './pembayaran-invoice.helper';
import { lockPlanForUpdate } from '../plan/plan-lock.helper';

@Injectable()
export class PembayaranInvoiceService {
  constructor(private readonly prisma: PrismaService) { }

  async create(dto: CreatePembayaranInvoiceDto, idempotencyKey: string) {
    const fingerprint = this.createFingerprint(dto);
    const existing = await this.findReceipt(idempotencyKey);
    if (existing) {
      return this.replayReceipt(existing, fingerprint);
    }

    const maxAttempts = 3;
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      try {
        return await this.prisma.$transaction(
          async (tx) => {
            await tx.pembayaranInvoiceIdempotencyReceipt.create({
              data: {
                idempotency_key: idempotencyKey,
                fingerprint,
                response_snapshot: {},
              },
            });

            const invoice = await tx.invoiceOutlet.findUnique({
              where: { id_invoice: dto.id_invoice },
            });

            if (!invoice) {
              throw new NotFoundException('Invoice tidak ditemukan');
            }

            await lockPlanForUpdate(tx, invoice.id_rencana);

            const plan = await tx.rencanaKanvas.findUnique({
              where: { id_rencana: invoice.id_rencana },
              select: { status: true },
            });

            if (plan?.status === 'BATAL') {
              throw new BadRequestException(
                'Pembayaran tidak dapat dibuat untuk Invoice dari Plan yang sudah dibatalkan',
              );
            }

            if (invoice.status !== 'KREDIT') {
              throw new BadRequestException(
                'Pembayaran piutang hanya berlaku untuk Invoice KREDIT',
              );
            }

            const pembayaranSebelumnya =
              await tx.pembayaranInvoice.aggregate({
                where: { id_invoice: dto.id_invoice },
                _sum: { jumlah: true },
              });

            const totalDibayar = new Prisma.Decimal(
              pembayaranSebelumnya._sum.jumlah ?? 0,
            );

            const totalInvoice = new Prisma.Decimal(invoice.total);
            const jumlahPembayaran = new Prisma.Decimal(dto.jumlah);
            const sisaTagihan = totalInvoice.minus(totalDibayar);

            if (jumlahPembayaran.greaterThan(sisaTagihan)) {
              throw new BadRequestException(
                `Pembayaran melebihi sisa tagihan. Sisa tagihan: ${sisaTagihan.toString()}`,
              );
            }

            const pembayaran = await createPembayaranInvoice(tx, {
              id_invoice: dto.id_invoice,
              tanggal: new Date(dto.tanggal),
              jumlah: jumlahPembayaran,
              metode: dto.metode,
            });

            await tx.kartuPiutangOutlet.create({
              data: {
                id_outlet: invoice.id_outlet,
                id_invoice: invoice.id_invoice,
                id_pembayaran: pembayaran.id_pembayaran,
                tanggal: pembayaran.tanggal,
                debit: 0,
                kredit: pembayaran.jumlah,
                sumber: 'PEMBAYARAN',
                keterangan: `Pembayaran Invoice Outlet #${invoice.id_invoice}`,
              },
            });

            const responseSnapshot: Prisma.InputJsonValue = JSON.parse(
              JSON.stringify(pembayaran),
            );
            await tx.pembayaranInvoiceIdempotencyReceipt.update({
              where: { idempotency_key: idempotencyKey },
              data: { response_snapshot: responseSnapshot },
            });

            return responseSnapshot;
          },
          {
            isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
          },
        );
      } catch (error) {
        if (this.isPrismaError(error, 'P2002')) {
          const receipt = await this.findReceipt(idempotencyKey);
          if (receipt) {
            return this.replayReceipt(receipt, fingerprint);
          }
          throw error;
        }

        if (this.isPrismaError(error, 'P2034')) {
          const receipt = await this.findReceipt(idempotencyKey);
          if (receipt) {
            return this.replayReceipt(receipt, fingerprint);
          }
          if (attempt < maxAttempts - 1) {
            continue;
          }
        }

        throw error;
      }
    }

    throw new Error('Pembayaran invoice transaction retry limit exceeded');
  }

  private createFingerprint(dto: CreatePembayaranInvoiceDto): string {
    const canonicalPayload = JSON.stringify({
      id_invoice: dto.id_invoice,
      tanggal: dto.tanggal,
      jumlah: dto.jumlah,
      metode: dto.metode,
    });

    return createHash('sha256').update(canonicalPayload).digest('hex');
  }

  private findReceipt(idempotencyKey: string) {
    return this.prisma.pembayaranInvoiceIdempotencyReceipt.findUnique({
      where: { idempotency_key: idempotencyKey },
    });
  }

  private replayReceipt(
    receipt: {
      fingerprint: string;
      response_snapshot: Prisma.JsonValue;
    },
    fingerprint: string,
  ) {
    if (receipt.fingerprint !== fingerprint) {
      throw new ConflictException(
        'Idempotency-Key sudah digunakan dengan payload berbeda',
      );
    }

    return receipt.response_snapshot;
  }

  private isPrismaError(
    error: unknown,
    code: string,
  ): error is Prisma.PrismaClientKnownRequestError {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === code
    );
  }

  async findAll() {
    return this.prisma.pembayaranInvoice.findMany({
      include: {
        invoice: true,
      },
      orderBy: {
        id_pembayaran: 'desc',
      },
    });
  }

  async findOne(id: number) {
    const pembayaran = await this.prisma.pembayaranInvoice.findUnique({
      where: { id_pembayaran: id },
      include: {
        invoice: true,
      },
    });

    if (!pembayaran) {
      throw new NotFoundException('Pembayaran invoice tidak ditemukan');
    }

    return pembayaran;
  }


  async update(
    id: number,
    dto: UpdatePembayaranInvoiceDto,
  ) {
    return this.prisma.$transaction(
      async (tx) => {
        const existingBeforeLock = await tx.pembayaranInvoice.findUnique({
          where: { id_pembayaran: id },
          include: {
            invoice: true,
            kartuPiutang: true,
          },
        });

        if (!existingBeforeLock) {
          throw new NotFoundException(
            'Pembayaran invoice tidak ditemukan',
          );
        }

        const invoiceId = dto.id_invoice ?? existingBeforeLock.id_invoice;

        const targetInvoiceBeforeLock = await tx.invoiceOutlet.findUnique({
          where: { id_invoice: invoiceId },
        });

        if (!targetInvoiceBeforeLock) {
          throw new NotFoundException('Invoice tidak ditemukan');
        }

        const planIds = [
          ...new Set([
            existingBeforeLock.invoice.id_rencana,
            targetInvoiceBeforeLock.id_rencana,
          ]),
        ].sort((left, right) => left - right);

        for (const planId of planIds) {
          await lockPlanForUpdate(tx, planId);
        }

        const targetPlans = await tx.rencanaKanvas.findMany({
          where: { id_rencana: { in: planIds } },
          select: { status: true },
        });

        if (targetPlans.some((p) => p.status === 'BATAL')) {
          throw new BadRequestException(
            'Pembayaran tidak dapat diubah untuk Invoice dari Plan yang sudah dibatalkan',
          );
        }

        const existing = await tx.pembayaranInvoice.findUnique({
          where: { id_pembayaran: id },
          include: {
            invoice: true,
            kartuPiutang: true,
          },
        });

        if (!existing) {
          throw new NotFoundException(
            'Pembayaran invoice tidak ditemukan',
          );
        }

        if (
          existing.id_invoice !== existingBeforeLock.id_invoice ||
          existing.invoice.id_rencana !==
            existingBeforeLock.invoice.id_rencana
        ) {
          throw new BadRequestException(
            'Invoice sumber pembayaran berubah. Muat ulang data dan coba lagi.',
          );
        }

        const invoice = await tx.invoiceOutlet.findUnique({
          where: { id_invoice: invoiceId },
        });

        if (!invoice) {
          throw new NotFoundException('Invoice tidak ditemukan');
        }

        if (invoice.id_rencana !== targetInvoiceBeforeLock.id_rencana) {
          throw new BadRequestException(
            'Plan Invoice tujuan berubah. Muat ulang data dan coba lagi.',
          );
        }

        if (invoice.status !== 'KREDIT') {
          throw new BadRequestException(
            'Pembayaran piutang hanya berlaku untuk Invoice KREDIT',
          );
        }

        const pembayaranLain =
          await tx.pembayaranInvoice.aggregate({
            where: {
              id_invoice: invoiceId,
              id_pembayaran: { not: id },
            },
            _sum: { jumlah: true },
          });

        const totalDibayarLain = new Prisma.Decimal(
          pembayaranLain._sum.jumlah ?? 0,
        );

        const totalInvoice = new Prisma.Decimal(invoice.total);
        const jumlahPembayaran = new Prisma.Decimal(
          dto.jumlah ?? existing.jumlah,
        );

        const sisaTagihan = totalInvoice.minus(totalDibayarLain);

        if (jumlahPembayaran.greaterThan(sisaTagihan)) {
          throw new BadRequestException(
            `Pembayaran melebihi sisa tagihan. Sisa tagihan: ${sisaTagihan.toString()}`,
          );
        }

        const tanggalPembayaran =
          dto.tanggal !== undefined
            ? new Date(dto.tanggal)
            : existing.tanggal;

        const pembayaran = await tx.pembayaranInvoice.update({
          where: { id_pembayaran: id },
          data: {
            ...(dto.id_invoice !== undefined && {
              id_invoice: invoiceId,
            }),
            ...(dto.tanggal !== undefined && {
              tanggal: tanggalPembayaran,
            }),
            ...(dto.jumlah !== undefined && {
              jumlah: jumlahPembayaran,
            }),
            ...(dto.metode !== undefined && {
              metode: dto.metode,
            }),
          },
          include: {
            invoice: true,
          },
        });

        const dataPiutang = {
          id_outlet: invoice.id_outlet,
          id_invoice: invoice.id_invoice,
          tanggal: tanggalPembayaran,
          debit: 0,
          kredit: jumlahPembayaran,
          sumber: 'PEMBAYARAN' as const,
          keterangan: `Pembayaran Invoice Outlet #${invoice.id_invoice}`,
        };

        if (existing.kartuPiutang) {
          await tx.kartuPiutangOutlet.update({
            where: {
              id_piutang: existing.kartuPiutang.id_piutang,
            },
            data: dataPiutang,
          });
        } else {
          await tx.kartuPiutangOutlet.create({
            data: {
              ...dataPiutang,
              id_pembayaran: id,
            },
          });
        }

        return pembayaran;
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      },
    );
  }


  async remove(id: number) {
    return this.prisma.$transaction(
      async (tx) => {
        const pembayaranBeforeLock = await tx.pembayaranInvoice.findUnique({
          where: { id_pembayaran: id },
        });

        if (!pembayaranBeforeLock) {
          throw new NotFoundException(
            'Pembayaran invoice tidak ditemukan',
          );
        }

        const invoiceBeforeLock = await tx.invoiceOutlet.findUnique({
          where: { id_invoice: pembayaranBeforeLock.id_invoice },
        });

        if (!invoiceBeforeLock) {
          throw new NotFoundException('Invoice tidak ditemukan');
        }

        await lockPlanForUpdate(tx, invoiceBeforeLock.id_rencana);

        const targetPlan = await tx.rencanaKanvas.findUnique({
          where: { id_rencana: invoiceBeforeLock.id_rencana },
          select: { status: true },
        });

        if (targetPlan?.status === 'BATAL') {
          throw new BadRequestException(
            'Pembayaran tidak dapat dihapus untuk Invoice dari Plan yang sudah dibatalkan',
          );
        }

        const pembayaran = await tx.pembayaranInvoice.findUnique({
          where: { id_pembayaran: id },
        });

        if (!pembayaran) {
          throw new NotFoundException(
            'Pembayaran invoice tidak ditemukan',
          );
        }

        if (pembayaran.id_invoice !== pembayaranBeforeLock.id_invoice) {
          throw new BadRequestException(
            'Invoice pembayaran berubah. Muat ulang data dan coba lagi.',
          );
        }

        const invoice = await tx.invoiceOutlet.findUnique({
          where: { id_invoice: pembayaran.id_invoice },
        });

        if (!invoice) {
          throw new NotFoundException('Invoice tidak ditemukan');
        }

        if (invoice.id_rencana !== invoiceBeforeLock.id_rencana) {
          throw new BadRequestException(
            'Plan Invoice berubah. Muat ulang data dan coba lagi.',
          );
        }

        await tx.kartuPiutangOutlet.deleteMany({
          where: { id_pembayaran: id },
        });

        return tx.pembayaranInvoice.delete({
          where: { id_pembayaran: id },
        });
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      },
    );
  }

}
