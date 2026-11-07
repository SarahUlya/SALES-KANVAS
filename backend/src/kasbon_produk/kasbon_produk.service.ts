
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateKasbonProdukDto } from './dto/update-kasbon_produk.dto';
import { ProdukOutService } from '../produk-out/produk-out.service';
import { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';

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

  async update(
    id: number,
    dto: UpdateKasbonProdukDto,
    user: AuthenticatedUser,
  ) {
    const roleName = user.role?.name.trim().toLowerCase();
    const isGudang = roleName === 'gudang';
    const isSuperAdmin =
      roleName === 'superadmin' || roleName === 'super admin';

    if (!isGudang && !isSuperAdmin) {
      throw new ForbiddenException(
        'Hanya user Gudang yang dapat memperbarui Kasbon Produk',
      );
    }

    const bon = await this.findOne(id);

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

    return this.prisma.kasbonProduk.update({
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
  }

  async onloading(id: number, idGudang: number) {
    return this.produkOutService.createFromKasbon(id, idGudang);
  }
}
