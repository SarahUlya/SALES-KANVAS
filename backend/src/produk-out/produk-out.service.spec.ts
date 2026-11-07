import { BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ProdukOutService } from './produk-out.service';
import { CreateProdukOutDto } from './dto/create-produk-out.dto';

type MockTransaction = {
  rencanaKanvas: {
    findUnique: jest.Mock;
  };
  stokGudang: {
    findMany: jest.Mock;
    updateMany: jest.Mock;
  };
  produkOut: {
    create: jest.Mock;
  };
  mutasiBatch: {
    create: jest.Mock;
  };
};

const makeTransaction = (): MockTransaction => ({
  rencanaKanvas: {
    findUnique: jest
      .fn()
      .mockResolvedValue({ id_rencana: 3, status: 'DISETUJUI' }),
  },
  stokGudang: {
    findMany: jest.fn().mockResolvedValue([
      { id_batch: 10, stok: 5, batch: { id_produk: 1 } },
    ]),
    updateMany: jest.fn().mockResolvedValue({ count: 1 }),
  },
  produkOut: {
    create: jest.fn().mockResolvedValue({ id_produk_out: 100 }),
  },
  mutasiBatch: {
    create: jest.fn().mockResolvedValue({}),
  },
});

const makeDto = (): CreateProdukOutDto => ({
  id_rencana: 3,
  id_gudang: 1,
  tanggal: '2026-10-26',
  detailProdukOut: [{ id_produk: 1, qty: 2 }],
});

describe('ProdukOutService', () => {
  let service: ProdukOutService;
  let tx: MockTransaction;
  let transaction: jest.Mock;
  let findProdukOut: jest.Mock;
  let findPlan: jest.Mock;
  let updateProdukOut: jest.Mock;

  beforeEach(() => {
    tx = makeTransaction();
    transaction = jest.fn(
      (callback: (client: MockTransaction) => Promise<unknown>) =>
        callback(tx),
    );
    findProdukOut = jest.fn().mockResolvedValue({ id_produk_out: 7 });
    findPlan = jest.fn();
    updateProdukOut = jest.fn().mockResolvedValue({ id_produk_out: 7 });
    const prisma = {
      $transaction: transaction,
      rencanaKanvas: {
        findUnique: findPlan,
      },
      produkOut: {
        findUnique: findProdukOut,
        update: updateProdukOut,
      },
    };
    service = new ProdukOutService(prisma as unknown as PrismaService);
  });

  it('updates header fields without touching details or stock', async () => {
    await service.update(7, { source_type: 'TOKO' }, 1, '127.0.0.1');

    expect(updateProdukOut).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id_produk_out: 7 },
        data: { source_type: 'TOKO' },
      }),
    );
    expect(transaction).not.toHaveBeenCalled();
    expect(findPlan).not.toHaveBeenCalled();
  });

  it('rejects changing to a plan that does not exist', async () => {
    findProdukOut.mockResolvedValue({
      id_produk_out: 7,
      id_rencana: 3,
      id_gudang: 1,
    });
    findPlan.mockResolvedValue(null);

    await expect(
      service.update(7, { id_rencana: 4 }, 1, '127.0.0.1'),
    ).rejects.toThrow('Plan tidak ditemukan');

    expect(findPlan).toHaveBeenCalledWith({
      where: { id_rencana: 4 },
      select: { id_rencana: true, status: true },
    });
    expect(updateProdukOut).not.toHaveBeenCalled();
  });

  it('rejects changing to a plan that is not approved', async () => {
    findProdukOut.mockResolvedValue({
      id_produk_out: 7,
      id_rencana: 3,
      id_gudang: 1,
    });
    findPlan.mockResolvedValue({ id_rencana: 4, status: 'DRAFT' });

    await expect(
      service.update(7, { id_rencana: 4 }, 1, '127.0.0.1'),
    ).rejects.toThrow('DISETUJUI');

    expect(findPlan).toHaveBeenCalledWith({
      where: { id_rencana: 4 },
      select: { id_rencana: true, status: true },
    });
    expect(updateProdukOut).not.toHaveBeenCalled();
  });

  it('does not query a plan when updating without changing id_rencana', async () => {
    findProdukOut.mockResolvedValue({
      id_produk_out: 7,
      id_rencana: 3,
      id_gudang: 1,
    });

    await service.update(7, { source_type: 'TOKO' }, 1, '127.0.0.1');

    expect(findPlan).not.toHaveBeenCalled();
    expect(updateProdukOut).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id_produk_out: 7 },
        data: { source_type: 'TOKO' },
      }),
    );
  });

  it('does not query a plan when id_rencana is unchanged', async () => {
    findProdukOut.mockResolvedValue({
      id_produk_out: 7,
      id_rencana: 3,
      id_gudang: 1,
    });

    await service.update(7, { id_rencana: 3 }, 1, '127.0.0.1');

    expect(findPlan).not.toHaveBeenCalled();
    expect(updateProdukOut).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id_produk_out: 7 },
        data: { id_rencana: 3 },
      }),
    );
  });

  it('rejects detail updates without issuing a database update', async () => {
    await expect(
      service.update(
        7,
        { detailProdukOut: [{ id_produk: 1, qty: 2 }] },
        1,
        '127.0.0.1',
      ),
    ).rejects.toThrow('rekonsiliasi stok dan mutasi belum didukung');

    expect(findProdukOut).not.toHaveBeenCalled();
    expect(updateProdukOut).not.toHaveBeenCalled();
  });

  it('rejects changing the warehouse without reconciling inventory', async () => {
    findProdukOut.mockResolvedValue({ id_produk_out: 7, id_gudang: 1 });

    await expect(
      service.update(7, { id_gudang: 2 }, 1, '127.0.0.1'),
    ).rejects.toThrow('Gudang transaksi tidak dapat diubah');

    expect(updateProdukOut).not.toHaveBeenCalled();
  });

  it('rejects creating Produk Out when the plan does not exist', async () => {
    tx.rencanaKanvas.findUnique.mockResolvedValue(null);

    await expect(
      service.create(makeDto(), 1, '127.0.0.1'),
    ).rejects.toThrow('Plan tidak ditemukan');

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(tx.stokGudang.findMany).not.toHaveBeenCalled();
    expect(tx.produkOut.create).not.toHaveBeenCalled();
    expect(tx.stokGudang.updateMany).not.toHaveBeenCalled();
    expect(tx.mutasiBatch.create).not.toHaveBeenCalled();
  });

  it('rejects creating Produk Out when the plan is not approved', async () => {
    tx.rencanaKanvas.findUnique.mockResolvedValue({
      id_rencana: 3,
      status: 'DRAFT',
    });

    await expect(
      service.create(makeDto(), 1, '127.0.0.1'),
    ).rejects.toThrow('DISETUJUI');

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(tx.stokGudang.findMany).not.toHaveBeenCalled();
    expect(tx.produkOut.create).not.toHaveBeenCalled();
    expect(tx.stokGudang.updateMany).not.toHaveBeenCalled();
    expect(tx.mutasiBatch.create).not.toHaveBeenCalled();
  });

  it('uses the nearest unexpired batch first', async () => {
    tx.stokGudang.findMany.mockResolvedValue([
      { id_batch: 12, stok: 4, batch: { id_produk: 1 } },
      { id_batch: 14, stok: 6, batch: { id_produk: 1 } },
    ]);

    await service.create(
      { ...makeDto(), detailProdukOut: [{ id_produk: 1, qty: 3 }] },
      1,
      '127.0.0.1',
    );

    expect(tx.stokGudang.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id_gudang: 1,
          batch: expect.objectContaining({
            is: expect.objectContaining({
              id_produk: { in: [1] },
              expired_date: { gte: expect.any(Date) },
            }),
          }),
        }),
        orderBy: [
          { batch: { expired_date: 'asc' } },
          { id_batch: 'asc' },
        ],
      }),
    );
    expect(tx.produkOut.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          detailProdukOut: {
            create: [{ id_produk: 1, id_batch: 12, qty: 3 }],
          },
        }),
      }),
    );
    expect(tx.stokGudang.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id_batch: 12, id_gudang: 1, stok: { gte: 3 } },
      }),
    );
  });

  it('allocates the requested quantity across batches in FEFO order', async () => {
    tx.stokGudang.findMany.mockResolvedValue([
      { id_batch: 10, stok: 2, batch: { id_produk: 1 } },
      { id_batch: 11, stok: 5, batch: { id_produk: 1 } },
    ]);

    await service.create(
      { ...makeDto(), detailProdukOut: [{ id_produk: 1, qty: 6 }] },
      1,
      '127.0.0.1',
    );

    expect(tx.produkOut.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          detailProdukOut: {
            create: [
              { id_produk: 1, id_batch: 10, qty: 2 },
              { id_produk: 1, id_batch: 11, qty: 4 },
            ],
          },
        }),
      }),
    );
    expect(tx.stokGudang.updateMany).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: { id_batch: 10, id_gudang: 1, stok: { gte: 2 } },
      }),
    );
    expect(tx.stokGudang.updateMany).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: { id_batch: 11, id_gudang: 1, stok: { gte: 4 } },
      }),
    );
    expect(tx.mutasiBatch.create).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        data: expect.objectContaining({
          id_batch: 10,
          stok_keluar: 2,
        }),
      }),
    );
    expect(tx.mutasiBatch.create).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        data: expect.objectContaining({
          id_batch: 11,
          stok_keluar: 4,
        }),
      }),
    );
  });

  it('rejects when eligible stock is insufficient and leaves inventory untouched', async () => {
    tx.stokGudang.findMany.mockResolvedValue([
      { id_batch: 10, stok: 1, batch: { id_produk: 1 } },
    ]);

    await expect(
      service.create(
        { ...makeDto(), detailProdukOut: [{ id_produk: 1, qty: 2 }] },
        1,
        '127.0.0.1',
      ),
    ).rejects.toThrow('Stok gudang yang belum kedaluwarsa tidak cukup');

    expect(tx.produkOut.create).not.toHaveBeenCalled();
    expect(tx.stokGudang.updateMany).not.toHaveBeenCalled();
    expect(tx.mutasiBatch.create).not.toHaveBeenCalled();
  });

  it('filters expired batches using the Jakarta calendar date', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-10-27T18:00:00.000Z'));
    tx.stokGudang.findMany.mockResolvedValue([]);

    try {
      await expect(
        service.create(
          { ...makeDto(), detailProdukOut: [{ id_produk: 1, qty: 1 }] },
          1,
          '127.0.0.1',
        ),
      ).rejects.toThrow('Stok gudang yang belum kedaluwarsa tidak cukup');
    } finally {
      jest.useRealTimers();
    }

    expect(tx.stokGudang.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          batch: expect.objectContaining({
            is: expect.objectContaining({
              expired_date: { gte: new Date('2026-10-28T00:00:00.000Z') },
            }),
          }),
        }),
      }),
    );
    expect(tx.produkOut.create).not.toHaveBeenCalled();
  });

  it('fails the transaction callback if warehouse stock changes before decrement', async () => {
    tx.stokGudang.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      service.create(makeDto(), 1, '127.0.0.1'),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(tx.produkOut.create).toHaveBeenCalledTimes(1);
    expect(tx.mutasiBatch.create).not.toHaveBeenCalled();
  });
});
