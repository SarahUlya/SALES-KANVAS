
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateProdukInDto,
  UpdateProdukInDto,
} from './dto/create-produk-in.dto';

@Injectable()
export class ProdukInService {
  constructor(private readonly prisma: PrismaService) { }


  async create(dto: CreateProdukInDto) {
    return this.prisma.$transaction(async (tx) => {
      const qtyByBatch = new Map<number, { id_produk: number; qty: number }>();
      for (const detail of dto.detailProdukIn) {
        const current = qtyByBatch.get(detail.id_batch);
        qtyByBatch.set(detail.id_batch, {
          id_produk: detail.id_produk,
          qty: (current?.qty ?? 0) + detail.qty,
        });
      }

      // 1. Validasi total qty per batch sebelum membuat transaksi
      for (const [id_batch, requested] of qtyByBatch) {
        const batch = await tx.batchProduk.findUnique({
          where: { id_batch },
        });

        if (!batch) {
          throw new NotFoundException(
            `Batch ${id_batch} tidak ditemukan`,
          );
        }

        const productMismatch = dto.detailProdukIn.some(
          (detail) =>
            detail.id_batch === id_batch &&
            detail.id_produk !== batch.id_produk,
        );
        if (productMismatch || batch.id_produk !== requested.id_produk) {
          throw new NotFoundException(
            `Produk tidak sesuai dengan batch ${id_batch}`,
          );
        }

        if (batch.stok < requested.qty) {
          throw new BadRequestException(
            `Stok batch ${batch.kode_batch ?? batch.id_batch} tidak cukup. ` +
            `Tersedia ${batch.stok}, diminta ${requested.qty}`,
          );
        }
      }

      // 2. Buat transaksi Produk Masuk beserta detailnya
      const produkIn = await tx.produkIn.create({
        data: {
          id_gudang: dto.id_gudang,
          tanggal: new Date(dto.tanggal),
          jenis_transaksi: dto.jenis_transaksi,
          ...(dto.source_type !== undefined && {
            source_type: dto.source_type,
          }),
          keterangan: dto.keterangan,
          detailProdukIn: {
            create: dto.detailProdukIn.map((detail) => ({
              id_produk: detail.id_produk,
              id_batch: detail.id_batch,
              qty: detail.qty,
            })),
          },
        },
        include: {
          gudang: true,
          detailProdukIn: {
            include: { produk: true, batch: true },
          },
        },
      });

      // 3. Kurangi batch secara bersyarat; kegagalan membatalkan seluruh transaksi.
      for (const [id_batch, requested] of qtyByBatch) {
        const result = await tx.batchProduk.updateMany({
          where: {
            id_batch,
            stok: { gte: requested.qty },
          },
          data: { stok: { decrement: requested.qty } },
        });

        if (result.count !== 1) {
          throw new BadRequestException(
            `Stok batch ${id_batch} tidak cukup atau berubah. Silakan coba lagi.`,
          );
        }
      }

      // 4. Tambah stok gudang tujuan dan catat mutasi tiap detail.
      for (const detail of dto.detailProdukIn) {
        await tx.stokGudang.upsert({
          where: {
            id_batch_id_gudang: {
              id_batch: detail.id_batch,
              id_gudang: dto.id_gudang,
            },
          },
          create: {
            id_batch: detail.id_batch,
            id_gudang: dto.id_gudang,
            stok: detail.qty,
          },
          update: {
            stok: { increment: detail.qty },
          },
        });

        await tx.mutasiBatch.create({
          data: {
            id_produk: detail.id_produk,
            id_gudang: dto.id_gudang,
            id_batch: detail.id_batch,
            tanggal: new Date(dto.tanggal),
            stok_masuk: detail.qty,
            stok_keluar: 0,
            keterangan:
              dto.keterangan ?? `Produk masuk #${produkIn.id_produk_in}`,
          },
        });
      }

      return produkIn;
    });
  }


  findAll() {
    return this.prisma.produkIn.findMany({
      orderBy: { id_produk_in: 'desc' },
      include: {
        gudang: true,
        detailProdukIn: {
          include: {
            produk: true,
            batch: true,
          },
        },
      },
    });
  }

  async findOne(id: number) {
    const data = await this.prisma.produkIn.findUnique({
      where: { id_produk_in: id },
      include: {
        gudang: true,
        detailProdukIn: {
          include: {
            produk: true,
            batch: true,
          },
        },
      },
    });

    if (!data) {
      throw new NotFoundException('Produk In tidak ditemukan');
    }

    const detailDenganStok = await Promise.all(
      data.detailProdukIn.map(async (detail) => {
        const stokGudang = await this.prisma.stokGudang.findUnique({
          where: {
            id_batch_id_gudang: {
              id_batch: detail.id_batch,
              id_gudang: data.id_gudang,
            },
          },
          select: {
            stok: true,
          },
        });

        return {
          ...detail,
          stok_tersedia: stokGudang?.stok ?? 0,
        };
      }),
    );

    return {
      ...data,
      detailProdukIn: detailDenganStok,
    };
  }

  async update(id: number, dto: UpdateProdukInDto) {
    if (dto.detailProdukIn !== undefined) {
      throw new BadRequestException(
        'Detail Produk In tidak dapat diubah karena rekonsiliasi stok dan mutasi belum didukung.',
      );
    }

    const existing = await this.findOne(id);
    if (dto.id_gudang !== undefined && dto.id_gudang !== existing.id_gudang) {
      throw new BadRequestException(
        'Gudang transaksi tidak dapat diubah setelah stok diproses.',
      );
    }

    return this.prisma.produkIn.update({
      where: { id_produk_in: id },
      data: {
        ...(dto.id_gudang !== undefined && {
          id_gudang: dto.id_gudang,
        }),
        ...(dto.tanggal !== undefined && {
          tanggal: new Date(dto.tanggal),
        }),
        ...(dto.jenis_transaksi !== undefined && {
          jenis_transaksi: dto.jenis_transaksi,
        }),
        ...(dto.source_type !== undefined && {
          source_type: dto.source_type,
        }),
        ...(dto.keterangan !== undefined && {
          keterangan: dto.keterangan,
        }),
      },
      include: {
        gudang: true,
        detailProdukIn: {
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

    return this.prisma.produkIn.delete({
      where: { id_produk_in: id },
    });
  }
}
