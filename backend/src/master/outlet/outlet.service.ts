
import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CreateOutletDto,
  UpdateOutletDto,
} from './dto/create-outlet.dto';

@Injectable()
export class OutletService {
  constructor(private readonly prisma: PrismaService) { }

  private readonly includeRelations = {
    wilayahKanvas: true,
    tipeHarga: true,
  };

  private async ensureTipeHargaExists(idTipeHarga: number) {
    const tipeHarga = await this.prisma.tipeHarga.findUnique({
      where: { id_tipe_harga: idTipeHarga },
      select: { id_tipe_harga: true },
    });

    if (!tipeHarga) {
      throw new NotFoundException(
        `Tipe Harga dengan ID ${idTipeHarga} tidak ditemukan`,
      );
    }
  }

  findAll() {
    return this.prisma.outlet.findMany({
      orderBy: { nama_outlet: 'asc' },
      include: this.includeRelations,
    });
  }

  findOne(id: number) {
    return this.prisma.outlet.findUniqueOrThrow({
      where: { id_outlet: id },
      include: this.includeRelations,
    });
  }

  async create(
    dto: CreateOutletDto,
    _userId: number,
    _ip: string,
  ) {
    await this.ensureTipeHargaExists(dto.id_tipe_harga);

    return this.prisma.outlet.create({
      data: {
        id_wilayah: dto.id_wilayah,
        id_tipe_harga: dto.id_tipe_harga,
        nama_outlet: dto.nama_outlet,
        alamat: dto.alamat,
        no_hp: dto.no_hp,
      },
      include: this.includeRelations,
    });
  }

  async update(
    id: number,
    dto: UpdateOutletDto,
    _userId: number,
    _ip: string,
  ) {
    if (dto.id_tipe_harga !== undefined) {
      await this.ensureTipeHargaExists(dto.id_tipe_harga);
    }

    return this.prisma.outlet.update({
      where: { id_outlet: id },
      data: {
        ...(dto.id_wilayah !== undefined && {
          id_wilayah: dto.id_wilayah,
        }),
        ...(dto.id_tipe_harga !== undefined && {
          id_tipe_harga: dto.id_tipe_harga,
        }),
        ...(dto.nama_outlet !== undefined && {
          nama_outlet: dto.nama_outlet,
        }),
        ...(dto.alamat !== undefined && {
          alamat: dto.alamat,
        }),
        ...(dto.no_hp !== undefined && {
          no_hp: dto.no_hp,
        }),
      },
      include: this.includeRelations,
    });
  }

  remove(id: number) {
    return this.prisma.outlet.delete({
      where: { id_outlet: id },
    });
  }
}
