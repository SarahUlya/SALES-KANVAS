
import {
  ConflictException,
  Injectable,
  MethodNotAllowedException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CreateTipeHargaDto,
  UpdateTipeHargaDto,
} from './dto/create-tipe-harga.dto';

const DUPLICATE_TIPE_HARGA_MESSAGE =
  'Nama Tipe Harga sudah digunakan (abaikan kapitalisasi dan spasi berlebih)';

@Injectable()
export class TipeHargaService {
  constructor(private readonly prisma: PrismaService) {}

  findAll(isActive?: boolean) {
    return this.prisma.tipeHarga.findMany({
      ...(isActive !== undefined ? { where: { is_active: isActive } } : {}),
      orderBy: { nama_tipe: 'asc' },
    });
  }

  findOne(id: number) {
    return this.prisma.tipeHarga.findUniqueOrThrow({
      where: { id_tipe_harga: id },
    });
  }

  async create(dto: CreateTipeHargaDto, _userId: number, _ip: string) {
    try {
      return await this.prisma.tipeHarga.create({
        data: {
          nama_tipe: dto.nama_tipe,
          is_active: false,
        },
      });
    } catch (error) {
      this.throwForDuplicateName(error);
      throw error;
    }
  }

  async update(
    id: number,
    dto: UpdateTipeHargaDto,
    _userId: number,
    _ip: string,
  ) {
    try {
      return await this.prisma.tipeHarga.update({
        where: { id_tipe_harga: id },
        data: {
          ...(dto.nama_tipe !== undefined && {
            nama_tipe: dto.nama_tipe,
          }),
        },
      });
    } catch (error) {
      this.throwForDuplicateName(error);
      throw error;
    }
  }

  async setActive(id: number, isActive: boolean) {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const tipeHarga = await tx.tipeHarga.findUnique({
            where: { id_tipe_harga: id },
            select: { id_tipe_harga: true },
          });
          if (!tipeHarga) {
            throw new NotFoundException(
              `Tipe Harga dengan ID ${id} tidak ditemukan`,
            );
          }

          if (isActive) {
            const missingPriceCount = await tx.produk.count({
              where: {
                produkHarga: {
                  none: { id_tipe_harga: id },
                },
              },
            });
            if (missingPriceCount > 0) {
              throw new ConflictException(
                `Tipe Harga tidak dapat diaktifkan: ${missingPriceCount} produk belum memiliki harga`,
              );
            }
          } else {
            const outletCount = await tx.outlet.count({
              where: { id_tipe_harga: id },
            });
            if (outletCount > 0) {
              throw new ConflictException(
                `Tipe Harga masih digunakan oleh ${outletCount} Outlet dan tidak dapat dinonaktifkan`,
              );
            }
          }

          return tx.tipeHarga.update({
            where: { id_tipe_harga: id },
            data: { is_active: isActive },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2034'
      ) {
        throw new ConflictException(
          'Data Produk, Harga, atau Outlet berubah selama pemeriksaan. Silakan ulangi operasi.',
        );
      }
      throw error;
    }
  }

  remove(_id: number): never {
    throw new MethodNotAllowedException(
      'Tipe Harga tidak dapat dihapus permanen. Gunakan endpoint status untuk menonaktifkannya.',
    );
  }

  private throwForDuplicateName(error: unknown): void {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ConflictException(DUPLICATE_TIPE_HARGA_MESSAGE);
    }
  }
}
