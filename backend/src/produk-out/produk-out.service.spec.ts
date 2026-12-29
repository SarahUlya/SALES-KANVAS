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
  stokSales: {
    upsert: jest.Mock;
  };
  mutasiStokSales: {
    create: jest.Mock;
  };
  mutasiBatch: {
    create: jest.Mock;
  };
  $queryRaw: jest.Mock;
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
  stokSales: {
    upsert: jest.fn().mockResolvedValue({}),
  },
  mutasiStokSales: {
    create: jest.fn().mockResolvedValue({}),
  },
  mutasiBatch: {
    create: jest.fn().mockResolvedValue({}),
  },
  $queryRaw: jest.fn().mockResolvedValue([{ id_rencana: 3 }]),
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
  let rollback: jest.Mock;

  beforeEach(() => {
    tx = makeTransaction();
    rollback = jest.fn();
    transaction = jest.fn(
      async (callback: (client: MockTransaction) => Promise<unknown>) => {
        try {
          return await callback(tx);
        } catch (error) {
          rollback();
          throw error;
        }
      },
    );
    const prisma = {
      $transaction: transaction,
    };
    service = new ProdukOutService(prisma as unknown as PrismaService);
  });

  it('does not expose the unsupported update method', () => {
    expect(Reflect.get(service, 'update')).toBeUndefined();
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
    expect(tx.stokGudang.updateMany).toHaveBeenCalledWith({
      where: {
        id_batch: 12,
        id_gudang: 1,
        stok: { gte: 3 },
      },
      data: {
        stok: { decrement: 3 },
      },
    });

  });

  it('locks the Plan before reading its status or creating Produk Out', async () => {
    await service.create(makeDto(), 1, '127.0.0.1');

    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.rencanaKanvas.findUnique.mock.invocationCallOrder[0],
    );
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.produkOut.create.mock.invocationCallOrder[0],
    );
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.stokGudang.updateMany.mock.invocationCallOrder[0],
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
        data: { stok: { decrement: 2 } },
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

  it('keeps FEFO allocation order but mutates warehouse stock by batch ID', async () => {
    tx.stokGudang.findMany.mockResolvedValue([
      { id_batch: 12, stok: 3, batch: { id_produk: 1 } },
      { id_batch: 42, stok: 3, batch: { id_produk: 2 } },
    ]);

    await service.create(
      {
        ...makeDto(),
        detailProdukOut: [
          { id_produk: 2, qty: 1 },
          { id_produk: 1, qty: 1 },
        ],
      },
      1,
      '127.0.0.1',
    );

    expect(tx.produkOut.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          detailProdukOut: {
            create: [
              { id_produk: 2, id_batch: 42, qty: 1 },
              { id_produk: 1, id_batch: 12, qty: 1 },
            ],
          },
        }),
      }),
    );
    expect(
      tx.stokGudang.updateMany.mock.calls.map(
        ([args]) => args.where.id_batch,
      ),
    ).toEqual([12, 42]);
    expect(
      tx.mutasiBatch.create.mock.calls.map(
        ([args]) => args.data.id_batch,
      ),
    ).toEqual([12, 42]);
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

  it('adds Sales stock and an inbound mutation for each allocated detail', async () => {
    tx.produkOut.create.mockResolvedValue({
      id_produk_out: 100,
      id_rencana: 3,
      source_type: 'SALES_KANVAS',
      detailProdukOut: [
        { id_detail_out: 501, id_batch: 10, qty: 2 },
      ],
    });

    await service.create(
      { ...makeDto(), source_type: 'SALES_KANVAS' },
      1,
      '127.0.0.1',
    );

    expect(tx.stokSales.upsert).toHaveBeenCalledWith({
      where: {
        id_rencana_id_batch_kondisi: {
          id_rencana: 3,
          id_batch: 10,
          kondisi: 'NORMAL',
        },
      },
      create: {
        id_rencana: 3,
        id_batch: 10,
        kondisi: 'NORMAL',
        stok: 2,
      },
      update: {
        stok: { increment: 2 },
      },
    });
    expect(tx.mutasiStokSales.create).toHaveBeenCalledWith({
      data: {
        id_rencana: 3,
        id_batch: 10,
        kondisi: 'NORMAL',
        jenis: 'MASUK',
        qty: 2,
        id_detail_out: 501,
        idempotency_key: 'produk-out-detail:501',
        keterangan: 'Produk Out #100',
      },
    });
  });

  it('records each FEFO batch allocation using its created detail ID and quantity', async () => {
    tx.stokGudang.findMany.mockResolvedValue([
      { id_batch: 10, stok: 2, batch: { id_produk: 1 } },
      { id_batch: 11, stok: 5, batch: { id_produk: 1 } },
    ]);
    tx.produkOut.create.mockResolvedValue({
      id_produk_out: 100,
      id_rencana: 3,
      source_type: 'SALES_KANVAS',
      detailProdukOut: [
        { id_detail_out: 601, id_batch: 10, qty: 2 },
        { id_detail_out: 602, id_batch: 11, qty: 4 },
      ],
    });

    await service.create(
      { ...makeDto(), source_type: 'SALES_KANVAS', detailProdukOut: [{ id_produk: 1, qty: 6 }] },
      1,
      '127.0.0.1',
    );

    expect(tx.mutasiStokSales.create).toHaveBeenNthCalledWith(1, {
      data: expect.objectContaining({
        id_batch: 10,
        qty: 2,
        id_detail_out: 601,
        idempotency_key: 'produk-out-detail:601',
      }),
    });
    expect(tx.mutasiStokSales.create).toHaveBeenNthCalledWith(2, {
      data: expect.objectContaining({
        id_batch: 11,
        qty: 4,
        id_detail_out: 602,
        idempotency_key: 'produk-out-detail:602',
      }),
    });
  });

  it.each([
    ['TOKO', 'TOKO' as const],
    ['SALES_COUNTER', 'SALES_COUNTER' as const],
    ['unset', undefined],
  ])('does not change Sales stock when source type is %s', async (_label, source_type) => {
    tx.produkOut.create.mockResolvedValue({
      id_produk_out: 100,
      id_rencana: 3,
      source_type: source_type ?? null,
      detailProdukOut: [
        { id_detail_out: 701, id_batch: 10, qty: 2 },
      ],
    });

    await service.create(
      {
        ...makeDto(),
        ...(source_type !== undefined && { source_type }),
      },
      1,
      '127.0.0.1',
    );

    expect(tx.stokSales.upsert).not.toHaveBeenCalled();
    expect(tx.mutasiStokSales.create).not.toHaveBeenCalled();
  });

  it('accumulates multiple Sales Produk Out on the same Plan and Batch', async () => {
    tx.produkOut.create
      .mockResolvedValueOnce({
        id_produk_out: 100,
        id_rencana: 3,
        source_type: 'SALES_KANVAS',
        detailProdukOut: [
          { id_detail_out: 801, id_batch: 10, qty: 2 },
        ],
      })
      .mockResolvedValueOnce({
        id_produk_out: 101,
        id_rencana: 3,
        source_type: 'SALES_KANVAS',
        detailProdukOut: [
          { id_detail_out: 802, id_batch: 10, qty: 3 },
        ],
      });

    await service.create(
      { ...makeDto(), source_type: 'SALES_KANVAS' },
      1,
      '127.0.0.1',
    );
    await service.create(
      { ...makeDto(), source_type: 'SALES_KANVAS' },
      1,
      '127.0.0.1',
    );

    expect(tx.stokSales.upsert).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: {
          id_rencana_id_batch_kondisi: { id_rencana: 3, id_batch: 10, kondisi: 'NORMAL' },
        },
        update: { stok: { increment: 2 } },
      }),
    );
    expect(tx.stokSales.upsert).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: {
          id_rencana_id_batch_kondisi: { id_rencana: 3, id_batch: 10, kondisi: 'NORMAL' },
        },
        update: { stok: { increment: 3 } },
      }),
    );
  });

  it('fails the transaction callback when Sales mutation creation fails', async () => {
    tx.produkOut.create.mockResolvedValue({
      id_produk_out: 100,
      id_rencana: 3,
      source_type: 'SALES_KANVAS',
      detailProdukOut: [
        { id_detail_out: 901, id_batch: 10, qty: 2 },
      ],
    });
    const failure = new Error('Sales mutation insert failed');
    tx.mutasiStokSales.create.mockRejectedValue(failure);

    await expect(
      service.create(
        { ...makeDto(), source_type: 'SALES_KANVAS' },
        1,
        '127.0.0.1',
      ),
    ).rejects.toBe(failure);

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(tx.stokGudang.updateMany).toHaveBeenCalledTimes(1);
    expect(tx.mutasiBatch.create).toHaveBeenCalledTimes(1);
    expect(tx.stokSales.upsert).toHaveBeenCalledTimes(1);
    expect(rollback).toHaveBeenCalledTimes(1);
  });

  it('fails the transaction callback when Sales balance upsert fails', async () => {
    tx.produkOut.create.mockResolvedValue({
      id_produk_out: 100,
      id_rencana: 3,
      source_type: 'SALES_KANVAS',
      detailProdukOut: [
        { id_detail_out: 902, id_batch: 10, qty: 2 },
      ],
    });
    const failure = new Error('Sales balance update failed');
    tx.stokSales.upsert.mockRejectedValue(failure);

    await expect(
      service.create(
        { ...makeDto(), source_type: 'SALES_KANVAS' },
        1,
        '127.0.0.1',
      ),
    ).rejects.toBe(failure);

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(tx.mutasiStokSales.create).not.toHaveBeenCalled();
    expect(rollback).toHaveBeenCalledTimes(1);
  });
});
