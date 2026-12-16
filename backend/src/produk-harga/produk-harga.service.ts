
import { ConflictException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateProdukHargaDto } from './dto/create-produk-harga.dto';
import { UpdateProdukHargaDto } from './dto/update-produk-harga.dto';

const DUPLICATE_PRICE_MESSAGE =
  'Harga untuk kombinasi produk dan tipe harga tersebut sudah tersedia';
const PRICE_COMPOSITE_CONSTRAINT =
  'produk_harga_id_produk_id_tipe_harga_key';

@Injectable()
export class ProdukHargaService {
  constructor(private readonly prisma: PrismaService) {}

  async create(createProdukHargaDto: CreateProdukHargaDto) {
    const duplicate = await this.prisma.produkHarga.findFirst({
      where: {
        id_produk: createProdukHargaDto.id_produk,
        id_tipe_harga: createProdukHargaDto.id_tipe_harga,
      },
      select: { id_produk_harga: true },
    });

    if (duplicate) {
      throw new ConflictException(DUPLICATE_PRICE_MESSAGE);
    }

    try {
      return await this.prisma.produkHarga.create({
        data: createProdukHargaDto,
        include: {
          produk: true,
          tipeHarga: true,
        },
      });
    } catch (error) {
      if (this.isPriceCompositeUniqueViolation(error)) {
        throw new ConflictException(DUPLICATE_PRICE_MESSAGE);
      }
      throw error;
    }
  }

  findAll() {
    return this.prisma.produkHarga.findMany({
      include: {
        produk: true,
        tipeHarga: true,
      },
    });
  }

  findOne(id: number) {
    return this.prisma.produkHarga.findUnique({
      where: { id_produk_harga: id },
      include: {
        produk: true,
        tipeHarga: true,
      },
    });
  }

  async update(id: number, updateProdukHargaDto: UpdateProdukHargaDto) {
    const current = await this.prisma.produkHarga.findUnique({
      where: { id_produk_harga: id },
      select: {
        id_produk: true,
        id_tipe_harga: true,
      },
    });

    if (current) {
      const idProduk =
        updateProdukHargaDto.id_produk ?? current.id_produk;
      const idTipeHarga =
        updateProdukHargaDto.id_tipe_harga ?? current.id_tipe_harga;
      const duplicate = await this.prisma.produkHarga.findFirst({
        where: {
          id_produk: idProduk,
          id_tipe_harga: idTipeHarga,
          id_produk_harga: { not: id },
        },
        select: { id_produk_harga: true },
      });

      if (duplicate) {
        throw new ConflictException(DUPLICATE_PRICE_MESSAGE);
      }
    }

    try {
      return await this.prisma.produkHarga.update({
        where: { id_produk_harga: id },
        data: updateProdukHargaDto,
        include: {
          produk: true,
          tipeHarga: true,
        },
      });
    } catch (error) {
      if (this.isPriceCompositeUniqueViolation(error)) {
        throw new ConflictException(DUPLICATE_PRICE_MESSAGE);
      }
      throw error;
    }
  }

  remove(id: number) {
    return this.prisma.produkHarga.delete({
      where: { id_produk_harga: id },
    });
  }

  private isPriceCompositeUniqueViolation(
    error: unknown,
  ): error is Prisma.PrismaClientKnownRequestError {
    if (
      !(error instanceof Prisma.PrismaClientKnownRequestError) ||
      error.code !== 'P2002'
    ) {
      return false;
    }

    const target = error.meta?.target;
    if (Array.isArray(target)) {
      return (
        target.length === 2 &&
        target.includes('id_produk') &&
        target.includes('id_tipe_harga')
      );
    }

    if (typeof target !== 'string') {
      return false;
    }

    return (
      target === PRICE_COMPOSITE_CONSTRAINT ||
      target
        .split(',')
        .map((field) => field.trim())
        .sort()
        .join(',') === 'id_produk,id_tipe_harga'
    );
  }
}
