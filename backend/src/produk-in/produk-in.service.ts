
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { lockPlanForUpdate } from '../plan/plan-lock.helper';
import { sortByStokGudangKey } from '../common/stok-gudang-order.util';
import {
  CreateProdukInDto,
  UpdateProdukInDto,
} from './dto/create-produk-in.dto';

type ProdukInSourceSnapshot = {
  id_gudang: number;
  source_type: string | null;
  detailProdukIn: Array<{
    id_detail_in: number;
    id_detail_out: number | null;
    id_rencana: number | null;
  }>;
};

type DetailProdukOutSourceSnapshot = {
  id_detail_out: number;
  id_produk: number;
  id_batch: number;
  qty: number;
  id_rencana: number;
  source_type: string | null;
  status: string;
};

type DetailProdukOutSource = {
  id_detail_out: number;
  id_produk: number;
  id_batch: number;
  qty: number;
  produkOut: {
    id_rencana: number;
    source_type: string | null;
    status: string;
  };
};

function getDetailProdukOutSourceSnapshot(
  sources: DetailProdukOutSource[],
): DetailProdukOutSourceSnapshot[] {
  return sources
    .map((source) => ({
      id_detail_out: source.id_detail_out,
      id_produk: source.id_produk,
      id_batch: source.id_batch,
      qty: source.qty,
      id_rencana: source.produkOut.id_rencana,
      source_type: source.produkOut.source_type,
      status: source.produkOut.status,
    }))
    .sort((left, right) => left.id_detail_out - right.id_detail_out);
}

function getProdukInSourceSnapshot(source: {
  id_gudang: number;
  source_type: string | null;
  detailProdukIn: Array<{
    id_detail_in: number;
    id_detail_out: number | null;
    detailProdukOut: {
      produkOut: { id_rencana: number };
    } | null;
  }>;
}): ProdukInSourceSnapshot {
  return {
    id_gudang: source.id_gudang,
    source_type: source.source_type,
    detailProdukIn: source.detailProdukIn
      .map((detail) => ({
        id_detail_in: detail.id_detail_in,
        id_detail_out: detail.id_detail_out,
        id_rencana:
          detail.detailProdukOut?.produkOut.id_rencana ?? null,
      }))
      .sort((left, right) => left.id_detail_in - right.id_detail_in),
  };
}

@Injectable()
export class ProdukInService {
  constructor(private readonly prisma: PrismaService) { }


  async create(dto: CreateProdukInDto) {
    return this.prisma.$transaction(async (tx) => {
      const isKanvasReturn = dto.source_type === 'SALES_KANVAS';
      if (isKanvasReturn) {
        const gudang = await tx.gudang.findUnique({
          where: { id_gudang: dto.id_gudang },
          select: { nama_gudang: true },
        });

        if (!gudang) {
          throw new NotFoundException('Gudang tidak ditemukan');
        }

        if (gudang.nama_gudang.trim().toLowerCase() !== 'gudang retur') {
          throw new BadRequestException(
            'Retur SALES_KANVAS hanya boleh masuk ke Gudang Retur',
          );
        }
      }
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
        const sourceDetailsBeforeLock = await tx.detailProdukOut.findMany({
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
        if (sourceDetailsBeforeLock.length !== orderedSourceIds.length) {
          throw new NotFoundException(
            'Satu atau lebih detail Produk Out sumber tidak ditemukan',
          );
        }

        const planIds = [
          ...new Set(
            sourceDetailsBeforeLock.map(
              (source) => source.produkOut.id_rencana,
            ),
          ),
        ].sort((left, right) => left - right);
        for (const planId of planIds) {
          await lockPlanForUpdate(tx, planId);
        }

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

        if (
          JSON.stringify(getDetailProdukOutSourceSnapshot(sourceDetails)) !==
          JSON.stringify(
            getDetailProdukOutSourceSnapshot(sourceDetailsBeforeLock),
          )
        ) {
          throw new BadRequestException(
            'Sumber Detail Produk Out berubah. Muat ulang data dan coba lagi.',
          );
        }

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
              status: 'AKTIF',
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

      for (const createdDetail of sortByStokGudangKey(
        produkIn.detailProdukIn.map((detail) => ({
          ...detail,
          id_gudang: dto.id_gudang,
        })),
      )) {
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
              kondisi: 'RETUR',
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
              kondisi: 'RETUR',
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
    return this.prisma.$transaction(async (tx) => {
      const sourceBeforeLock = await tx.produkIn.findUnique({
        where: { id_produk_in: id },
        include: {
          detailProdukIn: {
            include: {
              detailProdukOut: {
                select: {
                  produkOut: {
                    select: { id_rencana: true },
                  },
                },
              },
            },
          },
        },
      });

      if (!sourceBeforeLock) {
        throw new NotFoundException('Produk In tidak ditemukan');
      }

      const expectedSourceSnapshot =
        getProdukInSourceSnapshot(sourceBeforeLock);
      const sourceTypeBeforeLock =
        dto.source_type ?? sourceBeforeLock.source_type;
      const activeDetailsBeforeLock =
        sourceBeforeLock.detailProdukIn.filter(
          (detail) => detail.status === 'AKTIF',
        );
      const requestedDetailsBeforeLock = dto.detailProdukIn !== undefined
        ? dto.detailProdukIn
        : activeDetailsBeforeLock.map((detail) => ({
          id_produk: detail.id_produk,
          id_batch: detail.id_batch,
          ...(detail.id_detail_out !== null && {
            id_detail_out: detail.id_detail_out,
          }),
          qty: detail.qty,
        }));
      let targetSourcesBeforeLock: DetailProdukOutSource[] = [];

      if (sourceTypeBeforeLock === 'SALES_KANVAS') {
        const targetSourceIds = requestedDetailsBeforeLock.map((detail) => {
          if (detail.id_detail_out === undefined) {
            throw new BadRequestException(
              'Setiap retur SALES_KANVAS harus merujuk detail Produk Out asal',
            );
          }
          return detail.id_detail_out;
        });
        const orderedTargetSourceIds = [...new Set(targetSourceIds)].sort(
          (left, right) => left - right,
        );

        if (orderedTargetSourceIds.length > 0) {
          targetSourcesBeforeLock = await tx.detailProdukOut.findMany({
            where: { id_detail_out: { in: orderedTargetSourceIds } },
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
          if (targetSourcesBeforeLock.length !== orderedTargetSourceIds.length) {
            throw new NotFoundException(
              'Detail Produk Out sumber tidak ditemukan',
            );
          }
        }
      }

      const oldPlanIds = expectedSourceSnapshot.detailProdukIn.flatMap(
        (detail) =>
          detail.id_rencana === null ? [] : [detail.id_rencana],
      );
      const newPlanIds = targetSourcesBeforeLock.map(
        (source) => source.produkOut.id_rencana,
      );
      const planIds = [...new Set([...oldPlanIds, ...newPlanIds])].sort(
        (left, right) => left - right,
      );
      for (const planId of planIds) {
        await lockPlanForUpdate(tx, planId);
      }

      await tx.$queryRaw`
        SELECT id_produk_in
        FROM produk_in
        WHERE id_produk_in = ${id}
        FOR UPDATE
      `;

      const existing = await tx.produkIn.findUnique({
        where: { id_produk_in: id },
        include: {
          detailProdukIn: {
            include: {
              mutasiBatchSources: {
                include: { reversals: true },
              },
              mutasiStokSalesSources: {
                include: { reversals: true },
              },
              detailProdukOut: {
                select: {
                  produkOut: {
                    select: { id_rencana: true },
                  },
                },
              },
            },
          },
        },
      });

      if (!existing) {
        throw new NotFoundException('Produk In tidak ditemukan');
      }

      if (
        JSON.stringify(getProdukInSourceSnapshot(existing)) !==
        JSON.stringify(expectedSourceSnapshot)
      ) {
        throw new BadRequestException(
          'Sumber Produk In berubah. Muat ulang data dan coba lagi.',
        );
      }

      if (existing.status === 'BATAL') {
        throw new BadRequestException('Produk In sudah dibatalkan');
      }

      const sourceType = dto.source_type ?? existing.source_type;
      const idGudang = dto.id_gudang ?? existing.id_gudang;

      if (sourceType === 'SALES_KANVAS') {
        const gudang = await tx.gudang.findUnique({
          where: { id_gudang: idGudang },
          select: { nama_gudang: true },
        });

        if (!gudang) {
          throw new NotFoundException('Gudang tidak ditemukan');
        }

        if (gudang.nama_gudang.trim().toLowerCase() !== 'gudang retur') {
          throw new BadRequestException(
            'Retur SALES_KANVAS hanya boleh masuk ke Gudang Retur',
          );
        }
      }

      const activeDetails = existing.detailProdukIn.filter(
        (detail) => detail.status === 'AKTIF',
      );

      const sourceChanged = sourceType !== existing.source_type;
      const warehouseChanged = idGudang !== existing.id_gudang;
      const detailsChanged = dto.detailProdukIn !== undefined;

      if (sourceChanged && !detailsChanged) {
        throw new BadRequestException(
          'Perubahan source_type harus disertai detail Produk In baru',
        );
      }

      const reconcile =
        sourceChanged || warehouseChanged || detailsChanged;

      if (!reconcile) {
        return tx.produkIn.update({
          where: { id_produk_in: id },
          data: {
            ...(dto.tanggal !== undefined && {
              tanggal: new Date(dto.tanggal),
            }),
            ...(dto.jenis_transaksi !== undefined && {
              jenis_transaksi: dto.jenis_transaksi,
            }),
            ...(dto.keterangan !== undefined && {
              keterangan: dto.keterangan,
            }),
          },
          include: {
            gudang: true,
            detailProdukIn: {
              include: { produk: true, batch: true },
            },
          },
        });
      }

      const requestedDetails = detailsChanged
        ? dto.detailProdukIn!
        : activeDetails.map((detail) => ({
          id_produk: detail.id_produk,
          id_batch: detail.id_batch,
          ...(detail.id_detail_out !== null && {
            id_detail_out: detail.id_detail_out,
          }),
          qty: detail.qty,
        }));

      const isKanvasReturn = sourceType === 'SALES_KANVAS';
      const requestedSourceIds = isKanvasReturn
        ? requestedDetails.map((detail) => {
          if (detail.id_detail_out === undefined) {
            throw new BadRequestException(
              'Setiap retur SALES_KANVAS harus merujuk detail Produk Out asal',
            );
          }
          return detail.id_detail_out;
        })
        : [];
      const oldSourceIds = existing.detailProdukIn.flatMap((detail) =>
        detail.id_detail_out == null ? [] : [detail.id_detail_out],
      );
      const orderedSourceIds = [
        ...new Set([...oldSourceIds, ...requestedSourceIds]),
      ].sort((left, right) => left - right);
      const sourceDetailsById = new Map<number, DetailProdukOutSource>();

      if (orderedSourceIds.length > 0) {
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
            'Detail Produk Out sumber tidak ditemukan',
          );
        }

        const lockedSourceDetails: DetailProdukOutSource[] =
          await tx.detailProdukOut.findMany({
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
        if (lockedSourceDetails.length !== orderedSourceIds.length) {
          throw new NotFoundException(
            'Detail Produk Out sumber tidak ditemukan',
          );
        }

        const expectedOldPlanBySourceId = new Map(
          expectedSourceSnapshot.detailProdukIn.flatMap((detail) =>
            detail.id_detail_out == null || detail.id_rencana === null
              ? []
              : [[detail.id_detail_out, detail.id_rencana] as const],
          ),
        );
        for (const sourceId of oldSourceIds) {
          const source = lockedSourceDetails.find(
            (item) => item.id_detail_out === sourceId,
          );
          const expectedPlanId = expectedOldPlanBySourceId.get(sourceId);
          if (!source || source.produkOut.id_rencana !== expectedPlanId) {
            throw new BadRequestException(
              'Sumber Produk In berubah. Muat ulang data dan coba lagi.',
            );
          }
        }

        const requestedSourceIdSet = new Set(requestedSourceIds);
        const lockedRequestedSources = lockedSourceDetails.filter((source) =>
          requestedSourceIdSet.has(source.id_detail_out),
        );
        if (
          JSON.stringify(
            getDetailProdukOutSourceSnapshot(lockedRequestedSources),
          ) !==
          JSON.stringify(
            getDetailProdukOutSourceSnapshot(targetSourcesBeforeLock),
          )
        ) {
          throw new BadRequestException(
            'Sumber Detail Produk Out berubah. Muat ulang data dan coba lagi.',
          );
        }

        for (const source of lockedSourceDetails) {
          sourceDetailsById.set(source.id_detail_out, source);
        }
      }

      let normalizedDetails: Array<{
        id_produk: number;
        id_batch: number;
        id_detail_out: number | undefined;
        qty: number;
      }>;
      if (isKanvasReturn) {
        for (const source of targetSourcesBeforeLock) {
          if (
            source.produkOut.source_type !== 'SALES_KANVAS' ||
            source.produkOut.status !== 'DRAFT'
          ) {
            throw new BadRequestException(
              `Detail Produk Out ${source.id_detail_out} bukan sumber kanvas yang dapat diretur`,
            );
          }
        }

        normalizedDetails = requestedDetails.map((detail) => {
          const source = sourceDetailsById.get(detail.id_detail_out!);
          if (!source) {
            throw new NotFoundException(
              `Detail Produk Out ${detail.id_detail_out} tidak ditemukan`,
            );
          }
          if (
            source.id_produk !== detail.id_produk ||
            source.id_batch !== detail.id_batch
          ) {
            throw new BadRequestException(
              `Produk dan batch tidak sesuai dengan detail Produk Out ${source.id_detail_out}`,
            );
          }

          return {
            id_produk: source.id_produk,
            id_batch: source.id_batch,
            id_detail_out: source.id_detail_out,
            qty: detail.qty,
          };
        });
      } else {
        for (const detail of requestedDetails) {
          const batch = await tx.batchProduk.findUnique({
            where: { id_batch: detail.id_batch },
          });

          if (!batch) {
            throw new NotFoundException(
              `Batch ${detail.id_batch} tidak ditemukan`,
            );
          }
          if (batch.id_produk !== detail.id_produk) {
            throw new BadRequestException(
              `Produk tidak sesuai dengan batch ${detail.id_batch}`,
            );
          }
        }

        normalizedDetails = requestedDetails.map((detail) => ({
          id_produk: detail.id_produk,
          id_batch: detail.id_batch,
          id_detail_out: undefined,
          qty: detail.qty,
        }));
      }

      const reversalDetails = activeDetails.map((detail) => {
        const mutasiAsal = detail.mutasiBatchSources.find(
          (mutasi) =>
            mutasi.id_detail_in === detail.id_detail_in &&
            mutasi.reversal_of_id === null &&
            mutasi.stok_masuk === detail.qty &&
            mutasi.stok_keluar === 0,
        );

        if (!mutasiAsal || mutasiAsal.reversals.length > 0) {
          throw new BadRequestException(
            `Mutasi asal detail ${detail.id_detail_in} tidak valid atau sudah dibalik`,
          );
        }

        let mutasiSalesAsal:
          | (typeof detail.mutasiStokSalesSources)[number]
          | undefined;
        if (existing.source_type === 'SALES_KANVAS') {
          mutasiSalesAsal = detail.mutasiStokSalesSources.find(
            (mutasi) =>
              mutasi.id_detail_in === detail.id_detail_in &&
              mutasi.reversal_of_id === null &&
              mutasi.jenis === 'KELUAR' &&
              mutasi.qty === detail.qty,
          );

          if (
            !mutasiSalesAsal ||
            mutasiSalesAsal.reversals.length > 0
          ) {
            throw new BadRequestException(
              `Mutasi Stok Sales detail ${detail.id_detail_in} tidak valid atau sudah dibalik`,
            );
          }
        }

        return { detail, mutasiAsal, mutasiSalesAsal };
      });

      for (const { detail, mutasiSalesAsal } of reversalDetails) {
        if (mutasiSalesAsal) {
          const salesUpdated = await tx.stokSales.updateMany({
            where: {
              id_rencana: mutasiSalesAsal.id_rencana,
              id_batch: detail.id_batch,
              kondisi: mutasiSalesAsal.kondisi,
            },
            data: { stok: { increment: detail.qty } },
          });

          if (salesUpdated.count !== 1) {
            throw new BadRequestException(
              `Stok Sales batch ${detail.id_batch} tidak ditemukan`,
            );
          }

          await tx.mutasiStokSales.create({
            data: {
              id_rencana: mutasiSalesAsal.id_rencana,
              id_batch: detail.id_batch,
              kondisi: mutasiSalesAsal.kondisi,
              jenis: 'MASUK',
              qty: detail.qty,
              id_detail_in: detail.id_detail_in,
              reversal_of_id:
                mutasiSalesAsal.id_mutasi_stok_sales,
              idempotency_key:
                `produk-in-update-reversal:${mutasiSalesAsal.id_mutasi_stok_sales}`,
              keterangan: `Perubahan Produk In #${id}`,
            },
          });
        }
      }

      // 2. Simpan detail lama sebagai riwayat.
      if (activeDetails.length > 0) {
        await tx.detailProdukIn.updateMany({
          where: {
            id_produk_in: id,
            status: 'AKTIF',
          },
          data: { status: 'DIBATALKAN' },
        });
      }

      // 4. Pastikan jumlah retur tidak melebihi sumber.
      if (isKanvasReturn) {
        const qtyBySource = new Map<number, number>();

        for (const detail of normalizedDetails) {
          const sourceId = detail.id_detail_out!;

          qtyBySource.set(
            sourceId,
            (qtyBySource.get(sourceId) ?? 0) + detail.qty,
          );
        }

        for (const [sourceId, requestedQty] of qtyBySource) {
          const source = sourceDetailsById.get(sourceId)!;

          const returned = await tx.detailProdukIn.aggregate({
            where: {
              id_detail_out: sourceId,
              status: 'AKTIF',
              produkIn: { status: 'POSTED' },
            },
            _sum: { qty: true },
          });

          const alreadyReturned = returned._sum.qty ?? 0;

          if (alreadyReturned + requestedQty > source.qty) {
            throw new BadRequestException(
              `Retur detail Produk Out ${sourceId} melebihi sisa qty`,
            );
          }
        }
      }

      // 5. Buat detail baru dan terapkan stok.
      const createdDetails: Array<{
        detail: (typeof normalizedDetails)[number];
        createdDetail: { id_detail_in: number };
      }> = [];
      for (const detail of normalizedDetails) {
        const createdDetail = await tx.detailProdukIn.create({
          data: {
            id_produk_in: id,
            id_produk: detail.id_produk,
            id_batch: detail.id_batch,
            id_detail_out: detail.id_detail_out ?? null,
            qty: detail.qty,
            status: 'AKTIF',
          },
        });

        // BatchProduk adalah catatan record, bukan stok aktual gudang.
        if (!isKanvasReturn) {
          const batchUpdated = await tx.batchProduk.updateMany({
            where: { id_batch: detail.id_batch },
            data: { stok: { increment: detail.qty } },
          });

          if (batchUpdated.count !== 1) {
            throw new NotFoundException(
              `Batch ${detail.id_batch} tidak ditemukan`,
            );
          }
        } else {
          const source = sourceDetailsById.get(
            detail.id_detail_out!,
          )!;

          const salesUpdated = await tx.stokSales.updateMany({
            where: {
              id_rencana: source.produkOut.id_rencana,
              id_batch: detail.id_batch,
              kondisi: 'RETUR',
              stok: { gte: detail.qty },
            },
            data: { stok: { decrement: detail.qty } },
          });

          if (salesUpdated.count !== 1) {
            throw new BadRequestException(
              `Stok Sales Plan ${source.produkOut.id_rencana}, batch ${detail.id_batch} tidak cukup`,
            );
          }

          await tx.mutasiStokSales.create({
            data: {
              id_rencana: source.produkOut.id_rencana,
              id_batch: detail.id_batch,
              kondisi: 'RETUR',
              jenis: 'KELUAR',
              qty: detail.qty,
              id_detail_in: createdDetail.id_detail_in,
              idempotency_key:
                `produk-in-return-detail:${createdDetail.id_detail_in}`,
              keterangan: `Perubahan Produk In #${id}`,
            },
          });
        }

        createdDetails.push({ detail, createdDetail });
      }

      const stokGudangMutations = [
        ...reversalDetails.map((reversal) => ({
          id_gudang: existing.id_gudang,
          id_batch: reversal.detail.id_batch,
          kind: 'REVERSAL' as const,
          reversal,
        })),
        ...createdDetails.map((addition) => ({
          id_gudang: idGudang,
          id_batch: addition.detail.id_batch,
          kind: 'ADDITION' as const,
          addition,
        })),
      ];

      for (const mutation of sortByStokGudangKey(stokGudangMutations)) {
        if (mutation.kind === 'REVERSAL') {
          const { detail, mutasiAsal } = mutation.reversal;
          const gudangUpdated = await tx.stokGudang.updateMany({
            where: {
              id_batch: detail.id_batch,
              id_gudang: existing.id_gudang,
              stok: { gte: detail.qty },
            },
            data: { stok: { decrement: detail.qty } },
          });

          if (gudangUpdated.count !== 1) {
            throw new BadRequestException(
              `Stok gudang batch ${detail.id_batch} tidak mencukupi untuk perubahan`,
            );
          }

          await tx.mutasiBatch.create({
            data: {
              id_produk: detail.id_produk,
              id_gudang: existing.id_gudang,
              id_batch: detail.id_batch,
              id_detail_in: detail.id_detail_in,
              reversal_of_id: mutasiAsal.id_mutasi,
              tanggal: new Date(),
              stok_masuk: 0,
              stok_keluar: detail.qty,
              keterangan: `Perubahan Produk In #${id}`,
            },
          });
        } else {
          const { detail, createdDetail } = mutation.addition;
          await tx.stokGudang.upsert({
            where: {
              id_batch_id_gudang: {
                id_batch: detail.id_batch,
                id_gudang: idGudang,
              },
            },
            create: {
              id_batch: detail.id_batch,
              id_gudang: idGudang,
              stok: detail.qty,
            },
            update: {
              stok: { increment: detail.qty },
            },
          });

          await tx.mutasiBatch.create({
            data: {
              id_produk: detail.id_produk,
              id_gudang: idGudang,
              id_batch: detail.id_batch,
              id_detail_in: createdDetail.id_detail_in,
              tanggal: new Date(dto.tanggal ?? existing.tanggal),
              stok_masuk: detail.qty,
              stok_keluar: 0,
              keterangan:
                dto.keterangan ?? `Perubahan Produk In #${id}`,
            },
          });
        }
      }

      // 6. Update header setelah rekonsiliasi berhasil.
      return tx.produkIn.update({
        where: { id_produk_in: id },
        data: {
          id_gudang: idGudang,
          ...(dto.tanggal !== undefined && {
            tanggal: new Date(dto.tanggal),
          }),
          ...(dto.jenis_transaksi !== undefined && {
            jenis_transaksi: dto.jenis_transaksi,
          }),
          source_type: sourceType,
          ...(dto.keterangan !== undefined && {
            keterangan: dto.keterangan,
          }),
        },
        include: {
          gudang: true,
          detailProdukIn: {
            include: { produk: true, batch: true },
          },
        },
      });
    });
  }

  async remove(id: number) {
    return this.prisma.$transaction((tx) =>
      this.removeInTransaction(tx, id),
    );
  }

  async removeInTransaction(
    tx: Prisma.TransactionClient,
    id: number,
    expectedPlanId?: number,
  ) {
    const source = await tx.produkIn.findUnique({
      where: { id_produk_in: id },
      select: {
        id_gudang: true,
        source_type: true,
        detailProdukIn: {
          select: {
            id_detail_in: true,
            id_detail_out: true,
            detailProdukOut: {
              select: {
                produkOut: {
                  select: { id_rencana: true },
                },
              },
            },
          },
        },
      },
    });

    if (!source) {
      throw new NotFoundException('Produk In tidak ditemukan');
    }

    const expectedSnapshot = getProdukInSourceSnapshot(source);
    const planIds = [
      ...new Set(
        expectedSnapshot.detailProdukIn.flatMap((detail) =>
          detail.id_rencana === null ? [] : [detail.id_rencana],
        ),
      ),
    ].sort((left, right) => left - right);

    if (
      expectedPlanId !== undefined &&
      (planIds.length === 0 || planIds.some((planId) => planId !== expectedPlanId))
    ) {
      throw new BadRequestException(
        'Sumber Produk In tidak sesuai dengan Plan yang dibatalkan',
      );
    }

    for (const planId of planIds) {
      await lockPlanForUpdate(tx, planId);
    }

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
            mutasiStokSalesSources: {
              include: {
                reversals: true,
              },
            },
            detailProdukOut: {
              select: {
                produkOut: {
                  select: { id_rencana: true },
                },
              },
            },
          },
        },
      },
    });
    if (!produkIn) {
      throw new NotFoundException('Produk In tidak ditemukan');
    }

    const actualSnapshot = getProdukInSourceSnapshot(produkIn);
    if (
      JSON.stringify(actualSnapshot) !== JSON.stringify(expectedSnapshot)
    ) {
      throw new BadRequestException(
        'Sumber Produk In berubah. Muat ulang data dan coba lagi.',
      );
    }

    if (produkIn.status === 'BATAL') {
      throw new BadRequestException('Produk In sudah dibatalkan');
    }

    for (const detail of sortByStokGudangKey(
      produkIn.detailProdukIn
        .filter((item) => item.status === 'AKTIF')
        .map((item) => ({
          ...item,
          id_gudang: produkIn.id_gudang,
        })),
    )) {
      const mutasiAsal = detail.mutasiBatchSources.find(
        (mutasi) =>
          mutasi.id_detail_in === detail.id_detail_in &&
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

      if (produkIn.source_type === 'SALES_KANVAS') {
        const mutasiSalesAsal = detail.mutasiStokSalesSources.find(
          (mutasi) =>
            mutasi.id_detail_in === detail.id_detail_in &&
            mutasi.reversal_of_id === null &&
            mutasi.jenis === 'KELUAR' &&
            mutasi.qty === detail.qty,
        );

        if (!mutasiSalesAsal) {
          throw new BadRequestException(
            `Mutasi Stok Sales detail ${detail.id_detail_in} tidak ditemukan`,
          );
        }

        if (mutasiSalesAsal.reversals.length > 0) {
          throw new BadRequestException(
            `Mutasi Stok Sales detail ${detail.id_detail_in} sudah dibalik`,
          );
        }

        const stokSalesUpdated = await tx.stokSales.updateMany({
          where: {
            id_rencana: mutasiSalesAsal.id_rencana,
            id_batch: detail.id_batch,
            kondisi: mutasiSalesAsal.kondisi,
          },
          data: {
            stok: { increment: detail.qty },
          },
        });

        if (stokSalesUpdated.count !== 1) {
          throw new BadRequestException(
            `Stok Sales untuk batch ${detail.id_batch} tidak ditemukan`,
          );
        }

        await tx.mutasiStokSales.create({
          data: {
            id_rencana: mutasiSalesAsal.id_rencana,
            id_batch: detail.id_batch,
            kondisi: mutasiSalesAsal.kondisi,
            jenis: 'MASUK',
            qty: detail.qty,
            id_detail_in: detail.id_detail_in,
            reversal_of_id: mutasiSalesAsal.id_mutasi_stok_sales,
            idempotency_key:
              `produk-in-return-reversal:${mutasiSalesAsal.id_mutasi_stok_sales}`,
            keterangan: `Pembatalan Produk In #${id}`,
          },
        });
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

    await tx.detailProdukIn.updateMany({
      where: {
        id_produk_in: id,
        status: 'AKTIF',
      },
      data: { status: 'DIBATALKAN' },
    });

    return tx.produkIn.update({
      where: { id_produk_in: id },
      data: { status: 'BATAL' },
    });
  }

  async cancelByPlan(produkInId: number, targetPlanId: number) {
    return this.prisma.$transaction(async (tx) => {
      return this.cancelByPlanInTransaction(tx, produkInId, targetPlanId);
    });
  }

  async cancelByPlanInTransaction(
    tx: Prisma.TransactionClient,
    produkInId: number,
    targetPlanId: number,
  ) {
    await lockPlanForUpdate(tx, targetPlanId);

    await tx.$queryRaw`
      SELECT id_produk_in
      FROM produk_in
      WHERE id_produk_in = ${produkInId}
      FOR UPDATE
    `;

    const produkIn = await tx.produkIn.findUnique({
      where: { id_produk_in: produkInId },
      include: {
        detailProdukIn: {
          include: {
            mutasiBatchSources: {
              include: {
                reversals: true,
              },
            },
            mutasiStokSalesSources: {
              include: {
                reversals: true,
              },
            },
            detailProdukOut: {
              select: {
                produkOut: {
                  select: { id_rencana: true },
                },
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

    const targetDetails = produkIn.detailProdukIn.filter((item) => {
      if (item.status !== 'AKTIF') return false;
      const detailPlanId = item.detailProdukOut?.produkOut.id_rencana ?? null;
      return detailPlanId === targetPlanId;
    });

    if (targetDetails.length === 0) {
      return produkIn;
    }

    for (const detail of sortByStokGudangKey(
      targetDetails.map((item) => ({
        ...item,
        id_gudang: produkIn.id_gudang,
      })),
    )) {
      const mutasiAsal = detail.mutasiBatchSources.find(
        (mutasi) =>
          mutasi.id_detail_in === detail.id_detail_in &&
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

      if (produkIn.source_type === 'SALES_KANVAS') {
        const mutasiSalesAsal = detail.mutasiStokSalesSources.find(
          (mutasi) =>
            mutasi.id_detail_in === detail.id_detail_in &&
            mutasi.reversal_of_id === null &&
            mutasi.jenis === 'KELUAR' &&
            mutasi.qty === detail.qty,
        );

        if (!mutasiSalesAsal) {
          throw new BadRequestException(
            `Mutasi Stok Sales detail ${detail.id_detail_in} tidak ditemukan`,
          );
        }

        if (mutasiSalesAsal.reversals.length > 0) {
          throw new BadRequestException(
            `Mutasi Stok Sales detail ${detail.id_detail_in} sudah dibalik`,
          );
        }

        const stokSalesUpdated = await tx.stokSales.updateMany({
          where: {
            id_rencana: mutasiSalesAsal.id_rencana,
            id_batch: detail.id_batch,
            kondisi: mutasiSalesAsal.kondisi,
          },
          data: {
            stok: { increment: detail.qty },
          },
        });

        if (stokSalesUpdated.count !== 1) {
          throw new BadRequestException(
            `Stok Sales untuk batch ${detail.id_batch} tidak ditemukan`,
          );
        }

        await tx.mutasiStokSales.create({
          data: {
            id_rencana: mutasiSalesAsal.id_rencana,
            id_batch: detail.id_batch,
            kondisi: mutasiSalesAsal.kondisi,
            jenis: 'MASUK',
            qty: detail.qty,
            id_detail_in: detail.id_detail_in,
            reversal_of_id: mutasiSalesAsal.id_mutasi_stok_sales,
            idempotency_key:
              `produk-in-return-reversal:${mutasiSalesAsal.id_mutasi_stok_sales}`,
            keterangan: `Pembatalan Produk In #${produkInId} (Plan ${targetPlanId})`,
          },
        });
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
          keterangan: `Pembatalan Produk In #${produkInId} (Plan ${targetPlanId})`,
        },
      });
    }

    await tx.detailProdukIn.updateMany({
      where: {
        id_detail_in: { in: targetDetails.map((d) => d.id_detail_in) },
        status: 'AKTIF',
      },
      data: { status: 'DIBATALKAN' },
    });

    const remainingActiveCount = await tx.detailProdukIn.count({
      where: {
        id_produk_in: produkInId,
        status: 'AKTIF',
      },
    });

    if (remainingActiveCount === 0) {
      await tx.produkIn.update({
        where: { id_produk_in: produkInId },
        data: { status: 'BATAL' },
      });
    }

    return tx.produkIn.findUnique({
      where: { id_produk_in: produkInId },
      include: {
        gudang: true,
        detailProdukIn: {
          include: { produk: true, batch: true },
        },
      },
    });
  }
}
