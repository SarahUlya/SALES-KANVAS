import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ProdukHargaService } from './produk-harga.service';

describe('ProdukHargaService', () => {
  const prisma = {
    produkHarga: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  };
  let service: ProdukHargaService;

  beforeEach(() => {
    jest.resetAllMocks();
    service = new ProdukHargaService(prisma as unknown as PrismaService);
  });

  it('rejects creating a duplicate product and price type pair', async () => {
    prisma.produkHarga.findFirst.mockResolvedValue({ id_produk_harga: 7 });

    await expect(
      service.create({ id_produk: 2, id_tipe_harga: 3, harga: 100 }),
    ).rejects.toThrow(ConflictException);

    expect(prisma.produkHarga.create).not.toHaveBeenCalled();
  });

  it('rejects a duplicate update using the final pair from the current row and DTO', async () => {
    prisma.produkHarga.findUnique.mockResolvedValue({
      id_produk: 2,
      id_tipe_harga: 3,
    });
    prisma.produkHarga.findFirst.mockResolvedValue({ id_produk_harga: 8 });

    await expect(
      service.update(7, { id_tipe_harga: 4 }),
    ).rejects.toThrow(ConflictException);

    expect(prisma.produkHarga.findFirst).toHaveBeenCalledWith({
      where: {
        id_produk: 2,
        id_tipe_harga: 4,
        id_produk_harga: { not: 7 },
      },
      select: { id_produk_harga: true },
    });
    expect(prisma.produkHarga.update).not.toHaveBeenCalled();
  });

  it('allows updating a price without changing its pair', async () => {
    const result = { id_produk_harga: 7, id_produk: 2, id_tipe_harga: 3 };
    prisma.produkHarga.findUnique.mockResolvedValue({
      id_produk: 2,
      id_tipe_harga: 3,
    });
    prisma.produkHarga.findFirst.mockResolvedValue(null);
    prisma.produkHarga.update.mockResolvedValue(result);

    await expect(
      service.update(7, { harga: 125 }),
    ).resolves.toBe(result);

    expect(prisma.produkHarga.findFirst).toHaveBeenCalledWith({
      where: {
        id_produk: 2,
        id_tipe_harga: 3,
        id_produk_harga: { not: 7 },
      },
      select: { id_produk_harga: true },
    });
    expect(prisma.produkHarga.update).toHaveBeenCalled();
  });

  it('allows updating to an unused product and price type pair', async () => {
    const result = { id_produk_harga: 7, id_produk: 5, id_tipe_harga: 3 };
    prisma.produkHarga.findUnique.mockResolvedValue({
      id_produk: 2,
      id_tipe_harga: 3,
    });
    prisma.produkHarga.findFirst.mockResolvedValue(null);
    prisma.produkHarga.update.mockResolvedValue(result);

    await expect(
      service.update(7, { id_produk: 5 }),
    ).resolves.toBe(result);

    expect(prisma.produkHarga.findFirst).toHaveBeenCalledWith({
      where: {
        id_produk: 5,
        id_tipe_harga: 3,
        id_produk_harga: { not: 7 },
      },
      select: { id_produk_harga: true },
    });
  });

  it('creates a valid product and price type pair', async () => {
    const dto = { id_produk: 2, id_tipe_harga: 4, harga: 150 };
    const result = { id_produk_harga: 9, ...dto };
    prisma.produkHarga.findFirst.mockResolvedValue(null);
    prisma.produkHarga.create.mockResolvedValue(result);

    await expect(service.create(dto)).resolves.toBe(result);

    expect(prisma.produkHarga.create).toHaveBeenCalledWith({
      data: dto,
      include: { produk: true, tipeHarga: true },
    });
  });

  it('maps a composite-pair P2002 to a conflict response', async () => {
    const conflict = new Prisma.PrismaClientKnownRequestError(
      'Unique constraint failed',
      {
        code: 'P2002',
        clientVersion: 'test',
        meta: { target: ['id_produk', 'id_tipe_harga'] },
      },
    );
    prisma.produkHarga.findFirst.mockResolvedValue(null);
    prisma.produkHarga.create.mockRejectedValue(conflict);

    await expect(
      service.create({ id_produk: 2, id_tipe_harga: 4, harga: 150 }),
    ).rejects.toThrow(ConflictException);
  });

  it('maps a composite-pair P2002 during update to a conflict response', async () => {
    const conflict = new Prisma.PrismaClientKnownRequestError(
      'Unique constraint failed',
      {
        code: 'P2002',
        clientVersion: 'test',
        meta: { target: ['id_produk', 'id_tipe_harga'] },
      },
    );
    prisma.produkHarga.findUnique.mockResolvedValue({
      id_produk: 2,
      id_tipe_harga: 3,
    });
    prisma.produkHarga.findFirst.mockResolvedValue(null);
    prisma.produkHarga.update.mockRejectedValue(conflict);

    await expect(
      service.update(7, { id_tipe_harga: 4 }),
    ).rejects.toThrow(ConflictException);
  });

  it('rethrows unrelated P2002 errors', async () => {
    const conflict = new Prisma.PrismaClientKnownRequestError(
      'Unique constraint failed',
      {
        code: 'P2002',
        clientVersion: 'test',
        meta: { target: ['id_produk_harga'] },
      },
    );
    prisma.produkHarga.findFirst.mockResolvedValue(null);
    prisma.produkHarga.create.mockRejectedValue(conflict);

    await expect(
      service.create({ id_produk: 2, id_tipe_harga: 4, harga: 150 }),
    ).rejects.toBe(conflict);
  });

  it('rethrows other database errors', async () => {
    const error = new Error('Database connection failed');
    prisma.produkHarga.findFirst.mockResolvedValue(null);
    prisma.produkHarga.create.mockRejectedValue(error);

    await expect(
      service.create({ id_produk: 2, id_tipe_harga: 4, harga: 150 }),
    ).rejects.toBe(error);
  });
});
