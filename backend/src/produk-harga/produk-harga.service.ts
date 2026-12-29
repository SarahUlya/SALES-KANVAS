import {
  BadRequestException,
  ConflictException,
  Injectable,
  MethodNotAllowedException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateProdukHargaDto } from './dto/create-produk-harga.dto';
import { UpdateProdukHargaDto } from './dto/update-produk-harga.dto';

const DUPLICATE_PRICE_MESSAGE =
  'Harga untuk kombinasi produk dan tipe harga tersebut sudah tersedia';
const PRICE_COMPOSITE_CONSTRAINT =
  'produk_harga_id_produk_id_tipe_harga_key';
const INCOMPLETE_PRICE_LIST_MESSAGE =
  'Daftar harga harus memuat tepat satu harga untuk setiap Tipe Harga aktif';

type SubmittedPrice = {
  id_tipe_harga: number;
  harga: number;
};

@Injectable()
export class ProdukHargaService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateProdukHargaDto) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await this.validatePriceList(
          tx,
          dto.id_produk,
          dto.daftar_harga,
        );

        if (dto.daftar_harga.length > 0) {
          await tx.produkHarga.createMany({
            data: dto.daftar_harga.map(({ id_tipe_harga, harga }) => ({
              id_produk: dto.id_produk,
              id_tipe_harga,
              harga,
            })),
          });
        }

        return tx.produkHarga.findMany({
          where: { id_produk: dto.id_produk },
          include: {
            produk: true,
            tipeHarga: true,
          },
          orderBy: { id_tipe_harga: 'asc' },
        });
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

  async updateForProduct(idProduk: number, dto: UpdateProdukHargaDto) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await this.validatePriceList(tx, idProduk, dto.daftar_harga);

        for (const { id_tipe_harga, harga } of dto.daftar_harga) {
          await tx.produkHarga.upsert({
            where: {
              id_produk_id_tipe_harga: {
                id_produk: idProduk,
                id_tipe_harga,
              },
            },
            create: {
              id_produk: idProduk,
              id_tipe_harga,
              harga,
            },
            update: { harga },
          });
        }

        return tx.produkHarga.findMany({
          where: { id_produk: idProduk },
          include: {
            produk: true,
            tipeHarga: true,
          },
          orderBy: { id_tipe_harga: 'asc' },
        });
      });
    } catch (error) {
      if (this.isPriceCompositeUniqueViolation(error)) {
        throw new ConflictException(DUPLICATE_PRICE_MESSAGE);
      }
      throw error;
    }
  }

  rejectSingleRowUpdate(_id: number): never {
    throw new MethodNotAllowedException(
      'Pembaruan satuan tidak diizinkan. Gunakan PUT /produk-harga/produk/:id_produk dengan daftar harga lengkap.',
    );
  }

  remove(_id: number): never {
    throw new MethodNotAllowedException(
      'Harga produk tidak dapat dihapus satuan. Gunakan PUT /produk-harga/produk/:id_produk dengan daftar harga lengkap.',
    );
  }

  private async validatePriceList(
    tx: Prisma.TransactionClient,
    idProduk: number,
    prices: SubmittedPrice[],
  ): Promise<void> {
    const product = await tx.produk.findUnique({
      where: { id_produk: idProduk },
      select: { id_produk: true },
    });
    if (!product) {
      throw new NotFoundException(`Produk dengan ID ${idProduk} tidak ditemukan`);
    }

    const submittedIds = new Set<number>();
    for (const price of prices) {
      if (!Number.isFinite(price.harga) || price.harga <= 0) {
        throw new BadRequestException('Harga harus lebih besar dari 0');
      }
      if (submittedIds.has(price.id_tipe_harga)) {
        throw new BadRequestException(
          `Tipe Harga ${price.id_tipe_harga} dikirim lebih dari satu kali`,
        );
      }
      submittedIds.add(price.id_tipe_harga);
    }

    const types = await tx.tipeHarga.findMany({
      where: {
        OR: [
          { is_active: true },
          { id_tipe_harga: { in: [...submittedIds] } },
        ],
      },
      select: { id_tipe_harga: true, is_active: true },
    });
    const typeById = new Map(
      types.map((type) => [type.id_tipe_harga, type]),
    );

    for (const idTipeHarga of submittedIds) {
      const type = typeById.get(idTipeHarga);
      if (!type) {
        throw new NotFoundException(
          `Tipe Harga dengan ID ${idTipeHarga} tidak ditemukan`,
        );
      }
    }

    const activeTypeIds = types
      .filter((type) => type.is_active)
      .map((type) => type.id_tipe_harga);
    const missingIds = activeTypeIds.filter((id) => !submittedIds.has(id));
    if (missingIds.length > 0) {
      throw new BadRequestException(
        `${INCOMPLETE_PRICE_LIST_MESSAGE}. Tipe Harga yang belum diisi: ${missingIds.join(', ') || '-'}`,
      );
    }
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
