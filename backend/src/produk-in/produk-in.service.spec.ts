import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ProdukInService } from './produk-in.service';
import { CreateProdukInDto } from './dto/create-produk-in.dto';

type MockTransaction = {
  batchProduk: {
    findUnique: jest.Mock;
    updateMany: jest.Mock;
  };
  produkIn: {
    create: jest.Mock;
  };
  stokGudang: {
    upsert: jest.Mock;
  };
  mutasiBatch: {
    create: jest.Mock;
  };
};

const makeTransaction = (): MockTransaction => ({
  batchProduk: {
    findUnique: jest.fn(),
    updateMany: jest.fn().mockResolvedValue({ count: 1 }),
  },
  produkIn: {
    create: jest.fn().mockResolvedValue({ id_produk_in: 100 }),
  },
  stokGudang: {
    upsert: jest.fn().mockResolvedValue({}),
  },
  mutasiBatch: {
    create: jest.fn().mockResolvedValue({}),
  },
});

const makeDto = (
  detailProdukIn: CreateProdukInDto['detailProdukIn'],
): CreateProdukInDto => ({
  id_gudang: 1,
  tanggal: '2026-10-26',
  jenis_transaksi: 'STOCK_IN',
  detailProdukIn,
});

describe('ProdukInService', () => {
  let service: ProdukInService;
  let tx: MockTransaction;
  let transaction: jest.Mock;
  let findProdukIn: jest.Mock;
  let updateProdukIn: jest.Mock;

  beforeEach(() => {
    tx = makeTransaction();
    const batches = new Map([
      [10, { id_batch: 10, id_produk: 1, kode_batch: 'B-10', stok: 5 }],
      [11, { id_batch: 11, id_produk: 1, kode_batch: 'B-11', stok: 8 }],
    ]);
    tx.batchProduk.findUnique.mockImplementation(
      ({ where }: { where: { id_batch: number } }) =>
        Promise.resolve(batches.get(where.id_batch) ?? null),
    );
    transaction = jest.fn(
      (callback: (client: MockTransaction) => Promise<unknown>) =>
        callback(tx),
    );
    findProdukIn = jest.fn().mockResolvedValue({ id_produk_in: 7 });
    updateProdukIn = jest.fn().mockResolvedValue({ id_produk_in: 7 });

    const prisma = {
      $transaction: transaction,
      produkIn: {
        findUnique: findProdukIn,
        update: updateProdukIn,
      },
    };
    service = new ProdukInService(prisma as unknown as PrismaService);
  });

  it('rejects duplicate batch details whose combined quantity exceeds stock', async () => {
    await expect(
      service.create(
        makeDto([
          { id_produk: 1, id_batch: 10, qty: 3 },
          { id_produk: 1, id_batch: 10, qty: 3 },
        ]),
      ),
    ).rejects.toThrow('Tersedia 5, diminta 6');

    expect(tx.produkIn.create).not.toHaveBeenCalled();
    expect(tx.batchProduk.updateMany).not.toHaveBeenCalled();
    expect(tx.stokGudang.upsert).not.toHaveBeenCalled();
    expect(tx.mutasiBatch.create).not.toHaveBeenCalled();
  });

  it('decrements a duplicate batch once by the combined quantity when stock is sufficient', async () => {
    await service.create(
      makeDto([
        { id_produk: 1, id_batch: 10, qty: 2 },
        { id_produk: 1, id_batch: 10, qty: 3 },
      ]),
    );

    expect(tx.batchProduk.updateMany).toHaveBeenCalledTimes(1);
    expect(tx.batchProduk.updateMany).toHaveBeenCalledWith({
      where: { id_batch: 10, stok: { gte: 5 } },
      data: { stok: { decrement: 5 } },
    });
    expect(tx.stokGudang.upsert).toHaveBeenCalledTimes(2);
    expect(tx.mutasiBatch.create).toHaveBeenCalledTimes(2);
  });

  it('decrements different batches independently', async () => {
    await service.create(
      makeDto([
        { id_produk: 1, id_batch: 10, qty: 2 },
        { id_produk: 1, id_batch: 11, qty: 4 },
      ]),
    );

    expect(tx.batchProduk.updateMany).toHaveBeenNthCalledWith(1, {
      where: { id_batch: 10, stok: { gte: 2 } },
      data: { stok: { decrement: 2 } },
    });
    expect(tx.batchProduk.updateMany).toHaveBeenNthCalledWith(2, {
      where: { id_batch: 11, stok: { gte: 4 } },
      data: { stok: { decrement: 4 } },
    });
  });

  it('uses each detail product, batch, warehouse, and quantity for stock and mutation records', async () => {
    await service.create(
      makeDto([
        { id_produk: 1, id_batch: 10, qty: 2 },
        { id_produk: 1, id_batch: 11, qty: 4 },
      ]),
    );

    expect(tx.stokGudang.upsert).toHaveBeenNthCalledWith(1, {
      where: {
        id_batch_id_gudang: { id_batch: 10, id_gudang: 1 },
      },
      create: { id_batch: 10, id_gudang: 1, stok: 2 },
      update: { stok: { increment: 2 } },
    });
    expect(tx.stokGudang.upsert).toHaveBeenNthCalledWith(2, {
      where: {
        id_batch_id_gudang: { id_batch: 11, id_gudang: 1 },
      },
      create: { id_batch: 11, id_gudang: 1, stok: 4 },
      update: { stok: { increment: 4 } },
    });
    expect(tx.mutasiBatch.create).toHaveBeenNthCalledWith(1, {
      data: expect.objectContaining({
        id_produk: 1,
        id_batch: 10,
        id_gudang: 1,
        stok_masuk: 2,
        stok_keluar: 0,
      }),
    });
    expect(tx.mutasiBatch.create).toHaveBeenNthCalledWith(2, {
      data: expect.objectContaining({
        id_produk: 1,
        id_batch: 11,
        id_gudang: 1,
        stok_masuk: 4,
        stok_keluar: 0,
      }),
    });
  });

  it('propagates a StokGudang upsert failure and does not continue to mutations', async () => {
    const failure = new Error('StokGudang upsert failed');
    tx.stokGudang.upsert.mockRejectedValue(failure);

    await expect(
      service.create(
        makeDto([
          { id_produk: 1, id_batch: 10, qty: 2 },
          { id_produk: 1, id_batch: 11, qty: 4 },
        ]),
      ),
    ).rejects.toBe(failure);

    expect(tx.stokGudang.upsert).toHaveBeenCalledTimes(1);
    expect(tx.mutasiBatch.create).not.toHaveBeenCalled();
  });

  it('propagates a MutasiBatch failure and does not process later details', async () => {
    const failure = new Error('MutasiBatch create failed');
    tx.mutasiBatch.create.mockRejectedValue(failure);

    await expect(
      service.create(
        makeDto([
          { id_produk: 1, id_batch: 10, qty: 2 },
          { id_produk: 1, id_batch: 11, qty: 4 },
        ]),
      ),
    ).rejects.toBe(failure);

    expect(tx.stokGudang.upsert).toHaveBeenCalledTimes(1);
    expect(tx.mutasiBatch.create).toHaveBeenCalledTimes(1);
  });

  it('rejects a batch that does not exist before creating the transaction record', async () => {
    tx.batchProduk.findUnique.mockResolvedValue(null);

    await expect(
      service.create(
        makeDto([{ id_produk: 1, id_batch: 99, qty: 1 }]),
      ),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(tx.produkIn.create).not.toHaveBeenCalled();
    expect(tx.batchProduk.updateMany).not.toHaveBeenCalled();
    expect(tx.stokGudang.upsert).not.toHaveBeenCalled();
    expect(tx.mutasiBatch.create).not.toHaveBeenCalled();
  });

  it('rejects a product that does not match the batch before creating the transaction record', async () => {
    await expect(
      service.create(
        makeDto([{ id_produk: 2, id_batch: 10, qty: 1 }]),
      ),
    ).rejects.toThrow('Produk tidak sesuai dengan batch 10');

    expect(tx.produkIn.create).not.toHaveBeenCalled();
    expect(tx.batchProduk.updateMany).not.toHaveBeenCalled();
    expect(tx.stokGudang.upsert).not.toHaveBeenCalled();
    expect(tx.mutasiBatch.create).not.toHaveBeenCalled();
  });

  it('fails the transaction callback if stock changes before the conditional decrement', async () => {
    tx.batchProduk.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      service.create(
        makeDto([{ id_produk: 1, id_batch: 10, qty: 2 }]),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(tx.produkIn.create).toHaveBeenCalledTimes(1);
    expect(tx.stokGudang.upsert).not.toHaveBeenCalled();
    expect(tx.mutasiBatch.create).not.toHaveBeenCalled();
  });

  it('updates header fields without touching details or stock', async () => {
    await service.update(7, { source_type: 'TOKO' });

    expect(updateProdukIn).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id_produk_in: 7 },
        data: { source_type: 'TOKO' },
      }),
    );
    expect(transaction).not.toHaveBeenCalled();
  });

  it('rejects detail updates without issuing a database update', async () => {
    await expect(
      service.update(7, {
        detailProdukIn: [{ id_produk: 1, id_batch: 10, qty: 2 }],
      }),
    ).rejects.toThrow('rekonsiliasi stok dan mutasi belum didukung');

    expect(findProdukIn).not.toHaveBeenCalled();
    expect(updateProdukIn).not.toHaveBeenCalled();
  });

  it('rejects changing the warehouse without reconciling inventory', async () => {
    findProdukIn.mockResolvedValue({ id_produk_in: 7, id_gudang: 1 });

    await expect(service.update(7, { id_gudang: 2 })).rejects.toThrow(
      'Gudang transaksi tidak dapat diubah',
    );

    expect(updateProdukIn).not.toHaveBeenCalled();
  });
});
