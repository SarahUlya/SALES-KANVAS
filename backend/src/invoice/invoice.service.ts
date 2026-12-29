
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash } from 'crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateInvoiceDto } from './dto/create-invoice.dto';
import { FindAllInvoiceDto } from './dto/find-all-invoice.dto';
import { createPembayaranInvoice } from '../pembayaran-invoice/pembayaran-invoice.helper';
import { PLAN_STATUS } from '../plan/plan.dto';
import { lockPlanForUpdate } from '../plan/plan-lock.helper';

type InvoiceFingerprintSource = {
  id_outlet: number;
  id_rencana: number;
  tanggal: string | Date;
  status: string;
  detailInvoice: Array<{
    id_produk: number;
    id_batch: number;
    qty: number;
  }>;
};

@Injectable()
export class InvoiceService {
  constructor(private readonly prisma: PrismaService) { }

  async create(dto: CreateInvoiceDto, idempotencyKey: string) {
    const fingerprint = this.createFingerprint(dto);
    const existing = await this.findByIdempotencyKey(idempotencyKey);
    if (existing) return this.replayOrConflict(existing, fingerprint);

    try {
      return await this.prisma.$transaction(async (tx) => {
        await lockPlanForUpdate(tx, dto.id_rencana);

        const [plan, outlet, batches] = await Promise.all([
          tx.rencanaKanvas.findUnique({
            where: { id_rencana: dto.id_rencana },
            select: { id_rencana: true, status: true },
          }),
          tx.outlet.findUnique({
            where: { id_outlet: dto.id_outlet },
            select: {
              id_outlet: true,
              id_tipe_harga: true,
              tipeHarga: { select: { is_active: true } },
            },
          }),
          tx.batchProduk.findMany({
            where: {
              id_batch: {
                in: [
                  ...new Set(
                    dto.detailInvoice.map((detail) => detail.id_batch),
                  ),
                ],
              },
            },
            select: { id_batch: true, id_produk: true },
          }),
        ]);

        if (!plan) {
          throw new NotFoundException('Plan tidak ditemukan');
        }

        if (plan.status !== PLAN_STATUS.KOMPLIT) {
          throw new BadRequestException(
            'Invoice baru hanya dapat dibuat untuk Plan berstatus KOMPLIT',
          );
        }

        if (!outlet) {
          throw new NotFoundException('Outlet tidak ditemukan');
        }

        if (outlet.id_tipe_harga === null) {
          throw new BadRequestException(
            `Outlet ${outlet.id_outlet} belum memiliki tipe harga`,
          );
        }

        if (outlet.tipeHarga?.is_active !== true) {
          throw new BadRequestException(
            `Tipe Harga ${outlet.id_tipe_harga} pada Outlet ${outlet.id_outlet} tidak aktif; Invoice baru tidak dapat dibuat`,
          );
        }

        const batchById = new Map(
          batches.map((batch) => [batch.id_batch, batch.id_produk]),
        );
        for (const detail of dto.detailInvoice) {
          const batchProductId = batchById.get(detail.id_batch);
          if (batchProductId === undefined) {
            throw new NotFoundException(
              `Batch Produk ${detail.id_batch} tidak ditemukan`,
            );
          }
          if (batchProductId !== detail.id_produk) {
            throw new BadRequestException(
              `Batch ${detail.id_batch} tidak sesuai dengan produk ${detail.id_produk}`,
            );
          }
        }

        const productIds = [
          ...new Set(dto.detailInvoice.map((detail) => detail.id_produk)),
        ];
        const masterPrices = await tx.produkHarga.findMany({
          where: {
            id_tipe_harga: outlet.id_tipe_harga,
            id_produk: { in: productIds },
          },
          select: { id_produk: true, harga: true },
        });
        const priceByProduct = new Map<number, Prisma.Decimal>();
        for (const masterPrice of masterPrices) {
          if (priceByProduct.has(masterPrice.id_produk)) {
            throw new BadRequestException(
              `Terdapat lebih dari satu harga untuk produk ${masterPrice.id_produk} dan tipe harga ${outlet.id_tipe_harga}`,
            );
          }
          priceByProduct.set(
            masterPrice.id_produk,
            new Prisma.Decimal(masterPrice.harga),
          );
        }

        const pricedDetails = dto.detailInvoice.map((detail) => {
          const harga = priceByProduct.get(detail.id_produk);
          if (harga === undefined) {
            throw new BadRequestException(
              `Harga untuk produk ${detail.id_produk} pada tipe harga ${outlet.id_tipe_harga} tidak tersedia`,
            );
          }

          return {
            id_produk: detail.id_produk,
            id_batch: detail.id_batch,
            qty: detail.qty,
            harga,
            subtotal: harga.mul(detail.qty),
          };
        });
        const total = pricedDetails.reduce(
          (sum, detail) => sum.add(detail.subtotal),
          new Prisma.Decimal(0),
        );

        const invoice = await tx.invoiceOutlet.create({
          data: {
            id_outlet: dto.id_outlet,
            id_rencana: dto.id_rencana,
            idempotency_key: idempotencyKey,
            tanggal: new Date(dto.tanggal),
            status: dto.status,
            total,
            jenis_transaksi: dto.status,
            detailInvoice: {
              create: pricedDetails.map((detail) => ({
                id_produk: detail.id_produk,
                id_batch: detail.id_batch,
                qty: detail.qty,
                harga: detail.harga,
                subtotal: detail.subtotal,
              })),
            },
          },
          include: {
            outlet: true,
            rencanaKanvas: true,
            detailInvoice: {
              include: {
                produk: true,
                batch: true,
              },
            },
          },
        });

        for (const detail of invoice.detailInvoice) {
          const stockUpdate = await tx.stokSales.updateMany({
            where: {
              id_rencana: invoice.id_rencana,
              id_batch: detail.id_batch,
              kondisi: 'NORMAL',
              stok: { gte: detail.qty },
            },
            data: {
              stok: { decrement: detail.qty },
            },
          });

          if (stockUpdate.count !== 1) {
            throw new BadRequestException(
              `Stok Sales batch ${detail.id_batch} tidak cukup`,
            );
          }

          await tx.mutasiStokSales.create({
            data: {
              id_rencana: invoice.id_rencana,
              id_batch: detail.id_batch,
              kondisi: 'NORMAL',
              jenis: 'KELUAR',
              qty: detail.qty,
              id_detail_invoice: detail.id_detail_invoice,
              idempotency_key: `invoice-detail:${detail.id_detail_invoice}`,
              keterangan: `Invoice Outlet #${invoice.id_invoice}`,
            },
          });
        }

        if (invoice.status === 'KREDIT') {
          await tx.kartuPiutangOutlet.create({
            data: {
              id_outlet: invoice.id_outlet,
              id_invoice: invoice.id_invoice,
              tanggal: invoice.tanggal,
              debit: invoice.total,
              kredit: 0,
              sumber: 'INVOICE_AWAL',
              keterangan: `Piutang dari Invoice Outlet #${invoice.id_invoice}`,
            },
          });
        } else {
          await createPembayaranInvoice(tx, {
            id_invoice: invoice.id_invoice,
            tanggal: invoice.tanggal,
            jumlah: invoice.total,
            metode: 'CASH',
          });
        }

        return invoice;
      });
    } catch (error) {
      if (this.isPrismaUniqueConflict(error)) {
        const existing = await this.findByIdempotencyKey(idempotencyKey);
        if (existing) return this.replayOrConflict(existing, fingerprint);
      }

      throw error;
    }
  }

  private createFingerprint(source: InvoiceFingerprintSource): string {
    const date = new Date(source.tanggal);
    if (Number.isNaN(date.getTime())) {
      throw new BadRequestException('Tanggal invoice tidak valid');
    }

    const canonicalPayload = JSON.stringify({
      id_outlet: source.id_outlet,
      id_rencana: source.id_rencana,
      tanggal: date.toISOString().slice(0, 10),
      status: source.status,
      detailInvoice: source.detailInvoice.map((detail) => ({
        id_produk: detail.id_produk,
        id_batch: detail.id_batch,
        qty: detail.qty,
      })),
    });

    return createHash('sha256').update(canonicalPayload).digest('hex');
  }

  private replayOrConflict(
    existing: Prisma.InvoiceOutletGetPayload<{
      include: {
        outlet: true;
        rencanaKanvas: true;
        detailInvoice: {
          include: {
            produk: true;
            batch: true;
          };
        };
      };
    }>,
    fingerprint: string,
  ) {
    if (this.createFingerprint(existing) !== fingerprint) {
      throw new ConflictException(
        'Idempotency-Key sudah digunakan dengan payload berbeda',
      );
    }

    return existing;
  }

  private isPrismaUniqueConflict(
    error: unknown,
  ): error is Prisma.PrismaClientKnownRequestError {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    );
  }

  private findByIdempotencyKey(idempotencyKey: string) {
    return this.prisma.invoiceOutlet.findUnique({
      where: { idempotency_key: idempotencyKey },
      include: {
        outlet: true,
        rencanaKanvas: true,
        detailInvoice: {
          orderBy: { id_detail_invoice: 'asc' },
          include: {
            produk: true,
            batch: true,
          },
        },
      },
    });
  }

  async findAll(query: FindAllInvoiceDto) {
    const { page, limit, search } = query;
    const where: Prisma.InvoiceOutletWhereInput = {
      ...(search && {
        outlet: {
          nama_outlet: {
            contains: search,
            mode: 'insensitive',
          },
        },
      }),
    };

    const [items, total] = await Promise.all([
      this.prisma.invoiceOutlet.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { id_invoice: 'desc' },
        include: {
          outlet: true,
          rencanaKanvas: true,
          detailInvoice: {
            include: {
              produk: true,
              batch: true,
            },
          },
        },
      }),
      this.prisma.invoiceOutlet.count({ where }),
    ]);

    return {
      items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: number) {
    const invoice = await this.prisma.invoiceOutlet.findUnique({
      where: { id_invoice: id },
      include: {
        outlet: true,
        rencanaKanvas: true,
        detailInvoice: {
          include: {
            produk: true,
            batch: true,
          },
        },
      },
    });

    if (!invoice) {
      throw new NotFoundException('Invoice tidak ditemukan');
    }

    return invoice;
  }

  async cancelStockInTransaction(
    tx: Prisma.TransactionClient,
    invoiceId: number,
  ): Promise<void> {
    const invoice = await tx.invoiceOutlet.findUnique({
      where: { id_invoice: invoiceId },
      include: {
        detailInvoice: true,
      },
    });

    if (!invoice) {
      throw new NotFoundException('Invoice tidak ditemukan');
    }

    for (const detail of invoice.detailInvoice) {
      const sourceMutations = await tx.mutasiStokSales.findMany({
        where: {
          id_detail_invoice: detail.id_detail_invoice,
          kondisi: 'NORMAL',
          jenis: 'KELUAR',
          reversal_of_id: null,
        },
        select: {
          id_mutasi_stok_sales: true,
          id_rencana: true,
          id_batch: true,
          kondisi: true,
          qty: true,
        },
      });

      if (sourceMutations.length === 0) {
        throw new BadRequestException(
          `Mutasi keluar Stok Sales untuk detail Invoice #${detail.id_detail_invoice} tidak ditemukan`,
        );
      }

      if (sourceMutations.length > 1) {
        throw new BadRequestException(
          `Detail Invoice #${detail.id_detail_invoice} memiliki mutasi keluar Stok Sales yang ganda`,
        );
      }

      const sourceMutation = sourceMutations[0];

      if (
        sourceMutation.id_rencana !== invoice.id_rencana ||
        sourceMutation.id_batch !== detail.id_batch ||
        sourceMutation.qty !== detail.qty
      ) {
        throw new BadRequestException(
          `Mutasi keluar Stok Sales tidak cocok dengan detail Invoice #${detail.id_detail_invoice}`,
        );
      }

      const existingReversal = await tx.mutasiStokSales.findFirst({
        where: {
          reversal_of_id: sourceMutation.id_mutasi_stok_sales,
        },
        select: { id_mutasi_stok_sales: true },
      });

      if (existingReversal) {
        throw new BadRequestException(
          `Mutasi Invoice #${invoice.id_invoice} sudah memiliki pembatalan Stok Sales`,
        );
      }

      const stockUpdate = await tx.stokSales.updateMany({
        where: {
          id_rencana: invoice.id_rencana,
          id_batch: detail.id_batch,
          kondisi: 'NORMAL',
        },
        data: {
          stok: { increment: detail.qty },
        },
      });

      if (stockUpdate.count !== 1) {
        throw new BadRequestException(
          `Stok Sales untuk Plan ${invoice.id_rencana} batch ${detail.id_batch} tidak cukup untuk memulihkan stok Invoice`,
        );
      }

      await tx.mutasiStokSales.create({
        data: {
          id_rencana: invoice.id_rencana,
          id_batch: detail.id_batch,
          kondisi: 'NORMAL',
          jenis: 'MASUK',
          qty: detail.qty,
          id_detail_invoice: detail.id_detail_invoice,
          reversal_of_id: sourceMutation.id_mutasi_stok_sales,
          idempotency_key: `invoice-cancel:${sourceMutation.id_mutasi_stok_sales}`,
          keterangan: `Pembatalan Invoice Outlet #${invoice.id_invoice}`,
        },
      });
    }
  }

}
