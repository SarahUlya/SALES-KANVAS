
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateKasbonProdukDto } from './dto/update-kasbon_produk.dto';
import { ProdukOutService } from '../produk-out/produk-out.service';
import { lockPlanForUpdate } from '../plan/plan-lock.helper';

@Injectable()
export class KasbonProdukService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly produkOutService: ProdukOutService,
  ) { }

  private readonly includeRelations = {
    karyawan: true,
    rencanaKanvas: true,
    detailKasbonProduk: {
      include: {
        produk: true,
      },
    },
  };

  findAll(id_Rencana?: number) {
    return this.prisma.kasbonProduk.findMany({
      where:
        id_Rencana === undefined ? undefined : { id_rencana: id_Rencana },
      include: this.includeRelations,
    });
  }

  async findOne(id: number) {
    const bon = await this.prisma.kasbonProduk.findUnique({
      where: { id_kasbon_produk: id },
      include: this.includeRelations,
    });

    if (!bon) {
      throw new NotFoundException('Bon Barang tidak ditemukan');
    }

    return bon;
  }

  private async lockKasbonForUpdate(
    tx: Prisma.TransactionClient,
    id: number,
  ) {
    const rows = await tx.$queryRaw<
      Array<{ id_kasbon_produk: number }>
    >`
      SELECT "id_kasbon_produk"
      FROM "kasbon_produk"
      WHERE "id_kasbon_produk" = ${id}
      FOR UPDATE
    `;

    if (rows.length === 0) {
      throw new NotFoundException('Bon Barang tidak ditemukan');
    }
  }

  async approve(id: number) {
    return this.prisma.$transaction(async (tx) => {
      const source = await tx.kasbonProduk.findUnique({
        where: { id_kasbon_produk: id },
        select: { id_rencana: true },
      });

      if (!source) {
        throw new NotFoundException('Bon Barang tidak ditemukan');
      }

      if (source.id_rencana !== null) {
        await lockPlanForUpdate(tx, source.id_rencana);
      }
      await this.lockKasbonForUpdate(tx, id);

      const bon = await tx.kasbonProduk.findUnique({
        where: { id_kasbon_produk: id },
        include: this.includeRelations,
      });

      if (!bon) {
        throw new NotFoundException('Bon Barang tidak ditemukan');
      }

      if (bon.id_rencana !== source.id_rencana) {
        throw new BadRequestException(
          'Plan Kasbon berubah. Muat ulang data dan coba lagi.',
        );
      }

      if (bon.status !== 'DRAFT') {
        throw new BadRequestException(
          'Hanya Kasbon Produk berstatus DRAFT yang dapat disetujui',
        );
      }

      const approval = await tx.kasbonProduk.updateMany({
        where: {
          id_kasbon_produk: id,
          status: 'DRAFT',
        },
        data: { status: 'DISETUJUI' },
      });

      if (approval.count !== 1) {
        throw new BadRequestException(
          'Status Kasbon Produk berubah. Muat ulang data dan coba lagi.',
        );
      }

      const approvedBon = await tx.kasbonProduk.findUnique({
        where: { id_kasbon_produk: id },
        include: this.includeRelations,
      });

      if (!approvedBon) {
        throw new NotFoundException('Bon Barang tidak ditemukan');
      }

      return approvedBon;
    });
  }

  async update(
    id: number,
    dto: UpdateKasbonProdukDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const source = await tx.kasbonProduk.findUnique({
        where: { id_kasbon_produk: id },
        select: { id_rencana: true },
      });

      if (!source) {
        throw new NotFoundException('Bon Barang tidak ditemukan');
      }

      if (source.id_rencana !== null) {
        await lockPlanForUpdate(tx, source.id_rencana);
      }
      await this.lockKasbonForUpdate(tx, id);

      const bon = await tx.kasbonProduk.findUnique({
        where: { id_kasbon_produk: id },
        include: this.includeRelations,
      });

      if (!bon) {
        throw new NotFoundException('Bon Barang tidak ditemukan');
      }

      if (bon.id_rencana !== source.id_rencana) {
        throw new BadRequestException(
          'Plan Kasbon berubah. Muat ulang data dan coba lagi.',
        );
      }

      if (bon.status === 'DISETUJUI') {
        throw new BadRequestException(
          'Bon Barang yang sudah disetujui tidak dapat diubah',
        );
      }

      if (
        bon.status !== 'DRAFT' &&
        bon.status !== 'REVISI'
      ) {
        throw new BadRequestException(
          'Bon Barang hanya dapat diubah saat berstatus DRAFT atau REVISI',
        );
      }

      const { tanggal, detailKasbonProduk, keterangan } = dto;

      return tx.kasbonProduk.update({
        where: { id_kasbon_produk: id },
        data: {
          ...(tanggal !== undefined && {
            tanggal: new Date(`${tanggal}T00:00:00.000Z`),
          }),
          ...(keterangan !== undefined && { keterangan }),
          ...(detailKasbonProduk !== undefined && {
            detailKasbonProduk: {
              deleteMany: {},
              create: detailKasbonProduk,
            },
          }),
        },
        include: this.includeRelations,
      });
    });
  }

  async onloading(id: number, idGudang: number) {
    return this.produkOutService.createFromKasbon(id, idGudang);
  }
}
