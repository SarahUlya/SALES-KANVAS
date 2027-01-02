import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, SumberPiutang } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { lockPlanForUpdate } from '../plan/plan-lock.helper';
import {
  CreateKartuPiutangOutletDto,
  UpdateKartuPiutangOutletDto,
} from './dto/create-kartu-piutang.dto';

async function lockInvoiceForUpdate(
  tx: Prisma.TransactionClient,
  idInvoice: number,
): Promise<void> {
  const rows = await tx.$queryRaw<Array<{ id_invoice: number }>>`
    SELECT "id_invoice"
    FROM "invoice_outlet"
    WHERE "id_invoice" = ${idInvoice}
    FOR UPDATE
  `;

  if (rows.length === 0) {
    throw new NotFoundException('Invoice tidak ditemukan');
  }
}

async function lockKartuPiutangForUpdate(
  tx: Prisma.TransactionClient,
  idPiutang: number,
): Promise<void> {
  const rows = await tx.$queryRaw<Array<{ id_piutang: number }>>`
    SELECT "id_piutang"
    FROM "kartu_piutang_outlet"
    WHERE "id_piutang" = ${idPiutang}
    FOR UPDATE
  `;

  if (rows.length === 0) {
    throw new NotFoundException('Data kartu piutang outlet tidak ditemukan');
  }
}

@Injectable()
export class KartuPiutangOutletService {
  constructor(private readonly prisma: PrismaService) { }

  async create(dto: CreateKartuPiutangOutletDto) {
    const preReadInvoice = await this.prisma.invoiceOutlet.findUnique({
      where: { id_invoice: dto.id_invoice },
      select: { id_invoice: true, id_rencana: true, status: true },
    });

    if (!preReadInvoice) {
      throw new NotFoundException('Invoice tidak ditemukan');
    }

    return this.prisma.$transaction(async (tx) => {
      if (preReadInvoice.id_rencana !== null) {
        await lockPlanForUpdate(tx, preReadInvoice.id_rencana);
      }

      await lockInvoiceForUpdate(tx, dto.id_invoice);

      const invoice = await tx.invoiceOutlet.findUnique({
        where: { id_invoice: dto.id_invoice },
      });

      if (!invoice) {
        throw new NotFoundException('Invoice tidak ditemukan');
      }

      if (invoice.id_rencana !== preReadInvoice.id_rencana) {
        throw new BadRequestException(
          'Plan Invoice berubah. Muat ulang data dan coba lagi.',
        );
      }

      if (invoice.status !== 'KREDIT') {
        throw new BadRequestException(
          'Hanya invoice KREDIT yang dapat digunakan untuk membuat piutang',
        );
      }

      const outlet = await tx.outlet.findUnique({
        where: { id_outlet: dto.id_outlet },
      });

      if (!outlet) {
        throw new NotFoundException('Outlet tidak ditemukan');
      }

      return tx.kartuPiutangOutlet.create({
        data: {
          id_outlet: dto.id_outlet,
          id_invoice: dto.id_invoice,
          tanggal: new Date(dto.tanggal),
          debit: dto.debit,
          kredit: dto.kredit,
          sumber: SumberPiutang.MANUAL,
          keterangan: dto.keterangan,
        },
        include: {
          outlet: true,
          invoice: true,
        },
      });
    });
  }

  async findAll() {
    return this.prisma.kartuPiutangOutlet.findMany({
      include: {
        outlet: true,
        invoice: true,
      },
      orderBy: {
        id_piutang: 'desc',
      },
    });
  }

  async findOne(id: number) {
    const piutang = await this.prisma.kartuPiutangOutlet.findUnique({
      where: { id_piutang: id },
      include: {
        outlet: true,
        invoice: true,
        pembayaranInvoice: true,
      },
    });

    if (!piutang) {
      throw new NotFoundException(
        'Data kartu piutang outlet tidak ditemukan',
      );
    }

    return piutang;
  }

  async getSummary() {
    const kreditInvoices = await this.prisma.invoiceOutlet.findMany({
      where: { status: 'KREDIT' },
      include: {
        outlet: true,
        rencanaKanvas: true,
        pembayaranInvoice: {
          orderBy: { tanggal: 'asc' },
        },
      },
      orderBy: { id_invoice: 'desc' },
    });

    return kreditInvoices.map((inv) => {
      const totalTagihan = Number(inv.total);
      const totalPembayaran = inv.pembayaranInvoice.reduce(
        (sum, p) => sum + Number(p.jumlah),
        0,
      );
      const sisaPiutang = Math.max(0, totalTagihan - totalPembayaran);

      let statusPembayaran = 'BELUM BAYAR';
      if (totalPembayaran >= totalTagihan && totalTagihan > 0) {
        statusPembayaran = 'LUNAS';
      } else if (totalPembayaran > 0) {
        statusPembayaran = 'DIBAYAR SEBAGIAN';
      }

      return {
        id_invoice: inv.id_invoice,
        tanggal: inv.tanggal,
        id_outlet: inv.id_outlet,
        outlet: inv.outlet,
        id_rencana: inv.id_rencana,
        rencanaKanvas: inv.rencanaKanvas,
        total_tagihan: totalTagihan,
        total_pembayaran: totalPembayaran,
        sisa_piutang: sisaPiutang,
        status_pembayaran: statusPembayaran,
        riwayat_pembayaran: inv.pembayaranInvoice.map((p) => ({
          id_pembayaran: p.id_pembayaran,
          tanggal: p.tanggal,
          jumlah: Number(p.jumlah),
          metode: p.metode,
        })),
      };
    });
  }

  async update(
    id: number,
    dto: UpdateKartuPiutangOutletDto,
  ) {
    const preReadPiutang = await this.prisma.kartuPiutangOutlet.findUnique({
      where: { id_piutang: id },
      select: { id_invoice: true, sumber: true },
    });

    if (!preReadPiutang) {
      throw new NotFoundException('Data kartu piutang outlet tidak ditemukan');
    }

    if (preReadPiutang.sumber !== SumberPiutang.MANUAL) {
      throw new BadRequestException(
        'Hanya catatan piutang manual yang dapat diubah',
      );
    }

    const targetInvoiceId = dto.id_invoice ?? preReadPiutang.id_invoice;

    if (targetInvoiceId === null) {
      throw new BadRequestException(
        'Catatan piutang harus memiliki invoice',
      );
    }

    const [oldInvoicePre, targetInvoicePre] = await Promise.all([
      preReadPiutang.id_invoice !== null
        ? this.prisma.invoiceOutlet.findUnique({
            where: { id_invoice: preReadPiutang.id_invoice },
            select: { id_invoice: true, id_rencana: true },
          })
        : Promise.resolve(null),
      this.prisma.invoiceOutlet.findUnique({
        where: { id_invoice: targetInvoiceId },
        select: { id_invoice: true, id_rencana: true },
      }),
    ]);

    if (!targetInvoicePre) {
      throw new NotFoundException('Invoice tidak ditemukan');
    }

    return this.prisma.$transaction(async (tx) => {
      const planIds = [
        ...new Set(
          [oldInvoicePre?.id_rencana, targetInvoicePre.id_rencana].filter(
            (planId): planId is number => planId !== null && planId !== undefined,
          ),
        ),
      ].sort((a, b) => a - b);

      for (const planId of planIds) {
        await lockPlanForUpdate(tx, planId);
      }

      const invoiceIds = [
        ...new Set(
          [preReadPiutang.id_invoice, targetInvoiceId].filter(
            (invId): invId is number => invId !== null && invId !== undefined,
          ),
        ),
      ].sort((a, b) => a - b);

      for (const invId of invoiceIds) {
        await lockInvoiceForUpdate(tx, invId);
      }

      await lockKartuPiutangForUpdate(tx, id);

      const existing = await tx.kartuPiutangOutlet.findUnique({
        where: { id_piutang: id },
        include: {
          outlet: true,
          invoice: true,
        },
      });

      if (!existing) {
        throw new NotFoundException('Data kartu piutang outlet tidak ditemukan');
      }

      if (existing.sumber !== SumberPiutang.MANUAL) {
        throw new BadRequestException(
          'Hanya catatan piutang manual yang dapat diubah',
        );
      }

      if (existing.id_invoice !== preReadPiutang.id_invoice) {
        throw new BadRequestException(
          'Invoice sumber piutang berubah. Muat ulang data dan coba lagi.',
        );
      }

      const invoice = await tx.invoiceOutlet.findUnique({
        where: { id_invoice: targetInvoiceId },
      });

      if (!invoice) {
        throw new NotFoundException('Invoice tidak ditemukan');
      }

      if (invoice.id_rencana !== targetInvoicePre.id_rencana) {
        throw new BadRequestException(
          'Plan Invoice tujuan berubah. Muat ulang data dan coba lagi.',
        );
      }

      if (invoice.status !== 'KREDIT') {
        throw new BadRequestException(
          'Hanya invoice KREDIT yang dapat digunakan untuk membuat piutang',
        );
      }

      if (dto.id_outlet !== undefined) {
        const outlet = await tx.outlet.findUnique({
          where: { id_outlet: dto.id_outlet },
        });

        if (!outlet) {
          throw new NotFoundException('Outlet tidak ditemukan');
        }
      }

      return tx.kartuPiutangOutlet.update({
        where: { id_piutang: id },
        data: {
          ...(dto.id_outlet !== undefined && {
            id_outlet: dto.id_outlet,
          }),
          ...(dto.id_invoice !== undefined && {
            id_invoice: dto.id_invoice,
          }),
          ...(dto.tanggal !== undefined && {
            tanggal: new Date(dto.tanggal),
          }),
          ...(dto.debit !== undefined && {
            debit: dto.debit,
          }),
          ...(dto.kredit !== undefined && {
            kredit: dto.kredit,
          }),
          ...(dto.keterangan !== undefined && {
            keterangan: dto.keterangan,
          }),
        },
        include: {
          outlet: true,
          invoice: true,
        },
      });
    });
  }

  async remove(id: number) {
    const preReadPiutang = await this.prisma.kartuPiutangOutlet.findUnique({
      where: { id_piutang: id },
      select: { id_invoice: true, sumber: true },
    });

    if (!preReadPiutang) {
      throw new NotFoundException('Data kartu piutang outlet tidak ditemukan');
    }

    if (preReadPiutang.sumber !== SumberPiutang.MANUAL) {
      throw new BadRequestException(
        'Hanya catatan piutang manual yang dapat dihapus',
      );
    }

    const invoicePre = preReadPiutang.id_invoice !== null
      ? await this.prisma.invoiceOutlet.findUnique({
          where: { id_invoice: preReadPiutang.id_invoice },
          select: { id_invoice: true, id_rencana: true },
        })
      : null;

    return this.prisma.$transaction(async (tx) => {
      if (invoicePre?.id_rencana !== null && invoicePre?.id_rencana !== undefined) {
        await lockPlanForUpdate(tx, invoicePre.id_rencana);
      }

      if (preReadPiutang.id_invoice !== null) {
        await lockInvoiceForUpdate(tx, preReadPiutang.id_invoice);
      }

      await lockKartuPiutangForUpdate(tx, id);

      const existing = await tx.kartuPiutangOutlet.findUnique({
        where: { id_piutang: id },
      });

      if (!existing) {
        throw new NotFoundException('Data kartu piutang outlet tidak ditemukan');
      }

      if (existing.sumber !== SumberPiutang.MANUAL) {
        throw new BadRequestException(
          'Hanya catatan piutang manual yang dapat dihapus',
        );
      }

      if (existing.id_invoice !== preReadPiutang.id_invoice) {
        throw new BadRequestException(
          'Invoice sumber piutang berubah. Muat ulang data dan coba lagi.',
        );
      }

      return tx.kartuPiutangOutlet.delete({
        where: { id_piutang: id },
      });
    });
  }
}
