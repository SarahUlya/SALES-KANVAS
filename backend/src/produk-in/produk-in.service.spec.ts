import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ProdukInService } from './produk-in.service';
import { CreateProdukInDto } from './dto/create-produk-in.dto';

type MockTransaction = {
  gudang: {
    findUnique: jest.Mock;
  };
  batchProduk: {
    findUnique: jest.Mock;
    updateMany: jest.Mock;
  };
  detailProdukOut: {
    findMany: jest.Mock;
  };
  detailProdukIn: {
    aggregate: jest.Mock;
    create: jest.Mock;
    updateMany: jest.Mock;
  };
  produkIn: {
    create: jest.Mock;
    findUnique: jest.Mock;
    update: jest.Mock;
  };
  stokGudang: {
    findUnique: jest.Mock;
    upsert: jest.Mock;
    updateMany: jest.Mock;
  };
  stokSales: {
    updateMany: jest.Mock;
  };
  mutasiBatch: {
    create: jest.Mock;
    findMany: jest.Mock;
  };
  mutasiStokSales: {
    create: jest.Mock;
  };
  $queryRaw: jest.Mock;
};

const makeTransaction = (): MockTransaction => ({
  gudang: {
    findUnique: jest.fn().mockResolvedValue({
      id_gudang: 1,
      nama_gudang: 'Gudang Retur',
    }),
  },
  batchProduk: {
    findUnique: jest.fn(),
    updateMany: jest.fn().mockResolvedValue({ count: 1 }),
  },
  detailProdukOut: {
    findMany: jest.fn().mockResolvedValue([]),
  },
  detailProdukIn: {
    aggregate: jest.fn().mockResolvedValue({ _sum: { qty: 0 } }),
    create: jest.fn().mockImplementation(({ data }) =>
      Promise.resolve({
        id_detail_in: 201,
        ...data,
      }),
    ),
    updateMany: jest.fn().mockResolvedValue({ count: 1 }),
  },
  produkIn: {
    create: jest
      .fn()
      .mockImplementation(
        ({
          data,
        }: {
          data: {
            detailProdukIn: {
              create: Array<{
                id_produk: number;
                id_batch: number;
                id_detail_out?: number;
                qty: number;
              }>;
            };
          };
        }) =>
          Promise.resolve({
            id_produk_in: 100,
            detailProdukIn: data.detailProdukIn.create.map((detail, index) => ({
              id_detail_in: 200 + index,
              id_produk_in: 100,
              id_detail_out: detail.id_detail_out ?? null,
              ...detail,
            })),
          }),
      ),
    findUnique: jest.fn().mockResolvedValue({
      id_produk_in: 7,
      id_gudang: 1,
      tanggal: new Date('2026-11-11'),
      source_type: 'PRODUKSI',
      status: 'POSTED',
      detailProdukIn: [
        {
          id_detail_in: 200,
          id_produk: 10,
          id_batch: 11,
          qty: 5,
          status: 'AKTIF',
          mutasiBatchSources: [
            {
              id_mutasi: 300,
              stok_masuk: 5,
              stok_keluar: 0,
              id_detail_in: 200,
              reversal_of_id: null,
              reversals: [],
            },
          ],
        },
      ],
    }),
    update: jest.fn().mockResolvedValue({ id_produk_in: 7 }),
  },
  stokGudang: {
    findUnique: jest.fn().mockResolvedValue({
      id_produk_in: 7,
      id_gudang: 1,
      source_type: 'PRODUKSI',
      status: 'POSTED',
      detailProdukIn: [
        {
          id_detail_in: 200,
          id_produk: 10,
          id_batch: 11,
          qty: 5,
          mutasiBatchSources: [
            {
              id_mutasi: 300,
              stok_masuk: 5,
              stok_keluar: 0,
              id_detail_in: 200,
              reversal_of_id: null,
              reversals: [],
            },
          ],
        },
      ],
    }),
    upsert: jest.fn().mockResolvedValue({}),
    updateMany: jest.fn().mockResolvedValue({ count: 1 }),
  },
  stokSales: {
    updateMany: jest.fn().mockResolvedValue({ count: 1 }),
  },
  mutasiBatch: {
    create: jest.fn().mockResolvedValue({}),
    findMany: jest.fn().mockResolvedValue([]),
  },
  mutasiStokSales: {
    create: jest.fn().mockResolvedValue({}),
  },
  $queryRaw: jest.fn().mockResolvedValue([]),
});

const makeDto = (
  detailProdukIn: CreateProdukInDto['detailProdukIn'],
  source_type: CreateProdukInDto['source_type'] = 'PRODUKSI',
): CreateProdukInDto => ({
  id_gudang: 1,
  tanggal: '2026-10-26',
  jenis_transaksi: 'STOCK_IN',
  source_type,
  detailProdukIn,
});

const makeKanvasSource = (overrides = {}) => ({
  id_detail_out: 77,
  id_produk: 1,
  id_batch: 10,
  qty: 5,
  produkOut: {
    id_rencana: 9,
    source_type: 'SALES_KANVAS',
    status: 'DRAFT',
  },
  ...overrides,
});

describe('ProdukInService', () => {
  let service: ProdukInService;
  let tx: MockTransaction;
  let transaction: jest.Mock;
  let findProdukIn: jest.Mock;
  let deleteProdukIn: jest.Mock;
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
    findProdukIn = jest.fn().mockResolvedValue({
      id_produk_in: 7,
      id_gudang: 1,
      detailProdukIn: [],
    });
    updateProdukIn = jest.fn().mockResolvedValue({ id_produk_in: 7 });
    deleteProdukIn = jest.fn().mockResolvedValue({ id_produk_in: 7 });

    const prisma = {
      $transaction: transaction,
      stokGudang: {
        findUnique: jest.fn().mockResolvedValue(null),
      },
      produkIn: {
        findUnique: findProdukIn,
        update: updateProdukIn,
        delete: deleteProdukIn,
      },
    };
    service = new ProdukInService(prisma as unknown as PrismaService);
  });


  it('increments batch stock even when incoming quantity exceeds current stock', async () => {
    await service.create(
      makeDto([
        { id_produk: 1, id_batch: 10, qty: 3 },
        { id_produk: 1, id_batch: 10, qty: 3 },
      ]),
    );

    expect(tx.batchProduk.updateMany).toHaveBeenCalledTimes(1);
    expect(tx.batchProduk.updateMany).toHaveBeenCalledWith({
      where: { id_batch: 10 },
      data: { stok: { increment: 6 } },
    });
    expect(tx.stokGudang.upsert).toHaveBeenCalledTimes(2);
    expect(tx.mutasiBatch.create).toHaveBeenCalledTimes(2);
  });

  it('increments a duplicate batch once by the combined quantity', async () => {
    await service.create(
      makeDto([
        { id_produk: 1, id_batch: 10, qty: 2 },
        { id_produk: 1, id_batch: 10, qty: 3 },
      ]),
    );

    expect(tx.batchProduk.updateMany).toHaveBeenCalledTimes(1);
    expect(tx.batchProduk.updateMany).toHaveBeenCalledWith({
      where: { id_batch: 10 },
      data: { stok: { increment: 5 } },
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
      where: { id_batch: 10 },
      data: { stok: { increment: 2 } },
    });
    expect(tx.batchProduk.updateMany).toHaveBeenNthCalledWith(2, {
      where: { id_batch: 11 },
      data: { stok: { increment: 4 } },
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

  it('fails the transaction when the batch disappears before stock update', async () => {
    tx.batchProduk.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      service.create(
        makeDto([{ id_produk: 1, id_batch: 10, qty: 2 }]),
      ),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(tx.produkIn.create).toHaveBeenCalledTimes(1);
    expect(tx.stokGudang.upsert).not.toHaveBeenCalled();
    expect(tx.mutasiBatch.create).not.toHaveBeenCalled();
  });

  it('creates a PRODUKSI entry with POSTED status and source-linked warehouse mutation', async () => {
    await service.create(
      makeDto([{ id_produk: 1, id_batch: 10, qty: 2 }], 'PRODUKSI'),
    );

    expect(tx.produkIn.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ source_type: 'PRODUKSI', status: 'POSTED' }),
      }),
    );
    expect(tx.batchProduk.updateMany).toHaveBeenCalledWith({
      where: { id_batch: 10 },
      data: { stok: { increment: 2 } },
    });
    expect(tx.stokGudang.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: { stok: { increment: 2 } },
      }),
    );
    expect(tx.mutasiBatch.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        id_detail_in: 200,
        stok_masuk: 2,
        stok_keluar: 0,
      }),
    });
    expect(tx.stokSales.updateMany).not.toHaveBeenCalled();
    expect(tx.mutasiStokSales.create).not.toHaveBeenCalled();
  });

  it('rejects SALES_KANVAS return to a warehouse other than Gudang Retur', async () => {
    tx.gudang.findUnique.mockResolvedValue({
      id_gudang: 1,
      nama_gudang: 'Gudang Jajan',
    });

    await expect(
      service.create(
        makeDto(
          [{ id_produk: 1, id_batch: 10, id_detail_out: 77, qty: 2 }],
          'SALES_KANVAS',
        ),
      ),
    ).rejects.toThrow(
      'Retur SALES_KANVAS hanya boleh masuk ke Gudang Retur',
    );

    expect(tx.produkIn.create).not.toHaveBeenCalled();
    expect(tx.stokGudang.upsert).not.toHaveBeenCalled();
    expect(tx.mutasiBatch.create).not.toHaveBeenCalled();
    expect(tx.stokSales.updateMany).not.toHaveBeenCalled();
  });

  it('creates a SALES_KANVAS return using server-derived source data', async () => {
    tx.$queryRaw.mockResolvedValue([{ id_detail_out: 77 }]);
    tx.detailProdukOut.findMany.mockResolvedValue([makeKanvasSource()]);

    await service.create(
      makeDto(
        [{ id_produk: 1, id_batch: 10, id_detail_out: 77, qty: 2 }],
        'SALES_KANVAS',
      ),
    );

    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(tx.detailProdukIn.aggregate).toHaveBeenCalledWith({
      where: {
        id_detail_out: 77,
        status: 'AKTIF',
        produkIn: { status: 'POSTED' },
      },
      _sum: { qty: true },
    });
    expect(tx.produkIn.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'POSTED',
          detailProdukIn: {
            create: [
              {
                id_produk: 1,
                id_batch: 10,
                id_detail_out: 77,
                qty: 2,
              },
            ],
          },
        }),
      }),
    );
    expect(tx.batchProduk.updateMany).not.toHaveBeenCalled();
    expect(tx.stokSales.updateMany).toHaveBeenCalledWith({
      where: {
        id_rencana: 9,
        id_batch: 10,
        kondisi: 'RETUR',
        stok: { gte: 2 },
      },
      data: { stok: { decrement: 2 } },
    });
    expect(tx.stokGudang.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: { id_batch: 10, id_gudang: 1, stok: 2 },
      }),
    );
    expect(tx.mutasiBatch.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        id_detail_in: 200,
        id_batch: 10,
        stok_masuk: 2,
      }),
    });
    expect(tx.mutasiStokSales.create).toHaveBeenCalledWith({
      data: {
        id_rencana: 9,
        id_batch: 10,
        kondisi: 'RETUR',
        jenis: 'KELUAR',
        qty: 2,
        id_detail_in: 200,
        idempotency_key: 'produk-in-return-detail:200',
        keterangan: 'Retur Produk In #100',
      },
    });
  });

  it('rejects a SALES_KANVAS return without an originating detail', async () => {
    await expect(
      service.create(
        makeDto([{ id_produk: 1, id_batch: 10, qty: 1 }], 'SALES_KANVAS'),
      ),
    ).rejects.toThrow('harus merujuk detail Produk Out asal');

    expect(tx.$queryRaw).not.toHaveBeenCalled();
    expect(tx.produkIn.create).not.toHaveBeenCalled();
  });

  it.each(['BATAL', 'STATUS_TIDAK_DIKENAL'])(
    'rejects a return source with Produk Out status %s',
    async (status) => {
      tx.$queryRaw.mockResolvedValue([{ id_detail_out: 77 }]);
      tx.detailProdukOut.findMany.mockResolvedValue([
        makeKanvasSource({
          produkOut: {
            id_rencana: 9,
            source_type: 'SALES_KANVAS',
            status,
          },
        }),
      ]);

      await expect(
        service.create(
          makeDto(
            [{ id_produk: 1, id_batch: 10, id_detail_out: 77, qty: 1 }],
            'SALES_KANVAS',
          ),
        ),
      ).rejects.toThrow('bukan sumber kanvas yang dapat diretur');

      expect(tx.produkIn.create).not.toHaveBeenCalled();
      expect(tx.stokSales.updateMany).not.toHaveBeenCalled();
    },
  );

  it('rejects a return source that is not active SALES_KANVAS Produk Out', async () => {
    tx.$queryRaw.mockResolvedValue([{ id_detail_out: 77 }]);
    tx.detailProdukOut.findMany.mockResolvedValue([
      makeKanvasSource({
        produkOut: {
          id_rencana: 9,
          source_type: 'TOKO',
          status: 'DRAFT',
        },
      }),
    ]);

    await expect(
      service.create(
        makeDto(
          [{ id_produk: 1, id_batch: 10, id_detail_out: 77, qty: 1 }],
          'SALES_KANVAS',
        ),
      ),
    ).rejects.toThrow('bukan sumber kanvas yang dapat diretur');

    expect(tx.produkIn.create).not.toHaveBeenCalled();
    expect(tx.stokSales.updateMany).not.toHaveBeenCalled();
  });

  it('rejects a return when the source detail product or batch does not match', async () => {
    tx.$queryRaw.mockResolvedValue([{ id_detail_out: 77 }]);
    tx.detailProdukOut.findMany.mockResolvedValue([
      makeKanvasSource({ id_batch: 11 }),
    ]);

    await expect(
      service.create(
        makeDto(
          [{ id_produk: 1, id_batch: 10, id_detail_out: 77, qty: 1 }],
          'SALES_KANVAS',
        ),
      ),
    ).rejects.toThrow('Produk dan batch harus sesuai');

    expect(tx.produkIn.create).not.toHaveBeenCalled();
  });

  it('rejects a return that exceeds the unreturned source quantity', async () => {
    tx.$queryRaw.mockResolvedValue([{ id_detail_out: 77 }]);
    tx.detailProdukOut.findMany.mockResolvedValue([makeKanvasSource()]);
    tx.detailProdukIn.aggregate.mockResolvedValue({ _sum: { qty: 4 } });

    await expect(
      service.create(
        makeDto(
          [{ id_produk: 1, id_batch: 10, id_detail_out: 77, qty: 2 }],
          'SALES_KANVAS',
        ),
      ),
    ).rejects.toThrow('Tersedia 1, diminta 2');

    expect(tx.produkIn.create).not.toHaveBeenCalled();
    expect(tx.stokSales.updateMany).not.toHaveBeenCalled();
  });

  it('rejects a return when Plan/batch Sales stock is insufficient', async () => {
    tx.$queryRaw.mockResolvedValue([{ id_detail_out: 77 }]);
    tx.detailProdukOut.findMany.mockResolvedValue([makeKanvasSource()]);
    tx.stokSales.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      service.create(
        makeDto(
          [{ id_produk: 1, id_batch: 10, id_detail_out: 77, qty: 2 }],
          'SALES_KANVAS',
        ),
      ),
    ).rejects.toThrow('Stok Sales Plan 9, batch 10 tidak cukup');

    expect(tx.stokGudang.upsert).not.toHaveBeenCalled();
    expect(tx.mutasiBatch.create).not.toHaveBeenCalled();
    expect(tx.mutasiStokSales.create).not.toHaveBeenCalled();
  });

  it('serializes concurrent returns for the same source detail', async () => {
    let returnedQty = 0;
    let nextDetailId = 300;
    let lockTail = Promise.resolve();

    transaction.mockImplementation(
      async (callback: (client: MockTransaction) => Promise<unknown>) => {
        const transactionTx = makeTransaction();
        let releaseLock: (() => void) | undefined;
        transactionTx.$queryRaw.mockImplementation(async () => {
          const previousLock = lockTail;
          lockTail = new Promise<void>((resolve) => {
            releaseLock = resolve;
          });
          await previousLock;
          return [{ id_detail_out: 77 }];
        });
        transactionTx.detailProdukOut.findMany.mockResolvedValue([
          makeKanvasSource(),
        ]);
        transactionTx.detailProdukIn.aggregate.mockImplementation(() =>
          Promise.resolve({ _sum: { qty: returnedQty } }),
        );
        transactionTx.produkIn.create.mockImplementation(
          ({
            data,
          }: {
            data: {
              detailProdukIn: {
                create: Array<{
                  id_produk: number;
                  id_batch: number;
                  id_detail_out?: number;
                  qty: number;
                }>;
              };
            };
          }) => {
            const detailProdukIn = data.detailProdukIn.create.map((detail) => ({
              id_detail_in: nextDetailId++,
              id_produk_in: 100,
              id_detail_out: detail.id_detail_out ?? null,
              ...detail,
            }));
            returnedQty += detailProdukIn.reduce(
              (total: number, detail: { qty: number }) => total + detail.qty,
              0,
            );
            return Promise.resolve({ id_produk_in: 100, detailProdukIn });
          },
        );

        try {
          return await callback(transactionTx);
        } finally {
          releaseLock?.();
        }
      },
    );

    const request = makeDto(
      [{ id_produk: 1, id_batch: 10, id_detail_out: 77, qty: 3 }],
      'SALES_KANVAS',
    );
    const results = await Promise.allSettled([
      service.create(request),
      service.create(request),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
    const rejection = results.find((result) => result.status === 'rejected');
    expect(rejection).toMatchObject({
      reason: expect.objectContaining({
        message: expect.stringContaining('melebihi sisa qty'),
      }),
    });
    expect(returnedQty).toBe(3);
  });

  it('propagates Sales mutation failure so the transaction can roll back all stock changes', async () => {
    tx.$queryRaw.mockResolvedValue([{ id_detail_out: 77 }]);
    tx.detailProdukOut.findMany.mockResolvedValue([makeKanvasSource()]);
    const failure = new Error('MutasiStokSales create failed');
    tx.mutasiStokSales.create.mockRejectedValue(failure);

    await expect(
      service.create(
        makeDto(
          [{ id_produk: 1, id_batch: 10, id_detail_out: 77, qty: 2 }],
          'SALES_KANVAS',
        ),
      ),
    ).rejects.toBe(failure);

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(tx.stokSales.updateMany).toHaveBeenCalledTimes(1);
    expect(tx.stokGudang.upsert).toHaveBeenCalledTimes(1);
    expect(tx.mutasiBatch.create).toHaveBeenCalledTimes(1);
  });

  it('cancels Produk In by updating status without deleting history', async () => {
    tx.produkIn.findUnique.mockResolvedValue({
      id_produk_in: 7,
      status: 'POSTED',
      id_gudang: 1,
      source_type: 'PRODUKSI',
      detailProdukIn: [],
    });

    await service.remove(7);

    expect(tx.produkIn.update).toHaveBeenCalledWith({
      where: { id_produk_in: 7 },
      data: { status: 'BATAL' },
    });

    expect(deleteProdukIn).not.toHaveBeenCalled();
  });

  it('rejects cancelling a Produk In that is already BATAL', async () => {
    tx.produkIn.findUnique.mockResolvedValue({
      id_produk_in: 7,
      status: 'BATAL',
      id_gudang: 1,
      source_type: 'PRODUKSI',
      detailProdukIn: [],
    });

    await expect(service.remove(7)).rejects.toThrow(
      'Produk In sudah dibatalkan',
    );

    expect(tx.produkIn.update).not.toHaveBeenCalled();
  });

  it('reverses warehouse stock and records a compensating mutation when cancelling PRODUKSI', async () => {
    await service.remove(7);

    expect(tx.batchProduk.updateMany).not.toHaveBeenCalled();

    expect(tx.stokGudang.updateMany).toHaveBeenCalledWith({
      where: {
        id_batch: 11,
        id_gudang: 1,
        stok: { gte: 5 },
      },
      data: { stok: { decrement: 5 } },
    });

    expect(tx.mutasiBatch.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        id_produk: 10,
        id_gudang: 1,
        id_batch: 11,
        id_detail_in: 200,
        stok_masuk: 0,
        stok_keluar: 5,
      }),
    });
  });

  it('rejects cancellation when warehouse stock is insufficient', async () => {
    tx.stokGudang.updateMany.mockResolvedValue({ count: 0 });

    await expect(service.remove(7)).rejects.toThrow(
      'Stok gudang untuk batch 11 tidak mencukupi',
    );

    expect(tx.batchProduk.updateMany).not.toHaveBeenCalled();
    expect(tx.mutasiBatch.create).not.toHaveBeenCalled();
    expect(tx.produkIn.update).not.toHaveBeenCalled();
  });

  it('reverses warehouse stock when cancelling Produk In from TOKO', async () => {
    tx.produkIn.findUnique.mockResolvedValue({
      id_produk_in: 7,
      status: 'POSTED',
      id_gudang: 1,
      source_type: 'TOKO',
      detailProdukIn: [
        {
          id_detail_in: 200,
          id_produk: 10,
          id_batch: 11,
          qty: 5,
          status: 'AKTIF',
          mutasiBatchSources: [
            {
              id_mutasi: 300,
              id_detail_in: 200,
              stok_masuk: 5,
              stok_keluar: 0,
              reversal_of_id: null,
              reversals: [],
            },
          ],
        },
      ],
    });

    await service.remove(7);

    expect(tx.batchProduk.updateMany).not.toHaveBeenCalled();

    expect(tx.stokGudang.updateMany).toHaveBeenCalledWith({
      where: {
        id_batch: 11,
        id_gudang: 1,
        stok: { gte: 5 },
      },
      data: { stok: { decrement: 5 } },
    });

    expect(tx.mutasiBatch.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        id_produk: 10,
        id_gudang: 1,
        id_batch: 11,
        id_detail_in: 200,
        stok_masuk: 0,
        stok_keluar: 5,
      }),
    });
  });

  it('reverses warehouse and sales stock when cancelling SALES_KANVAS return', async () => {
    tx.produkIn.findUnique.mockResolvedValue({
      id_produk_in: 7,
      status: 'POSTED',
      id_gudang: 2,
      source_type: 'SALES_KANVAS',
      detailProdukIn: [
        {
          id_detail_in: 200,
          id_produk: 10,
          id_batch: 11,
          qty: 5,
          status: 'AKTIF',
          mutasiBatchSources: [
            {
              id_mutasi: 300,
              id_detail_in: 200,
              stok_masuk: 5,
              stok_keluar: 0,
              reversal_of_id: null,
              reversals: [],
            },
          ],
          mutasiStokSalesSources: [
            {
              id_mutasi_stok_sales: 400,
              id_detail_in: 200,
              id_rencana: 9,
              id_batch: 11,
              kondisi: "RETUR",
              jenis: 'KELUAR',
              qty: 5,
              reversal_of_id: null,
              reversals: [],
            },
          ],
        },
      ],
    });

    await service.remove(7);

    // BatchProduk tidak boleh diubah.
    expect(tx.batchProduk.updateMany).not.toHaveBeenCalled();

    // Stok Gudang Retur dikurangi.
    expect(tx.stokGudang.updateMany).toHaveBeenCalledWith({
      where: {
        id_batch: 11,
        id_gudang: 2,
        stok: { gte: 5 },
      },
      data: { stok: { decrement: 5 } },
    });

    // Stok Sales dikembalikan ke rencana asal.
    expect(tx.stokSales.updateMany).toHaveBeenCalledWith({
      where: {
        id_rencana: 9,
        id_batch: 11,
        kondisi: "RETUR",
      },
      data: {
        stok: { increment: 5 },
      },
    });

    // Reversal MutasiBatch.
    expect(tx.mutasiBatch.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        id_detail_in: 200,
        reversal_of_id: 300,
        stok_masuk: 0,
        stok_keluar: 5,
      }),
    });

    // Reversal MutasiStokSales.
    expect(tx.mutasiStokSales.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        id_rencana: 9,
        id_batch: 11,
        kondisi: "RETUR",
        jenis: 'MASUK',
        qty: 5,
        id_detail_in: 200,
        reversal_of_id: 400,
        idempotency_key: 'produk-in-return-reversal:400',
      }),
    });

    expect(tx.produkIn.update).toHaveBeenCalledWith({
      where: { id_produk_in: 7 },
      data: { status: 'BATAL' },
    });
  });


  it('updates header fields without touching details or stock', async () => {
    tx.produkIn.findUnique.mockResolvedValue({
      id_produk_in: 7,
      id_gudang: 1,
      tanggal: new Date('2026-11-11'),
      source_type: 'PRODUKSI',
      status: 'POSTED',
      detailProdukIn: [],
    });

    await service.update(7, {
      keterangan: 'Keterangan diperbarui',
    });

    expect(tx.produkIn.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id_produk_in: 7 },
        data: { keterangan: 'Keterangan diperbarui' },
      }),
    );

    expect(tx.mutasiBatch.create).not.toHaveBeenCalled();
    expect(tx.stokGudang.updateMany).not.toHaveBeenCalled();
    expect(tx.detailProdukIn.create).not.toHaveBeenCalled();
  });

  it('reconciles stock and preserves old details when updating details', async () => {
    tx.produkIn.findUnique.mockResolvedValue({
      id_produk_in: 7,
      id_gudang: 1,
      tanggal: new Date('2026-11-11'),
      source_type: 'PRODUKSI',
      status: 'POSTED',
      detailProdukIn: [
        {
          id_detail_in: 200,
          id_produk: 1,
          id_batch: 10,
          qty: 5,
          status: 'AKTIF',
          mutasiBatchSources: [
            {
              id_mutasi: 300,
              id_detail_in: 200,
              stok_masuk: 5,
              stok_keluar: 0,
              reversal_of_id: null,
              reversals: [],
            },
          ],
          mutasiStokSalesSources: [],
        },
      ],
    });

    await service.update(7, {
      detailProdukIn: [
        { id_produk: 1, id_batch: 11, qty: 3 },
      ],
    });

    expect(tx.stokGudang.updateMany).toHaveBeenCalledWith({
      where: {
        id_batch: 10,
        id_gudang: 1,
        stok: { gte: 5 },
      },
      data: { stok: { decrement: 5 } },
    });

    expect(tx.mutasiBatch.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        id_detail_in: 200,
        reversal_of_id: 300,
        stok_masuk: 0,
        stok_keluar: 5,
      }),
    });

    expect(tx.detailProdukIn.updateMany).toHaveBeenCalledWith({
      where: {
        id_produk_in: 7,
        status: 'AKTIF',
      },
      data: { status: 'DIBATALKAN' },
    });

    expect(tx.detailProdukIn.create).toHaveBeenCalledWith({
      data: {
        id_produk_in: 7,
        id_produk: 1,
        id_batch: 11,
        id_detail_out: null,
        qty: 3,
        status: 'AKTIF',
      },
    });

    expect(tx.batchProduk.updateMany).toHaveBeenCalledWith({
      where: { id_batch: 11 },
      data: { stok: { increment: 3 } },
    });

    expect(tx.stokGudang.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id_batch_id_gudang: {
            id_batch: 11,
            id_gudang: 1,
          },
        },
        update: { stok: { increment: 3 } },
      }),
    );
  });

  it('reconciles stock when changing warehouse', async () => {
    tx.produkIn.findUnique.mockResolvedValue({
      id_produk_in: 7,
      id_gudang: 1,
      tanggal: new Date('2026-11-11'),
      source_type: 'PRODUKSI',
      status: 'POSTED',
      detailProdukIn: [
        {
          id_detail_in: 200,
          id_produk: 1,
          id_batch: 10,
          qty: 5,
          status: 'AKTIF',
          mutasiBatchSources: [
            {
              id_mutasi: 300,
              id_detail_in: 200,
              stok_masuk: 5,
              stok_keluar: 0,
              reversal_of_id: null,
              reversals: [],
            },
          ],
          mutasiStokSalesSources: [],
        },
      ],
    });

    await service.update(7, { id_gudang: 2 });

    expect(tx.stokGudang.updateMany).toHaveBeenCalledWith({
      where: {
        id_batch: 10,
        id_gudang: 1,
        stok: { gte: 5 },
      },
      data: { stok: { decrement: 5 } },
    });

    expect(tx.stokGudang.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id_batch_id_gudang: {
            id_batch: 10,
            id_gudang: 2,
          },
        },
        update: { stok: { increment: 5 } },
      }),
    );

    expect(tx.produkIn.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id_produk_in: 7 },
        data: expect.objectContaining({ id_gudang: 2 }),
      }),
    );
  });
});
