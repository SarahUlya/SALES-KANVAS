
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateInvoiceDto } from './dto/create-invoice.dto';
import { FindAllInvoiceDto } from './dto/find-all-invoice.dto';

@Injectable()
export class InvoiceService {
  constructor(private readonly prisma: PrismaService) { }

  async create(dto: CreateInvoiceDto, idempotencyKey?: string) {
    if (idempotencyKey) {
      const existing = await this.findByIdempotencyKey(idempotencyKey);
      if (existing) return existing;
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const [plan, outlet, batches] = await Promise.all([
          tx.rencanaKanvas.findUnique({
            where: { id_rencana: dto.id_rencana },
            select: { id_rencana: true },
          }),
          tx.outlet.findUnique({
            where: { id_outlet: dto.id_outlet },
            select: { id_outlet: true },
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

        if (!outlet) {
          throw new NotFoundException('Outlet tidak ditemukan');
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

        const total = dto.detailInvoice.reduce(
          (sum, detail) => sum + detail.qty * detail.harga,
          0,
        );
        const invoice = await tx.invoiceOutlet.create({
          data: {
            id_outlet: dto.id_outlet,
            id_rencana: dto.id_rencana,
            idempotency_key: idempotencyKey,
            tanggal: new Date(dto.tanggal),
            status: dto.status,
            total,
            jenis_transaksi: dto.jenis_transaksi,
            detailInvoice: {
              create: dto.detailInvoice.map((detail) => ({
                id_produk: detail.id_produk,
                id_batch: detail.id_batch,
                qty: detail.qty,
                harga: detail.harga,
                subtotal: detail.qty * detail.harga,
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

        if (invoice.jenis_transaksi === 'KREDIT') {
          await tx.kartuPiutangOutlet.create({
            data: {
              id_outlet: invoice.id_outlet,
              id_invoice: invoice.id_invoice,
              tanggal: invoice.tanggal,
              debit: invoice.total,
              kredit: 0,
              keterangan: `Piutang dari Invoice Outlet #${invoice.id_invoice}`,
            },
          });
        }

        return invoice;
      });
    } catch (error) {
      if (
        idempotencyKey &&
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const existing = await this.findByIdempotencyKey(idempotencyKey);
        if (existing) return existing;
      }

      throw error;
    }
  }

  private findByIdempotencyKey(idempotencyKey: string) {
    return this.prisma.invoiceOutlet.findUnique({
      where: { idempotency_key: idempotencyKey },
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

}
