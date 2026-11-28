
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '@prisma/client';
import {
  CreateReturDto,
  UpdateReturDto,
} from './dto/create-retur.dto';

@Injectable()
export class ReturService {
  constructor(private readonly prisma: PrismaService) { }


  async create(dto: CreateReturDto) {
    return this.prisma.$transaction(async (tx) => {
      const plan = await tx.rencanaKanvas.findUnique({
        where: { id_rencana: dto.id_rencana },
      });

      if (!plan) {
        throw new NotFoundException('Plan tidak ditemukan');
      }

      const planOutlet = await tx.detailRencanaKanvas.findFirst({
        where: {
          id_rencana: dto.id_rencana,
          id_outlet: dto.id_outlet,
        },
      });

      if (!planOutlet) {
        throw new BadRequestException(
          'Outlet tidak terdaftar pada Plan yang dipilih',
        );
      }

      for (const item of dto.detailRetur) {
        const batch = await tx.batchProduk.findUnique({
          where: { id_batch: item.id_batch },
          select: { id_produk: true },
        });

        if (!batch) {
          throw new NotFoundException(
            `Batch ${item.id_batch} tidak ditemukan`,
          );
        }

        if (batch.id_produk !== item.id_produk) {
          throw new BadRequestException(
            `Produk tidak sesuai dengan batch ${item.id_batch}`,
          );
        }
      }

      const retur = await tx.invoiceReturProduk.create({
        data: {
          id_rencana: dto.id_rencana,
          id_outlet: dto.id_outlet,
          tanggal: new Date(dto.tanggal),
          jenis_transaksi: dto.jenis_transaksi,
          alasan: dto.alasan,
          status: dto.status,
          detailRetur: {
            create: dto.detailRetur.map((item) => ({
              id_produk: item.id_produk,
              id_batch: item.id_batch,
              qty: item.qty,
              harga: item.harga,
            })),
          },
        },
        include: {
          invoice: true,
          detailRetur: {
            include: {
              produk: true,
              batch: true,
            },
          },
        },
      });

      let totalRetur = new Prisma.Decimal(0);

      for (const detail of retur.detailRetur) {
        const nilaiDetail = new Prisma.Decimal(detail.harga).mul(
          detail.qty,
        );

        totalRetur = totalRetur.add(nilaiDetail);

        await tx.stokSales.upsert({
          where: {
            id_rencana_id_batch_kondisi: {
              id_rencana: dto.id_rencana,
              id_batch: detail.id_batch,
              kondisi: 'RETUR',
            },
          },
          create: {
            id_rencana: dto.id_rencana,
            id_batch: detail.id_batch,
            kondisi: 'RETUR',
            stok: detail.qty,
          },
          update: {
            stok: { increment: detail.qty },
          },
        });

        await tx.mutasiStokSales.create({
          data: {
            id_rencana: dto.id_rencana,
            id_batch: detail.id_batch,
            kondisi: 'RETUR',
            jenis: 'MASUK',
            qty: detail.qty,
            id_detail_retur: detail.id_detail_retur,
            idempotency_key: `retur-detail:${detail.id_detail_retur}`,
            keterangan: `Retur produk Plan ${dto.id_rencana}`,
          },
        });
      }

      if (dto.jenis_transaksi === 'KREDIT') {
        await tx.kartuPiutangOutlet.create({
          data: {
            id_outlet: dto.id_outlet,
            id_retur: retur.id_retur,
            tanggal: new Date(dto.tanggal),
            debit: new Prisma.Decimal(0),
            kredit: totalRetur,
            keterangan: `Pengurangan piutang dari retur #${retur.id_retur}`,
          },
        });
      }

      return retur;
    });
  }


  async findAll() {
    return this.prisma.invoiceReturProduk.findMany({
      include: {
        invoice: true,
        detailRetur: {
          include: {
            produk: true,
            batch: true,
          },
        },
      },
      orderBy: {
        id_retur: 'desc',
      },
    });
  }

  async findOne(id: number) {
    const retur = await this.prisma.invoiceReturProduk.findUnique({
      where: { id_retur: id },
      include: {
        invoice: true,
        detailRetur: {
          include: {
            produk: true,
            batch: true,
          },
        },
      },
    });

    if (!retur) {
      throw new NotFoundException('Data retur tidak ditemukan');
    }

    return retur;
  }

  async update(id: number, dto: UpdateReturDto) {
    await this.findOne(id);

    return this.prisma.invoiceReturProduk.update({
      where: { id_retur: id },
      data: {
        alasan: dto.alasan,
      },
      include: {
        invoice: true,
        detailRetur: {
          include: {
            produk: true,
            batch: true,
          },
        },
      },
    });
  }

  async remove(id: number) {
    await this.findOne(id);

    throw new BadRequestException(
      'Penghapusan retur langsung tidak didukung karena retur sudah memengaruhi stok dan piutang',
    );
  }
}
