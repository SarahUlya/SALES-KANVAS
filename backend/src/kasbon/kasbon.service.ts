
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

@Injectable()
export class KasbonService {
  constructor(private readonly prisma: PrismaService) { }

  async createTerpadu(dto: CreateKasbonTerpaduDto) {
  return this.prisma.$transaction(async (tx) => {
      const plan = await tx.rencanaKanvas.findUnique({
        where: { id_rencana: dto.id_rencana },
        select: { id_rencana: true, status: true },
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
    const kasbon = await this.findOne(id);

    if (kasbon.status !== 'DRAFT' && kasbon.status !== 'REVISI') {
      throw new BadRequestException(
        'Kasbon hanya dapat diubah saat berstatus DRAFT atau REVISI',
      );
    }

    return this.prisma.kasbonOperasional.update({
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
  }


  async settle(id: number, dto: SettleKasbonOperasionalDto) {
    return this.prisma.$transaction(async (tx) => {
      const kasbon = await tx.kasbonOperasional.findUnique({
        where: { id_kasbon_operasional: id },
      });

      if (!kasbon) {
        throw new NotFoundException('Kasbon tidak ditemukan');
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
