import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateKasbonTerpaduDto } from './dto/create-kasbon-terpadu.dto';
import { UpdateKasbonDto } from './dto/update-kasbon.dto';
import { SettleKasbonOperasionalDto } from './dto/settle-kasbon-operasional.dto';
import { CreateKasbonOperasionalDto } from './dto/create-kasbon-operasional.dto';
import { lockPlanForUpdate } from '../plan/plan-lock.helper';

@Injectable()
export class KasbonService {
  constructor(private readonly prisma: PrismaService) { }

  async createTerpadu(dto: CreateKasbonTerpaduDto) {
    return this.prisma.$transaction(async (tx) => {
      await lockPlanForUpdate(tx, dto.id_rencana);

      const plan = await tx.rencanaKanvas.findUnique({
        where: { id_rencana: dto.id_rencana },
        select: {
          id_rencana: true,
          status: true,
          anggota: {
            where: {
              id_karyawan: {
                in: [
                  dto.kasbonProduk.id_karyawan,
                  dto.kasbonOperasional.id_karyawan,
                ],
              },
            },
            select: { id_karyawan: true },
          },
        },
      });

      if (!plan) {
        throw new BadRequestException('Plan tidak ditemukan');
      }

      if (plan.status !== 'DISETUJUI') {
        throw new BadRequestException(
          'Kasbon hanya dapat dibuat untuk Plan yang sudah disetujui',
        );
      }

      const [existingKasbonProduk, existingKasbonOperasional] =
        await Promise.all([
          tx.kasbonProduk.findFirst({
            where: { id_rencana: dto.id_rencana },
            select: { id_kasbon_produk: true },
          }),
          tx.kasbonOperasional.findFirst({
            where: { id_rencana: dto.id_rencana },
            select: { id_kasbon_operasional: true },
          }),
        ]);

      if (existingKasbonProduk || existingKasbonOperasional) {
        throw new BadRequestException(
          'Kasbon untuk Plan ini sudah pernah dibuat',
        );
      }

      const [produkKaryawan, operasionalKaryawan] = await Promise.all([
        tx.karyawan.findUnique({
          where: { id_karyawan: dto.kasbonProduk.id_karyawan },
          select: { id_karyawan: true },
        }),
        tx.karyawan.findUnique({
          where: { id_karyawan: dto.kasbonOperasional.id_karyawan },
          select: { id_karyawan: true },
        }),
      ]);

      if (!produkKaryawan || !operasionalKaryawan) {
        throw new BadRequestException('Karyawan tidak ditemukan');
      }

      const anggotaIds = new Set(
        plan.anggota.map((anggota) => anggota.id_karyawan),
      );
      if (!anggotaIds.has(dto.kasbonProduk.id_karyawan)) {
        throw new BadRequestException(
          'Karyawan Kasbon Produk bukan anggota Plan',
        );
      }
      if (!anggotaIds.has(dto.kasbonOperasional.id_karyawan)) {
        throw new BadRequestException(
          'Karyawan Kasbon Operasional bukan anggota Plan',
        );
      }

      const kasbonProduk = await tx.kasbonProduk.create({
        data: {
          id_karyawan: dto.kasbonProduk.id_karyawan,
          id_rencana: dto.id_rencana,
          tanggal: new Date(`${dto.kasbonProduk.tanggal}T00:00:00.000Z`),
          keterangan: dto.kasbonProduk.keterangan,
          status: 'DRAFT',
          detailKasbonProduk: {
            create: dto.kasbonProduk.detailKasbonProduk,
          },
        },
        include: {
          karyawan: true,
          rencanaKanvas: true,
          detailKasbonProduk: {
            include: { produk: true },
          },
        },
      });

      const kasbonOperasional = await tx.kasbonOperasional.create({
        data: {
          id_karyawan: dto.kasbonOperasional.id_karyawan,
          id_rencana: dto.id_rencana,
          tanggal: new Date(
            `${dto.kasbonOperasional.tanggal}T00:00:00.000Z`,
          ),
          jumlah: dto.kasbonOperasional.jumlah,
          keterangan: dto.kasbonOperasional.keterangan,
          status: 'DRAFT',
        },
        include: {
          karyawan: true,
          rencanaKanvas: true,
        },
      });

      return { kasbonProduk, kasbonOperasional };
    });
  }

  async createOperasional(dto: CreateKasbonOperasionalDto) {
    const karyawan = await this.prisma.karyawan.findUnique({
      where: { id_karyawan: dto.id_karyawan },
      select: { id_karyawan: true },
    });

    if (!karyawan) {
      throw new BadRequestException('Karyawan tidak ditemukan');
    }

    return this.prisma.kasbonOperasional.create({
      data: {
        id_karyawan: dto.id_karyawan,
        tanggal: new Date(`${dto.tanggal}T00:00:00.000Z`),
        jumlah: dto.jumlah,
        keterangan: dto.keterangan,
        status: 'DRAFT',
      },
      include: {
        karyawan: true,
        rencanaKanvas: true,
      },
    });
  }

  findAll() {
    return this.prisma.kasbonOperasional.findMany({
      include: {
        karyawan: true,
        rencanaKanvas: true,
      },
    });
  }

  async findOne(id: number) {
    const kasbon = await this.prisma.kasbonOperasional.findUnique({
      where: { id_kasbon_operasional: id },
      include: {
        karyawan: true,
        rencanaKanvas: true,
      },
    });

    if (!kasbon) {
      throw new NotFoundException('Kasbon tidak ditemukan');
    }

    return kasbon;
  }

  async update(id: number, updateKasbonDto: UpdateKasbonDto) {
    const source = await this.prisma.kasbonOperasional.findUnique({
      where: { id_kasbon_operasional: id },
      select: { id_rencana: true },
    });

    if (!source) {
      throw new NotFoundException('Kasbon tidak ditemukan');
    }

    return this.prisma.$transaction(async (tx) => {
      if (source.id_rencana !== null) {
        await lockPlanForUpdate(tx, source.id_rencana);
      }

      const lockedKasbon = await tx.$queryRaw<
        Array<{ id_kasbon_operasional: number }>
      >`
        SELECT "id_kasbon_operasional"
        FROM "kasbon_operasional"
        WHERE "id_kasbon_operasional" = ${id}
        FOR UPDATE
      `;

      if (lockedKasbon.length === 0) {
        throw new NotFoundException('Kasbon tidak ditemukan');
      }

      const kasbon = await tx.kasbonOperasional.findUnique({
        where: { id_kasbon_operasional: id },
        include: {
          karyawan: true,
          rencanaKanvas: true,
        },
      });

      if (!kasbon) {
        throw new NotFoundException('Kasbon tidak ditemukan');
      }

      if (kasbon.id_rencana !== source.id_rencana) {
        throw new BadRequestException(
          'Plan Kasbon berubah. Muat ulang data dan coba lagi.',
        );
      }

      if (kasbon.status !== 'DRAFT' && kasbon.status !== 'REVISI') {
        throw new BadRequestException(
          'Kasbon hanya dapat diubah saat berstatus DRAFT atau REVISI',
        );
      }

      return tx.kasbonOperasional.update({
        where: { id_kasbon_operasional: id },
        data: {
          ...(updateKasbonDto.tanggal !== undefined && {
            tanggal: new Date(`${updateKasbonDto.tanggal}T00:00:00.000Z`),
          }),
          ...(updateKasbonDto.jumlah !== undefined && {
            jumlah: updateKasbonDto.jumlah,
          }),
          ...(updateKasbonDto.keterangan !== undefined && {
            keterangan: updateKasbonDto.keterangan,
          }),
        },
        include: {
          karyawan: true,
          rencanaKanvas: true,
        },
      });
    });
  }

  async settle(id: number, dto: SettleKasbonOperasionalDto) {
    const source = await this.prisma.kasbonOperasional.findUnique({
      where: { id_kasbon_operasional: id },
      select: { id_rencana: true },
    });

    if (!source) {
      throw new NotFoundException('Kasbon tidak ditemukan');
    }

    return this.prisma.$transaction(async (tx) => {
      if (source.id_rencana !== null) {
        await lockPlanForUpdate(tx, source.id_rencana);
      }

      const lockedKasbon = await tx.$queryRaw<
        Array<{ id_kasbon_operasional: number }>
      >`
        SELECT "id_kasbon_operasional"
        FROM "kasbon_operasional"
        WHERE "id_kasbon_operasional" = ${id}
        FOR UPDATE
      `;

      if (lockedKasbon.length === 0) {
        throw new NotFoundException('Kasbon tidak ditemukan');
      }

      const kasbon = await tx.kasbonOperasional.findUnique({
        where: { id_kasbon_operasional: id },
        include: {
          karyawan: true,
          rencanaKanvas: true,
        },
      });

      if (!kasbon) {
        throw new NotFoundException('Kasbon tidak ditemukan');
      }

      if (kasbon.id_rencana !== source.id_rencana) {
        throw new BadRequestException(
          'Plan Kasbon berubah. Muat ulang data dan coba lagi.',
        );
      }

      if (kasbon.status !== 'DRAFT' && kasbon.status !== 'REVISI') {
        throw new BadRequestException(
          'Kasbon hanya dapat diselesaikan saat berstatus DRAFT atau REVISI',
        );
      }

      if (kasbon.jumlah.lessThan(dto.total_pengeluaran)) {
        throw new BadRequestException(
          'Total pengeluaran tidak boleh melebihi jumlah kasbon',
        );
      }

      const sisaUang = kasbon.jumlah.minus(dto.total_pengeluaran);

      const result = await tx.kasbonOperasional.updateMany({
        where: {
          id_kasbon_operasional: id,
          status: { in: ['DRAFT', 'REVISI'] },
        },
        data: {
          total_pengeluaran: dto.total_pengeluaran,
          sisa_uang: sisaUang,
          tanggal_settlement: new Date(),
          status: 'SELESAI',
        },
      });

      if (result.count === 0) {
        throw new BadRequestException(
          'Status kasbon berubah. Silakan muat ulang data.',
        );
      }

      return tx.kasbonOperasional.findUnique({
        where: { id_kasbon_operasional: id },
        include: {
          karyawan: true,
          rencanaKanvas: true,
        },
      });
    });
  }
}
