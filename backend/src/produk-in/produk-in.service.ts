
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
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
      const isKanvasReturn = dto.source_type === 'SALES_KANVAS';
      const sourceIds: number[] = [];
      const sourceDetailsById = new Map<
        number,
        {
          id_detail_out: number;
          id_produk: number;
          id_batch: number;
          qty: number;
          produkOut: {
            id_rencana: number;
            source_type: string | null;
            status: string;
          };
        }
      >();

      if (isKanvasReturn) {
        for (const detail of dto.detailProdukIn) {
          if (detail.id_detail_out === undefined) {
            throw new BadRequestException(
              'Setiap retur SALES_KANVAS harus merujuk detail Produk Out asal',
            );
          }
          sourceIds.push(detail.id_detail_out);
        }

        const orderedSourceIds = [...new Set(sourceIds)].sort(
          (left, right) => left - right,
        );
        const lockedSources = await tx.$queryRaw<
          Array<{ id_detail_out: number }>
        >`
          SELECT "id_detail_out"
          FROM "detail_produk_out"
          WHERE "id_detail_out" IN (${Prisma.join(orderedSourceIds)})
          ORDER BY "id_detail_out"
          FOR UPDATE
        `;
        if (lockedSources.length !== orderedSourceIds.length) {
          throw new NotFoundException(
            'Satu atau lebih detail Produk Out sumber tidak ditemukan',
          );
        }

        const sourceDetails = await tx.detailProdukOut.findMany({
          where: { id_detail_out: { in: orderedSourceIds } },
          include: {
            produkOut: {
              select: {
                id_rencana: true,
                source_type: true,
                status: true,
              },
            },
          },
        });

        for (const source of sourceDetails) {
          if (
            source.produkOut.source_type !== 'SALES_KANVAS' ||
            source.produkOut.status !== 'DRAFT'
          ) {
            throw new BadRequestException(
              `Detail Produk Out ${source.id_detail_out} bukan sumber kanvas yang dapat diretur`,
            );
          }

          sourceDetailsById.set(source.id_detail_out, source);
        }
      }

      const details = dto.detailProdukIn.map((detail) => {
        if (!isKanvasReturn) {
          return {
            id_produk: detail.id_produk,
            id_batch: detail.id_batch,
            id_detail_out: undefined,
            qty: detail.qty,
          };
        }

        const id_detail_out = detail.id_detail_out;
        if (id_detail_out === undefined) {
          throw new BadRequestException(
            'Setiap retur SALES_KANVAS harus merujuk detail Produk Out asal',
          );
        }
        const source = sourceDetailsById.get(id_detail_out);
        if (!source) {
          throw new NotFoundException(
            `Detail Produk Out ${id_detail_out} tidak ditemukan`,
          );
        }
        if (
          source.id_produk !== detail.id_produk ||
          source.id_batch !== detail.id_batch
        ) {
          throw new BadRequestException(
            `Produk dan batch harus sesuai dengan detail Produk Out ${source.id_detail_out}`,
          );
        }

        return {
          id_produk: source.id_produk,
          id_batch: source.id_batch,
          id_detail_out: source.id_detail_out,
          qty: detail.qty,
        };
      });

      const qtyByBatch = new Map<number, { id_produk: number; qty: number }>();
      for (const detail of details) {
        const current = qtyByBatch.get(detail.id_batch);
        qtyByBatch.set(detail.id_batch, {
          id_produk: detail.id_produk,
          qty: (current?.qty ?? 0) + detail.qty,
        });
      }

      if (!isKanvasReturn) {
        for (const [id_batch, requested] of qtyByBatch) {
          const batch = await tx.batchProduk.findUnique({
            where: { id_batch },
          });

          if (!batch) {
            throw new NotFoundException(
              `Batch ${id_batch} tidak ditemukan`,
            );
          }

          const productMismatch = details.some(
            (detail) =>
              detail.id_batch === id_batch &&
              detail.id_produk !== batch.id_produk,
          );
          if (productMismatch || batch.id_produk !== requested.id_produk) {
            throw new NotFoundException(
              `Produk tidak sesuai dengan batch ${id_batch}`,
            );
          }

          // if (batch.stok < requested.qty) {
          //   throw new BadRequestException(
          //     `Stok batch ${batch.kode_batch ?? batch.id_batch} tidak cukup. ` +
          //       `Tersedia ${batch.stok}, diminta ${requested.qty}`,
          //   );
          // }
        }
      }

      if (isKanvasReturn) {
        const qtyBySource = new Map<number, number>();
        for (const detail of details) {
          const id_detail_out = detail.id_detail_out;
          if (id_detail_out === undefined) {
            throw new BadRequestException(
              'Setiap retur SALES_KANVAS harus merujuk detail Produk Out asal',
            );
          }
          qtyBySource.set(
            id_detail_out,
            (qtyBySource.get(id_detail_out) ?? 0) + detail.qty,
          );
        }

        for (const [id_detail_out, requestedQty] of qtyBySource) {
          const source = sourceDetailsById.get(id_detail_out);
          if (!source) {
            throw new NotFoundException(
              `Detail Produk Out ${id_detail_out} tidak ditemukan`,
            );
          }
          const returned = await tx.detailProdukIn.aggregate({
            where: {
              id_detail_out,
              produkIn: { status: 'POSTED' },
            },
            _sum: { qty: true },
          });
          const alreadyReturned = returned._sum.qty ?? 0;
          if (alreadyReturned + requestedQty > source.qty) {
            throw new BadRequestException(
              `Retur detail Produk Out ${id_detail_out} melebihi sisa qty. ` +
              `Tersedia ${source.qty - alreadyReturned}, diminta ${requestedQty}`,
            );
          }
        }
      }

      const produkIn = await tx.produkIn.create({
        data: {
          id_gudang: dto.id_gudang,
          tanggal: new Date(dto.tanggal),
          jenis_transaksi: dto.jenis_transaksi,
          status: 'POSTED',
          ...(dto.source_type !== undefined && {
            source_type: dto.source_type,
          }),
          keterangan: dto.keterangan,
          detailProdukIn: {
            create: details.map((detail) => ({
              id_produk: detail.id_produk,
              id_batch: detail.id_batch,
              ...(detail.id_detail_out !== undefined && {
                id_detail_out: detail.id_detail_out,
              }),
              qty: detail.qty,
            })),
          },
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

      if (!isKanvasReturn) {
        for (const [id_batch, requested] of qtyByBatch) {
          const result = await tx.batchProduk.updateMany({
            where: { id_batch },
            data: { stok: { increment: requested.qty } },
          });

          if (result.count !== 1) {
            throw new NotFoundException(
              `Batch ${id_batch} tidak ditemukan`,
            );
          }
        }
      }

      for (const createdDetail of produkIn.detailProdukIn) {
        const detail = {
          id_produk: createdDetail.id_produk,
          id_batch: createdDetail.id_batch,
          id_detail_out: createdDetail.id_detail_out,
          qty: createdDetail.qty,
        };
        if (isKanvasReturn) {
          const id_detail_out = detail.id_detail_out;
          if (id_detail_out === null) {
            throw new BadRequestException(
              'Detail retur tidak memiliki sumber Produk Out',
            );
          }
          const source = sourceDetailsById.get(id_detail_out);
          if (!source) {
            throw new NotFoundException(
              `Detail Produk Out ${id_detail_out} tidak ditemukan`,
            );
          }
          const salesUpdate = await tx.stokSales.updateMany({
            where: {
              id_rencana: source.produkOut.id_rencana,
              id_batch: detail.id_batch,
              stok: { gte: detail.qty },
            },
            data: { stok: { decrement: detail.qty } },
          });

          if (salesUpdate.count !== 1) {
            throw new BadRequestException(
              `Stok Sales Plan ${source.produkOut.id_rencana}, batch ${detail.id_batch} tidak cukup`,
            );
          }
        }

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

        const mutasiBatch = await tx.mutasiBatch.create({
          data: {
            id_produk: detail.id_produk,
            id_gudang: dto.id_gudang,
            id_batch: detail.id_batch,
            id_detail_in: createdDetail.id_detail_in,
            tanggal: new Date(dto.tanggal),
            stok_masuk: detail.qty,
            stok_keluar: 0,
            keterangan:
              dto.keterangan ?? `Produk masuk #${produkIn.id_produk_in}`,
          },
        });

        if (isKanvasReturn) {
          const id_detail_out = detail.id_detail_out;
          if (id_detail_out === null) {
            throw new BadRequestException(
              'Detail retur tidak memiliki sumber Produk Out',
            );
          }
          const source = sourceDetailsById.get(id_detail_out);
          if (!source) {
            throw new NotFoundException(
              `Detail Produk Out ${id_detail_out} tidak ditemukan`,
            );
          }
          await tx.mutasiStokSales.create({
            data: {
              id_rencana: source.produkOut.id_rencana,
              id_batch: detail.id_batch,
              jenis: 'KELUAR',
              qty: detail.qty,
              id_detail_in: createdDetail.id_detail_in,
              idempotency_key: `produk-in-return-detail:${createdDetail.id_detail_in}`,
              keterangan: `Retur Produk In #${produkIn.id_produk_in}`,
            },
          });
        }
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
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
      SELECT id_produk_in
      FROM produk_in
      WHERE id_produk_in = ${id}
      FOR UPDATE
    `;
      const produkIn = await tx.produkIn.findUnique({
        where: { id_produk_in: id },
        include: {
          detailProdukIn: {
            include: {
              mutasiBatchSources: {
                include: {
                  reversals: true,
                },
              },
            },
          },
        },
      });
      if (!produkIn) {
        throw new NotFoundException('Produk In tidak ditemukan');
      }

      if (produkIn.status === 'BATAL') {
        throw new BadRequestException('Produk In sudah dibatalkan');
      }

      if (produkIn.source_type !== 'PRODUKSI') {
        throw new BadRequestException(
          'Pembatalan sumber selain PRODUKSI belum didukung',
        );
      }

      for (const detail of produkIn.detailProdukIn) {
        const mutasiAsal = detail.mutasiBatchSources.find(
          (mutasi) =>
            mutasi.reversal_of_id === null &&
            mutasi.stok_masuk === detail.qty &&
            mutasi.stok_keluar === 0,
        );

        if (!mutasiAsal) {
          throw new BadRequestException(
            `Mutasi asal detail ${detail.id_detail_in} tidak ditemukan`,
          );
        }

        if (mutasiAsal.reversals.length > 0) {
          throw new BadRequestException(
            `Mutasi detail ${detail.id_detail_in} sudah dibalik`,
          );
        }

        const batchUpdated = await tx.batchProduk.updateMany({
          where: {
            id_batch: detail.id_batch,
            stok: { gte: detail.qty },
          },
          data: {
            stok: { decrement: detail.qty },
          },
        });

        if (batchUpdated.count !== 1) {
          throw new BadRequestException(
            `Stok batch ${detail.id_batch} tidak mencukupi untuk pembatalan`,
          );
        }

        const gudangUpdated = await tx.stokGudang.updateMany({
          where: {
            id_batch: detail.id_batch,
            id_gudang: produkIn.id_gudang,
            stok: { gte: detail.qty },
          },
          data: {
            stok: { decrement: detail.qty },
          },
        });

        if (gudangUpdated.count !== 1) {
          throw new BadRequestException(
            `Stok gudang untuk batch ${detail.id_batch} tidak mencukupi`,
          );
        }

        await tx.mutasiBatch.create({
          data: {
            id_produk: detail.id_produk,
            id_gudang: produkIn.id_gudang,
            id_batch: detail.id_batch,
            id_detail_in: detail.id_detail_in,
            reversal_of_id: mutasiAsal.id_mutasi,
            tanggal: new Date(),
            stok_masuk: 0,
            stok_keluar: detail.qty,
            keterangan: `Pembatalan Produk In #${id}`,
          },
        });
      }

      return tx.produkIn.update({
        where: { id_produk_in: id },
        data: { status: 'BATAL' },
      });
    });
  }
}
