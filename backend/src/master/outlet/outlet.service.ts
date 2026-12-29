
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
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

  private async ensureTipeHargaIsActive(
    tx: Prisma.TransactionClient,
    idTipeHarga: number,
  ) {
    const tipeHarga = await tx.tipeHarga.findUnique({
      where: { id_tipe_harga: idTipeHarga },
      select: { id_tipe_harga: true, is_active: true },
    });

    if (!tipeHarga) {
      throw new NotFoundException(
        `Tipe Harga dengan ID ${idTipeHarga} tidak ditemukan`,
      );
    }

    if (!tipeHarga.is_active) {
      throw new BadRequestException(
        `Tipe Harga dengan ID ${idTipeHarga} tidak aktif dan tidak dapat digunakan oleh Outlet`,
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
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          await this.ensureTipeHargaIsActive(tx, dto.id_tipe_harga);

          return tx.outlet.create({
            data: {
              id_wilayah: dto.id_wilayah,
              id_tipe_harga: dto.id_tipe_harga,
              nama_outlet: dto.nama_outlet,
              alamat: dto.alamat,
              no_hp: dto.no_hp,
            },
            include: this.includeRelations,
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      this.throwForConcurrentChange(error);
      throw error;
    }
  }

  async update(
    id: number,
    dto: UpdateOutletDto,
    _userId: number,
    _ip: string,
  ) {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          if (dto.id_tipe_harga !== undefined) {
            await this.ensureTipeHargaIsActive(tx, dto.id_tipe_harga);
          }

          return tx.outlet.update({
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
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      this.throwForConcurrentChange(error);
      throw error;
    }
  }

  remove(id: number) {
    return this.prisma.outlet.delete({
      where: { id_outlet: id },
    });
  }

  private throwForConcurrentChange(error: unknown): void {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2034'
    ) {
      throw new ConflictException(
        'Status Tipe Harga atau data Outlet berubah selama operasi. Silakan ulangi.',
      );
    }
  }
}
