import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ProdukHargaService } from './produk-harga.service';

describe('ProdukHargaService', () => {
  const activeTypes = [
    { id_tipe_harga: 1, is_active: true },
    { id_tipe_harga: 2, is_active: true },
  ];
  const tx = {
    produk: {
      findUnique: jest.fn(),
    },
    tipeHarga: {
      findMany: jest.fn(),
    },
    produkHarga: {
      findMany: jest.fn(),
      createMany: jest.fn(),
      upsert: jest.fn(),
    },
  };
  const prisma = {
    $transaction: jest.fn(),
    produkHarga: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
    },
  };
  const fullPriceList = [
    { id_tipe_harga: 1, harga: 100 },
    { id_tipe_harga: 2, harga: 150 },
  ];
  let service: ProdukHargaService;

  beforeEach(() => {
    jest.resetAllMocks();
    tx.produk.findUnique.mockResolvedValue({ id_produk: 3 });
    tx.tipeHarga.findMany.mockResolvedValue(activeTypes);
    tx.produkHarga.findMany.mockResolvedValue([]);
    tx.produkHarga.createMany.mockResolvedValue({ count: 2 });
    tx.produkHarga.upsert.mockResolvedValue({});
    prisma.$transaction.mockImplementation((callback) => callback(tx));
    service = new ProdukHargaService(prisma as unknown as PrismaService);
  });

  it('creates prices for every active type without requiring inactive types', async () => {
    const result = [
      { id_produk_harga: 1, id_produk: 3, id_tipe_harga: 1, harga: 100 },
      { id_produk_harga: 2, id_produk: 3, id_tipe_harga: 2, harga: 150 },
    ];
    tx.produkHarga.findMany.mockResolvedValue(result);

    await expect(
      service.create({ id_produk: 3, daftar_harga: fullPriceList }),
    ).resolves.toBe(result);

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.produkHarga.createMany).toHaveBeenCalledWith({
      data: [
        { id_produk: 3, id_tipe_harga: 1, harga: 100 },
        { id_produk: 3, id_tipe_harga: 2, harga: 150 },
      ],
    });
    expect(tx.produkHarga.findMany).toHaveBeenCalledWith({
      where: { id_produk: 3 },
      include: { produk: true, tipeHarga: true },
      orderBy: { id_tipe_harga: 'asc' },
    });
  });

  it('rejects create when an active type is omitted', async () => {
    await expect(
      service.create({
        id_produk: 3,
        daftar_harga: [{ id_tipe_harga: 1, harga: 100 }],
      }),
    ).rejects.toThrow(BadRequestException);

    expect(tx.produkHarga.createMany).not.toHaveBeenCalled();
  });

  it('creates prices for every active type and an optional inactive type', async () => {
    tx.tipeHarga.findMany.mockResolvedValue([
      ...activeTypes,
      { id_tipe_harga: 9, is_active: false },
    ]);
    const result = [
      { id_produk_harga: 1, id_produk: 3, id_tipe_harga: 1, harga: 100 },
      { id_produk_harga: 2, id_produk: 3, id_tipe_harga: 2, harga: 150 },
      { id_produk_harga: 3, id_produk: 3, id_tipe_harga: 9, harga: 200 },
    ];
    tx.produkHarga.findMany.mockResolvedValue(result);

    await expect(
      service.create({
        id_produk: 3,
        daftar_harga: [
          ...fullPriceList,
          { id_tipe_harga: 9, harga: 200 },
        ],
      }),
    ).resolves.toBe(result);

    expect(tx.produkHarga.createMany).toHaveBeenCalledWith({
      data: [
        { id_produk: 3, id_tipe_harga: 1, harga: 100 },
        { id_produk: 3, id_tipe_harga: 2, harga: 150 },
        { id_produk: 3, id_tipe_harga: 9, harga: 200 },
      ],
    });
  });

  it.each([0, -1])('rejects price %s', async (harga) => {
    await expect(
      service.create({
        id_produk: 3,
        daftar_harga: [
          { id_tipe_harga: 1, harga },
          fullPriceList[1],
        ],
      }),
    ).rejects.toThrow(BadRequestException);

    expect(tx.produkHarga.createMany).not.toHaveBeenCalled();
  });

  it('rejects duplicate type IDs in one request', async () => {
    await expect(
      service.create({
        id_produk: 3,
        daftar_harga: [
          { id_tipe_harga: 1, harga: 100 },
          { id_tipe_harga: 1, harga: 125 },
          { id_tipe_harga: 2, harga: 150 },
        ],
      }),
    ).rejects.toThrow('dikirim lebih dari satu kali');

    expect(tx.produkHarga.createMany).not.toHaveBeenCalled();
  });

  it('rejects a missing product', async () => {
    tx.produk.findUnique.mockResolvedValue(null);

    await expect(
      service.create({ id_produk: 404, daftar_harga: fullPriceList }),
    ).rejects.toThrow(NotFoundException);

    expect(tx.tipeHarga.findMany).not.toHaveBeenCalled();
    expect(tx.produkHarga.createMany).not.toHaveBeenCalled();
  });

  it('rejects a missing price type', async () => {
    await expect(
      service.create({
        id_produk: 3,
        daftar_harga: [
          { id_tipe_harga: 1, harga: 100 },
          { id_tipe_harga: 404, harga: 150 },
        ],
      }),
    ).rejects.toThrow(NotFoundException);

    expect(tx.produkHarga.createMany).not.toHaveBeenCalled();
  });

  it('maps a preexisting product/type pair conflict', async () => {
    const conflict = new Prisma.PrismaClientKnownRequestError(
      'Unique constraint failed',
      {
        code: 'P2002',
        clientVersion: 'test',
        meta: { target: ['id_produk', 'id_tipe_harga'] },
      },
    );
    tx.produkHarga.createMany.mockRejectedValue(conflict);

    await expect(
      service.create({ id_produk: 3, daftar_harga: fullPriceList }),
    ).rejects.toThrow(ConflictException);
  });

  it('updates all active prices atomically', async () => {
    const result = [
      { id_produk_harga: 1, id_produk: 3, id_tipe_harga: 1, harga: 120 },
      { id_produk_harga: 2, id_produk: 3, id_tipe_harga: 2, harga: 170 },
    ];
    tx.produkHarga.findMany.mockResolvedValue(result);

    await expect(
      service.updateForProduct(3, { daftar_harga: [
        { id_tipe_harga: 1, harga: 120 },
        { id_tipe_harga: 2, harga: 170 },
      ] }),
    ).resolves.toBe(result);

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.produkHarga.upsert).toHaveBeenCalledTimes(2);
    expect(tx.produkHarga.upsert).toHaveBeenNthCalledWith(1, {
      where: {
        id_produk_id_tipe_harga: { id_produk: 3, id_tipe_harga: 1 },
      },
      create: { id_produk: 3, id_tipe_harga: 1, harga: 120 },
      update: { harga: 120 },
    });
    expect(tx.produkHarga.upsert).toHaveBeenNthCalledWith(2, {
      where: {
        id_produk_id_tipe_harga: { id_produk: 3, id_tipe_harga: 2 },
      },
      create: { id_produk: 3, id_tipe_harga: 2, harga: 170 },
      update: { harga: 170 },
    });
  });

  it('preserves stored prices for inactive types during update', async () => {
    const inactivePrice = {
      id_produk_harga: 9,
      id_produk: 3,
      id_tipe_harga: 9,
      harga: 80,
      tipeHarga: { id_tipe_harga: 9, is_active: false },
    };
    const result = [
      { id_produk_harga: 1, id_produk: 3, id_tipe_harga: 1, harga: 120 },
      { id_produk_harga: 2, id_produk: 3, id_tipe_harga: 2, harga: 170 },
      inactivePrice,
    ];
    tx.produkHarga.findMany.mockResolvedValue(result);

    await expect(
      service.updateForProduct(3, { daftar_harga: [
        { id_tipe_harga: 1, harga: 120 },
        { id_tipe_harga: 2, harga: 170 },
      ] }),
    ).resolves.toContain(inactivePrice);

    expect(tx.produkHarga.upsert).toHaveBeenCalledTimes(2);
    expect(tx.produkHarga.upsert).not.toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id_produk_id_tipe_harga: { id_produk: 3, id_tipe_harga: 9 },
        }),
      }),
    );
  });

  it('updates an optional inactive type price', async () => {
    tx.tipeHarga.findMany.mockResolvedValue([
      ...activeTypes,
      { id_tipe_harga: 9, is_active: false },
    ]);

    await service.updateForProduct(3, {
      daftar_harga: [
        { id_tipe_harga: 1, harga: 120 },
        { id_tipe_harga: 2, harga: 170 },
        { id_tipe_harga: 9, harga: 90 },
      ],
    });

    expect(tx.produkHarga.upsert).toHaveBeenCalledTimes(3);
    expect(tx.produkHarga.upsert).toHaveBeenNthCalledWith(3, {
      where: {
        id_produk_id_tipe_harga: { id_produk: 3, id_tipe_harga: 9 },
      },
      create: { id_produk: 3, id_tipe_harga: 9, harga: 90 },
      update: { harga: 90 },
    });
  });

  it('aborts the aggregate update transaction when one item fails', async () => {
    const failure = new Error('Second price write failed');
    tx.tipeHarga.findMany.mockResolvedValue([
      ...activeTypes,
      { id_tipe_harga: 9, is_active: false },
    ]);
    tx.produkHarga.upsert
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(failure);

    await expect(
      service.updateForProduct(3, { daftar_harga: [
        { id_tipe_harga: 1, harga: 120 },
        { id_tipe_harga: 2, harga: 170 },
        { id_tipe_harga: 9, harga: 90 },
      ] }),
    ).rejects.toBe(failure);

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.produkHarga.upsert).toHaveBeenCalledTimes(3);
    expect(tx.produkHarga.findMany).not.toHaveBeenCalled();
  });
});
