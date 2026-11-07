
import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PLAN_STATUS } from '../plan/plan.dto';
import {
  CreateProdukOutDto,
} from './dto/create-produk-out.dto';

const getJakartaCalendarDate = () => {
  const date = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
  }).format(new Date());

  return new Date(`${date}T00:00:00.000Z`);
};

@Injectable()
export class ProdukOutService {
  constructor(private readonly prisma: PrismaService) { }

  async create(dto: CreateProdukOutDto, _userId: number, _ip: string) {
    return this.prisma.$transaction(async (tx) => {
      const plan = await tx.rencanaKanvas.findUnique({
        where: { id_rencana: dto.id_rencana },
        select: { id_rencana: true, status: true },
      });

      if (!plan) {
        throw new NotFoundException('Plan tidak ditemukan');
      }

      if (plan.status !== PLAN_STATUS.DISETUJUI) {
        throw new BadRequestException(
          'Produk Out hanya dapat dibuat untuk Plan berstatus DISETUJUI',
        );
      }

      const requestedQtyByProduct = new Map<number, number>();
      for (const item of dto.detailProdukOut) {
        if (!Number.isInteger(item.qty) || item.qty <= 0) {
          throw new BadRequestException(
            'Qty harus berupa bilangan bulat positif',
          );
        }

        requestedQtyByProduct.set(
          item.id_produk,
          (requestedQtyByProduct.get(item.id_produk) ?? 0) + item.qty,
        );
      }

      const stokGudangByFefo = await tx.stokGudang.findMany({
        where: {
          id_gudang: dto.id_gudang,
          stok: { gt: 0 },
          batch: {
            is: {
              id_produk: { in: [...requestedQtyByProduct.keys()] },
              expired_date: { gte: getJakartaCalendarDate() },
            },
          },
        },
        select: {
          id_batch: true,
          stok: true,
          batch: {
            select: { id_produk: true },
          },
        },
        orderBy: [
          { batch: { expired_date: 'asc' } },
          { id_batch: 'asc' },
        ],
      });

      const allocatedDetails: Array<{
        id_produk: number;
        id_batch: number;
        qty: number;
      }> = [];

      for (const [id_produk, requestedQty] of requestedQtyByProduct) {
        let remainingQty = requestedQty;

        for (const stokGudang of stokGudangByFefo) {
          if (stokGudang.batch.id_produk !== id_produk) {
            continue;
          }

          const qty = Math.min(stokGudang.stok, remainingQty);
          if (qty > 0) {
            allocatedDetails.push({
              id_produk,
              id_batch: stokGudang.id_batch,
              qty,
            });
            remainingQty -= qty;
          }

          if (remainingQty === 0) {
            break;
          }
        }

        if (remainingQty > 0) {
          throw new BadRequestException(
            `Stok gudang yang belum kedaluwarsa tidak cukup untuk produk ${id_produk}`,
          );
        }
      }

      const produkOut = await tx.produkOut.create({
        data: {
          id_rencana: dto.id_rencana,
          id_gudang: dto.id_gudang,
          tanggal: new Date(dto.tanggal),
          ...(dto.source_type !== undefined && {
            source_type: dto.source_type,
          }),
          status:'DRAFT',
          detailProdukOut: {
            create: allocatedDetails,
          },
        },
        include: {
          rencanaKanvas: true,
          gudang: true,
          detailProdukOut: {
            include: {
              produk: true,
              batch: true,
            },
          },
        },
      });

      for (const item of allocatedDetails) {
        const result = await tx.stokGudang.updateMany({
          where: {
            id_batch: item.id_batch,
            id_gudang: dto.id_gudang,
            stok: { gte: item.qty },
          },
          data: {
            stok: { decrement: item.qty },
          },
        });

        if (result.count !== 1) {
          throw new BadRequestException(
            `Stok gudang batch ${item.id_batch} tidak cukup atau berubah. Silakan coba lagi.`,
          );
        }

        await tx.mutasiBatch.create({
          data: {
            id_produk: item.id_produk,
            id_gudang: dto.id_gudang,
            id_batch: item.id_batch,
            id_produk_out: produkOut.id_produk_out,
            tanggal: new Date(dto.tanggal),
            stok_masuk: 0,
            stok_keluar: item.qty,
            keterangan: 'Pengeluaran produk untuk kanvas',
          },
        });
      }

      return produkOut;
    });
  }

  async createFromKasbon(idKasbon: number, idGudang: number) {
    return this.prisma.$transaction(async (tx) => {
      const bon = await tx.kasbonProduk.findUnique({
        where: { id_kasbon_produk: idKasbon },
        include: {
          detailKasbonProduk: true,
        },
      });

      if (!bon) {
        throw new NotFoundException('Kasbon Produk tidak ditemukan');
      }

      if (bon.status !== 'DRAFT') {
        throw new BadRequestException(
          'Hanya Kasbon Produk berstatus DRAFT yang dapat diproses',
        );
      }

      if (!bon.id_rencana) {
        throw new BadRequestException(
          'Kasbon Produk belum terhubung dengan Plan',
        );
      }

      if (bon.detailKasbonProduk.length === 0) {
        throw new BadRequestException(
          'Kasbon Produk belum memiliki detail produk',
        );
      }

      const plan = await tx.rencanaKanvas.findUnique({
        where: { id_rencana: bon.id_rencana },
        select: { id_rencana: true, status: true },
      });

      if (!plan) {
        throw new NotFoundException('Plan tidak ditemukan');
      }

      if (plan.status !== PLAN_STATUS.DISETUJUI) {
        throw new BadRequestException(
          'Plan harus berstatus DISETUJUI untuk memulai loading',
        );
      }

      const existingProdukOut = await tx.produkOut.findUnique({
        where: { id_kasbon_produk: idKasbon },
        select: { id_produk_out: true },
      });

      if (existingProdukOut) {
        throw new BadRequestException(
          'Kasbon Produk ini sudah pernah diproses menjadi Produk Out',
        );
      }

      const requestedQtyByProduct = new Map<number, number>();

      for (const item of bon.detailKasbonProduk) {
        if (!Number.isInteger(item.qty) || item.qty <= 0) {
          throw new BadRequestException(
            'Qty Kasbon harus berupa bilangan bulat positif',
          );
        }

        requestedQtyByProduct.set(
          item.id_produk,
          (requestedQtyByProduct.get(item.id_produk) ?? 0) + item.qty,
        );
      }

      const stokGudangByFefo = await tx.stokGudang.findMany({
        where: {
          id_gudang: idGudang,
          stok: { gt: 0 },
          batch: {
            is: {
              id_produk: { in: [...requestedQtyByProduct.keys()] },
              expired_date: { gte: getJakartaCalendarDate() },
            },
          },
        },
        select: {
          id_batch: true,
          stok: true,
          batch: {
            select: { id_produk: true },
          },
        },
        orderBy: [
          { batch: { expired_date: 'asc' } },
          { id_batch: 'asc' },
        ],
      });

      const allocatedDetails: Array<{
        id_produk: number;
        id_batch: number;
        qty: number;
      }> = [];

      for (const [id_produk, requestedQty] of requestedQtyByProduct) {
        let remainingQty = requestedQty;

        for (const stokGudang of stokGudangByFefo) {
          if (stokGudang.batch.id_produk !== id_produk) {
            continue;
          }

          const qty = Math.min(stokGudang.stok, remainingQty);

          if (qty > 0) {
            allocatedDetails.push({
              id_produk,
              id_batch: stokGudang.id_batch,
              qty,
            });

            remainingQty -= qty;
          }

          if (remainingQty === 0) {
            break;
          }
        }

        if (remainingQty > 0) {
          throw new BadRequestException(
            `Stok gudang yang belum kedaluwarsa tidak cukup untuk produk ${id_produk}`,
          );
        }
      }

      const tanggalLoading = getJakartaCalendarDate();

      const produkOut = await tx.produkOut.create({
        data: {
          id_kasbon_produk: idKasbon,
          id_rencana: bon.id_rencana,
          id_gudang: idGudang,
          tanggal: tanggalLoading,
          source_type: 'SALES_KANVAS',
          status: 'DRAFT',
          detailProdukOut: {
            create: allocatedDetails,
          },
        },
        include: {
          rencanaKanvas: true,
          gudang: true,
          detailProdukOut: {
            include: {
              produk: true,
              batch: true,
            },
          },
        },
      });

      for (const item of allocatedDetails) {
        const result = await tx.stokGudang.updateMany({
          where: {
            id_batch: item.id_batch,
            id_gudang: idGudang,
            stok: { gte: item.qty },
          },
          data: {
            stok: { decrement: item.qty },
          },
        });

        if (result.count !== 1) {
          throw new BadRequestException(
            `Stok gudang batch ${item.id_batch} tidak cukup atau berubah. Silakan coba lagi.`,
          );
        }

        await tx.mutasiBatch.create({
          data: {
            id_produk: item.id_produk,
            id_gudang: idGudang,
            id_batch: item.id_batch,
            id_produk_out: produkOut.id_produk_out,
            tanggal: tanggalLoading,
            stok_masuk: 0,
            stok_keluar: item.qty,
            keterangan: 'Pengeluaran produk untuk kanvas',
          },
        });
      }

      const updatedBon = await tx.kasbonProduk.updateMany({
        where: {
          id_kasbon_produk: idKasbon,
          status: 'DRAFT',
        },
        data: {
          status: 'ONLOADING',
        },
      });

      if (updatedBon.count !== 1) {
        throw new BadRequestException(
          'Status Kasbon berubah. Silakan muat ulang data dan coba lagi.',
        );
      }

      return {
        ...produkOut,
        kasbonProduk: {
          ...bon,
          status: 'ONLOADING',
        },
      };
    });
  }

  async cancel(id: number) {
    return this.prisma.$transaction(async (tx) => {
      const produkOut = await tx.produkOut.findUnique({
        where: { id_produk_out: id },
        include: {
          detailProdukOut: true,
          kasbonProduk: true,
        },
      });

      if (!produkOut) {
        throw new NotFoundException('Produk Out tidak ditemukan');
      }

      if (produkOut.status !== 'DRAFT') {
        throw new BadRequestException(
          'Hanya Produk Out berstatus DRAFT yang dapat dibatalkan',
        );
      }

      const cancellation = await tx.produkOut.updateMany({
        where: {
          id_produk_out: id,
          status: 'DRAFT',
        },
        data: { status: 'BATAL' },
      });

      if (cancellation.count !== 1) {
        throw new BadRequestException(
          'Produk Out sudah berubah status. Muat ulang data dan coba lagi.',
        );
      }

      for (const detail of produkOut.detailProdukOut) {
        const stockUpdate = await tx.stokGudang.updateMany({
          where: {
            id_batch: detail.id_batch,
            id_gudang: produkOut.id_gudang,
          },
          data: {
            stok: { increment: detail.qty },
          },
        });

        if (stockUpdate.count !== 1) {
          throw new BadRequestException(
            `Stok gudang untuk batch ${detail.id_batch} tidak ditemukan`,
          );
        }

        await tx.mutasiBatch.create({
          data: {
            id_produk: detail.id_produk,
            id_gudang: produkOut.id_gudang,
            id_batch: detail.id_batch,
            id_produk_out: produkOut.id_produk_out,
            tanggal: getJakartaCalendarDate(),
            stok_masuk: detail.qty,
            stok_keluar: 0,
            keterangan: `Pembatalan Produk Out #${produkOut.id_produk_out}`,
          },
        });
      }

      if (produkOut.id_kasbon_produk !== null) {
        const kasbonUpdate = await tx.kasbonProduk.updateMany({
          where: {
            id_kasbon_produk: produkOut.id_kasbon_produk,
            status: 'ONLOADING',
          },
          data: { status: 'BATAL' },
        });

        if (kasbonUpdate.count !== 1) {
          throw new BadRequestException(
            'Status Kasbon Produk berubah. Muat ulang data dan coba lagi.',
          );
        }
      }

      return tx.produkOut.findUniqueOrThrow({
        where: { id_produk_out: id },
        include: {
          detailProdukOut: true,
          kasbonProduk: true,
        },
      });
    });
  }

  async findAll() {
    return this.prisma.produkOut.findMany({
      orderBy: { id_produk_out: 'desc' },
      include: {
        rencanaKanvas: true,
        gudang: true,
        detailProdukOut: {
          include: {
            produk: true,
            batch: true,
          },
        },
      },
    });
  }

  async findOne(id: number) {
    const data = await this.prisma.produkOut.findUnique({
      where: { id_produk_out: id },
      include: {
        rencanaKanvas: true,
        gudang: true,
        detailProdukOut: {
          include: {
            produk: true,
            batch: true,
          },
        },
      },
    });

    if (!data) {
      throw new NotFoundException('Produk Out tidak ditemukan');
    }

    const detailDenganStok = await Promise.all(
      data.detailProdukOut.map(async (detail) => {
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
      detailProdukOut: detailDenganStok,
    };
  }

  // async update(
  //   id: number,
  //   dto: UpdateProdukOutDto,
  //   _userId: number,
  //   _ip: string,
  // ) {
  //   if (dto.detailProdukOut !== undefined) {
  //     throw new BadRequestException(
  //       'Detail Produk Out tidak dapat diubah karena rekonsiliasi stok dan mutasi belum didukung.',
  //     );
  //   }

  //   const existing = await this.findOne(id);
  //   if (dto.id_gudang !== undefined && dto.id_gudang !== existing.id_gudang) {
  //     throw new BadRequestException(
  //       'Gudang transaksi tidak dapat diubah setelah stok diproses.',
  //     );
  //   }

  //   if (
  //     dto.id_rencana !== undefined &&
  //     dto.id_rencana !== existing.id_rencana
  //   ) {
  //     const plan = await this.prisma.rencanaKanvas.findUnique({
  //       where: { id_rencana: dto.id_rencana },
  //       select: { id_rencana: true, status: true },
  //     });

  //     if (!plan) {
  //       throw new NotFoundException('Plan tidak ditemukan');
  //     }

  //     if (plan.status !== PLAN_STATUS.DISETUJUI) {
  //       throw new BadRequestException(
  //         'Produk Out hanya dapat menggunakan Plan berstatus DISETUJUI',
  //       );
  //     }
  //   }

  //   return this.prisma.produkOut.update({
  //     where: { id_produk_out: id },
  //     data: {
  //       ...(dto.id_rencana !== undefined && {
  //         id_rencana: dto.id_rencana,
  //       }),
  //       ...(dto.id_gudang !== undefined && {
  //         id_gudang: dto.id_gudang,
  //       }),
  //       ...(dto.tanggal !== undefined && {
  //         tanggal: new Date(dto.tanggal),
  //       }),
  //       ...(dto.status !== undefined && {
  //         status: dto.status,
  //       }),
  //       ...(dto.source_type !== undefined && {
  //         source_type: dto.source_type,
  //       }),
  //     },
  //     include: {
  //       rencanaKanvas: true,
  //       gudang: true,
  //       detailProdukOut: {
  //         include: {
  //           produk: true,
  //           batch: true,
  //         },
  //       },
  //     },
  //   });
  // }
}
