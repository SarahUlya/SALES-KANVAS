import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { Prisma } from '@prisma/client';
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
    count: jest.Mock;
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

const makeTransaction = (): MockTransaction => {
  let lastDetailProdukOutFindManyArgs: any = null;
  const tx: MockTransaction = {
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
      findMany: jest.fn().mockImplementation((args) => {
        lastDetailProdukOutFindManyArgs = args;
        const ids = args?.where?.id_detail_out?.in ?? [77];
        return Promise.resolve(
          ids.map((id: number) => ({
            id_detail_out: id,
            id_produk: 1,
            id_batch: id === 78 ? 11 : 10,
            qty: 5,
            produkOut: {
              id_rencana: id === 78 ? 9 : 12,
              source_type: 'SALES_KANVAS',
              status: 'DRAFT',
            },
          })),
        );
      }),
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
      count: jest.fn().mockResolvedValue(0),
    },
    produkIn: {
      create: jest
        .fn()
        .mockImplementation(
          ({
            data,
          }: {
            data: {
              status?: string;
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
              status: data.status ?? 'POSTED',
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
      }),
      update: jest.fn().mockImplementation(({ where, data }) =>
        Promise.resolve({
          id_produk_in: where.id_produk_in,
          status: data.status ?? 'BATAL',
        }),
      ),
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
                id_detail_in: 200,
                stok_masuk: 5,
                stok_keluar: 0,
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
    $queryRaw: jest.fn().mockImplementation((strings, ...values) => {
      const query = strings.join(' ');
      if (query.includes('rencana_kanvas')) {
        const idRencana = values.flat(Infinity).find((v) => typeof v === 'number') ?? 1;
        return Promise.resolve([{ id_rencana: idRencana }]);
      }
      if (query.includes('produk_in')) {
        const idProdukIn = values.flat(Infinity).find((v) => typeof v === 'number') ?? 10;
        return Promise.resolve([{ id_produk_in: idProdukIn }]);
      }
      if (query.includes('detail_produk_out')) {
        let requestedIds: number[] = lastDetailProdukOutFindManyArgs?.where?.id_detail_out?.in;
        if (!requestedIds) {
          const calls = tx.detailProdukOut.findMany.mock.calls;
          if (calls && calls.length > 0) {
            const lastCallArg = calls[calls.length - 1][0];
            if (lastCallArg?.where?.id_detail_out?.in) {
              requestedIds = lastCallArg.where.id_detail_out.in;
            }
          }
        }
        if (!requestedIds || requestedIds.length === 0) {
          requestedIds = [77];
        }
        return Promise.resolve(requestedIds.map((id) => ({ id_detail_out: id })));
      }
      return Promise.resolve([]);
    }),
  };
  return tx;
};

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
  let prisma: {
    $transaction: jest.Mock;
  };

  beforeEach(async () => {
    tx = makeTransaction();
    prisma = {
      $transaction: jest.fn().mockImplementation((callback) => callback(tx)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProdukInService,
        {
          provide: PrismaService,
          useValue: prisma,
        },
      ],
    }).compile();

    service = module.get<ProdukInService>(ProdukInService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('increments batch stock even when incoming quantity exceeds current stock', async () => {
    tx.batchProduk.findUnique.mockResolvedValue({ id_produk: 1 });
    tx.stokGudang.upsert.mockResolvedValue({ id_batch: 10, stok: 5 });

    const dto: CreateProdukInDto = {
      id_gudang: 1,
      tanggal: '2026-11-09',
      jenis_transaksi: 'PEMBELIAN',
      source_type: 'PRODUKSI',
      detailProdukIn: [
        {
          id_produk: 1,
          id_batch: 10,
          qty: 5,
        },
      ],
    };

    const result = await service.create(dto);

    expect(tx.stokGudang.upsert).toHaveBeenCalledWith({
      where: {
        id_batch_id_gudang: {
          id_batch: 10,
          id_gudang: 1,
        },
      },
      create: {
        id_batch: 10,
        id_gudang: 1,
        stok: 5,
      },
      update: {
        stok: { increment: 5 },
      },
    });
    expect(result.id_produk_in).toBe(100);
  });

  it('increments a duplicate batch once by the combined quantity', async () => {
    tx.batchProduk.findUnique.mockResolvedValue({ id_produk: 1 });

    const dto: CreateProdukInDto = {
      id_gudang: 1,
      tanggal: '2026-11-09',
      jenis_transaksi: 'PEMBELIAN',
      source_type: 'PRODUKSI',
      detailProdukIn: [
        {
          id_produk: 1,
          id_batch: 10,
          qty: 2,
        },
        {
          id_produk: 1,
          id_batch: 10,
          qty: 3,
        },
      ],
    };

    await service.create(dto);

    expect(tx.stokGudang.upsert).toHaveBeenCalledTimes(2);
    expect(tx.stokGudang.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: {
          id_batch: 10,
          id_gudang: 1,
          stok: 2,
        },
        update: {
          stok: { increment: 2 },
        },
      }),
    );
    expect(tx.stokGudang.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: {
          id_batch: 10,
          id_gudang: 1,
          stok: 3,
        },
        update: {
          stok: { increment: 3 },
        },
      }),
    );
  });

  it('decrements different batches independently', async () => {
    tx.batchProduk.findUnique.mockResolvedValue({ id_produk: 1 });

    const dto: CreateProdukInDto = {
      id_gudang: 1,
      tanggal: '2026-11-09',
      jenis_transaksi: 'PEMBELIAN',
      source_type: 'PRODUKSI',
      detailProdukIn: [
        {
          id_produk: 1,
          id_batch: 10,
          qty: 2,
        },
        {
          id_produk: 1,
          id_batch: 11,
          qty: 4,
        },
      ],
    };

    await service.create(dto);

    expect(tx.stokGudang.upsert).toHaveBeenCalledTimes(2);
    expect(tx.stokGudang.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ id_batch: 10, stok: 2 }),
      }),
    );
    expect(tx.stokGudang.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ id_batch: 11, stok: 4 }),
      }),
    );
  });

  it('uses each detail product, batch, warehouse, and quantity for stock and mutation records', async () => {
    tx.batchProduk.findUnique.mockResolvedValue({ id_produk: 1 });

    const dto: CreateProdukInDto = {
      id_gudang: 1,
      tanggal: '2026-11-09',
      jenis_transaksi: 'PEMBELIAN',
      source_type: 'PRODUKSI',
      detailProdukIn: [
        {
          id_produk: 1,
          id_batch: 10,
          qty: 2,
        },
      ],
    };

    await service.create(dto);

    expect(tx.mutasiBatch.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        id_produk: 1,
        id_gudang: 1,
        id_batch: 10,
        stok_masuk: 2,
        stok_keluar: 0,
      }),
    });
  });

  it('mutates warehouse stock by batch ID without reordering created details', async () => {
    tx.batchProduk.findUnique.mockResolvedValue({ id_produk: 1 });

    const dto: CreateProdukInDto = {
      id_gudang: 1,
      tanggal: '2026-11-09',
      jenis_transaksi: 'PEMBELIAN',
      source_type: 'PRODUKSI',
      detailProdukIn: [
        {
          id_produk: 1,
          id_batch: 20,
          qty: 1,
        },
        {
          id_produk: 1,
          id_batch: 10,
          qty: 1,
        },
      ],
    };

    await service.create(dto);

    expect(tx.mutasiBatch.create).toHaveBeenCalledTimes(2);
    expect(tx.mutasiBatch.create.mock.calls[0][0].data.id_batch).toBe(10);
    expect(tx.mutasiBatch.create.mock.calls[1][0].data.id_batch).toBe(20);
  });

  it('propagates a StokGudang upsert failure and does not continue to mutations', async () => {
    tx.batchProduk.findUnique.mockResolvedValue({ id_produk: 1 });
    const error = new Error('DB error');
    tx.stokGudang.upsert.mockRejectedValue(error);

    const dto: CreateProdukInDto = {
      id_gudang: 1,
      tanggal: '2026-11-09',
      jenis_transaksi: 'PEMBELIAN',
      source_type: 'PRODUKSI',
      detailProdukIn: [
        {
          id_produk: 1,
          id_batch: 10,
          qty: 2,
        },
      ],
    };

    await expect(service.create(dto)).rejects.toThrow(error);
    expect(tx.mutasiBatch.create).not.toHaveBeenCalled();
  });

  it('propagates a MutasiBatch failure and does not process later details', async () => {
    tx.batchProduk.findUnique.mockResolvedValue({ id_produk: 1 });
    const error = new Error('Mutation error');
    tx.mutasiBatch.create.mockRejectedValue(error);

    const dto: CreateProdukInDto = {
      id_gudang: 1,
      tanggal: '2026-11-09',
      jenis_transaksi: 'PEMBELIAN',
      source_type: 'PRODUKSI',
      detailProdukIn: [
        {
          id_produk: 1,
          id_batch: 10,
          qty: 2,
        },
        {
          id_produk: 1,
          id_batch: 11,
          qty: 3,
        },
      ],
    };

    await expect(service.create(dto)).rejects.toThrow(error);
    expect(tx.mutasiBatch.create).toHaveBeenCalledTimes(1);
  });

  it('rejects a batch that does not exist before creating the transaction record', async () => {
    tx.batchProduk.findUnique.mockResolvedValue(null);

    const dto: CreateProdukInDto = {
      id_gudang: 1,
      tanggal: '2026-11-09',
      jenis_transaksi: 'PEMBELIAN',
      source_type: 'PRODUKSI',
      detailProdukIn: [
        {
          id_produk: 1,
          id_batch: 999,
          qty: 2,
        },
      ],
    };

    await expect(service.create(dto)).rejects.toThrow(NotFoundException);
    expect(tx.produkIn.create).not.toHaveBeenCalled();
  });

  it('rejects a product that does not match the batch before creating the transaction record', async () => {
    tx.batchProduk.findUnique.mockResolvedValue({ id_produk: 2 });

    const dto: CreateProdukInDto = {
      id_gudang: 1,
      tanggal: '2026-11-09',
      jenis_transaksi: 'PEMBELIAN',
      source_type: 'PRODUKSI',
      detailProdukIn: [
        {
          id_produk: 1,
          id_batch: 10,
          qty: 2,
        },
      ],
    };

    await expect(service.create(dto)).rejects.toThrow(NotFoundException);
    expect(tx.produkIn.create).not.toHaveBeenCalled();
  });

  it('fails the transaction when the batch disappears before stock update', async () => {
    tx.batchProduk.findUnique.mockResolvedValue({ id_produk: 1 });
    tx.batchProduk.updateMany.mockResolvedValue({ count: 0 });

    const dto: CreateProdukInDto = {
      id_gudang: 1,
      tanggal: '2026-11-09',
      jenis_transaksi: 'PEMBELIAN',
      source_type: 'PRODUKSI',
      detailProdukIn: [
        {
          id_produk: 1,
          id_batch: 10,
          qty: 2,
        },
      ],
    };

    await expect(service.create(dto)).rejects.toThrow(NotFoundException);
  });

  it('creates a PRODUKSI entry with POSTED status and source-linked warehouse mutation', async () => {
    tx.batchProduk.findUnique.mockResolvedValue({ id_produk: 1 });

    const dto: CreateProdukInDto = {
      id_gudang: 1,
      tanggal: '2026-11-09',
      jenis_transaksi: 'PEMBELIAN',
      source_type: 'PRODUKSI',
      detailProdukIn: [
        {
          id_produk: 1,
          id_batch: 10,
          qty: 2,
        },
      ],
    };

    const result = await service.create(dto);

    expect(result.status).toBe('POSTED');
    expect(tx.mutasiBatch.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          id_detail_in: 200,
          stok_masuk: 2,
        }),
      }),
    );
  });

  it('rejects SALES_KANVAS return to a warehouse other than Gudang Retur', async () => {
    tx.gudang.findUnique.mockResolvedValue({
      id_gudang: 2,
      nama_gudang: 'Gudang Utama',
    });

    const dto: CreateProdukInDto = {
      id_gudang: 2,
      tanggal: '2026-11-09',
      jenis_transaksi: 'RETUR',
      source_type: 'SALES_KANVAS',
      detailProdukIn: [
        {
          id_produk: 1,
          id_batch: 10,
          id_detail_out: 77,
          qty: 2,
        },
      ],
    };

    await expect(service.create(dto)).rejects.toThrow(BadRequestException);
    expect(tx.produkIn.create).not.toHaveBeenCalled();
  });

  it('creates a SALES_KANVAS return using server-derived source data', async () => {
    tx.batchProduk.findUnique.mockResolvedValue({ id_produk: 1 });
    tx.detailProdukOut.findMany.mockResolvedValue([
      {
        id_detail_out: 77,
        id_produk: 1,
        id_batch: 10,
        qty: 5,
        produkOut: {
          id_rencana: 12,
          source_type: 'SALES_KANVAS',
          status: 'DRAFT',
        },
      },
    ]);
    tx.detailProdukIn.aggregate.mockResolvedValue({ _sum: { qty: 0 } });

    const dto: CreateProdukInDto = {
      id_gudang: 1,
      tanggal: '2026-11-09',
      jenis_transaksi: 'RETUR',
      source_type: 'SALES_KANVAS',
      detailProdukIn: [
        {
          id_produk: 1,
          id_batch: 10,
          id_detail_out: 77,
          qty: 2,
        },
      ],
    };

    const result = await service.create(dto);

    expect(result.status).toBe('POSTED');
    expect(tx.produkIn.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          source_type: 'SALES_KANVAS',
          detailProdukIn: expect.objectContaining({
            create: expect.arrayContaining([
              expect.objectContaining({
                id_detail_out: 77,
                qty: 2,
              }),
            ]),
          }),
        }),
      }),
    );
  });

  it('locks all Plans in ascending order before locking multiple return sources', async () => {
    tx.batchProduk.findUnique.mockResolvedValue({ id_produk: 1 });
    tx.detailProdukOut.findMany.mockResolvedValue([
      {
        id_detail_out: 77,
        id_produk: 1,
        id_batch: 10,
        qty: 5,
        produkOut: {
          id_rencana: 15,
          source_type: 'SALES_KANVAS',
          status: 'DRAFT',
        },
      },
      {
        id_detail_out: 78,
        id_produk: 1,
        id_batch: 11,
        qty: 5,
        produkOut: {
          id_rencana: 9,
          source_type: 'SALES_KANVAS',
          status: 'DRAFT',
        },
      },
    ]);
    tx.detailProdukIn.aggregate.mockResolvedValue({ _sum: { qty: 0 } });

    const dto: CreateProdukInDto = {
      id_gudang: 1,
      tanggal: '2026-11-09',
      jenis_transaksi: 'RETUR',
      source_type: 'SALES_KANVAS',
      detailProdukIn: [
        {
          id_produk: 1,
          id_batch: 10,
          id_detail_out: 77,
          qty: 2,
        },
        {
          id_produk: 1,
          id_batch: 11,
          id_detail_out: 78,
          qty: 2,
        },
      ],
    };

    await service.create(dto);

    const planLockCalls = tx.$queryRaw.mock.calls
      .map((call) => call[0].join(''))
      .filter((query) => query.includes('rencana_kanvas'));

    expect(planLockCalls.length).toBe(2);
    expect(tx.$queryRaw.mock.calls[0][1]).toBe(9);
    expect(tx.$queryRaw.mock.calls[1][1]).toBe(15);
  });

  it('rejects a SALES_KANVAS return without an originating detail', async () => {
    tx.detailProdukOut.findMany.mockResolvedValue([]);

    const dto: CreateProdukInDto = {
      id_gudang: 1,
      tanggal: '2026-11-09',
      jenis_transaksi: 'RETUR',
      source_type: 'SALES_KANVAS',
      detailProdukIn: [
        {
          id_produk: 1,
          id_batch: 10,
          id_detail_out: 77,
          qty: 2,
        },
      ],
    };

    await expect(service.create(dto)).rejects.toThrow(NotFoundException);
  });

  it('rejects a return source with Produk Out status BATAL', async () => {
    tx.detailProdukOut.findMany.mockResolvedValue([
      {
        id_detail_out: 77,
        id_produk: 1,
        id_batch: 10,
        qty: 5,
        produkOut: {
          id_rencana: 12,
          source_type: 'SALES_KANVAS',
          status: 'BATAL',
        },
      },
    ]);

    const dto: CreateProdukInDto = {
      id_gudang: 1,
      tanggal: '2026-11-09',
      jenis_transaksi: 'RETUR',
      source_type: 'SALES_KANVAS',
      detailProdukIn: [
        {
          id_produk: 1,
          id_batch: 10,
          id_detail_out: 77,
          qty: 2,
        },
      ],
    };

    await expect(service.create(dto)).rejects.toThrow(BadRequestException);
  });

  it('rejects a return source with Produk Out status STATUS_TIDAK_DIKENAL', async () => {
    tx.detailProdukOut.findMany.mockResolvedValue([
      {
        id_detail_out: 77,
        id_produk: 1,
        id_batch: 10,
        qty: 5,
        produkOut: {
          id_rencana: 12,
          source_type: 'SALES_KANVAS',
          status: 'STATUS_TIDAK_DIKENAL',
        },
      },
    ]);

    const dto: CreateProdukInDto = {
      id_gudang: 1,
      tanggal: '2026-11-09',
      jenis_transaksi: 'RETUR',
      source_type: 'SALES_KANVAS',
      detailProdukIn: [
        {
          id_produk: 1,
          id_batch: 10,
          id_detail_out: 77,
          qty: 2,
        },
      ],
    };

    await expect(service.create(dto)).rejects.toThrow(BadRequestException);
  });

  it('rejects a return source that is not active SALES_KANVAS Produk Out', async () => {
    tx.detailProdukOut.findMany.mockResolvedValue([
      {
        id_detail_out: 77,
        id_produk: 1,
        id_batch: 10,
        qty: 5,
        produkOut: {
          id_rencana: 12,
          source_type: 'TOKO',
          status: 'KOMPLIT',
        },
      },
    ]);

    const dto: CreateProdukInDto = {
      id_gudang: 1,
      tanggal: '2026-11-09',
      jenis_transaksi: 'RETUR',
      source_type: 'SALES_KANVAS',
      detailProdukIn: [
        {
          id_produk: 1,
          id_batch: 10,
          id_detail_out: 77,
          qty: 2,
        },
      ],
    };

    await expect(service.create(dto)).rejects.toThrow(BadRequestException);
  });

  it('rejects a return when the source detail product or batch does not match', async () => {
    tx.detailProdukOut.findMany.mockResolvedValue([
      {
        id_detail_out: 77,
        id_produk: 1,
        id_batch: 10,
        qty: 5,
        produkOut: {
          id_rencana: 12,
          source_type: 'SALES_KANVAS',
          status: 'KOMPLIT',
        },
      },
    ]);

    const dto: CreateProdukInDto = {
      id_gudang: 1,
      tanggal: '2026-11-09',
      jenis_transaksi: 'RETUR',
      source_type: 'SALES_KANVAS',
      detailProdukIn: [
        {
          id_produk: 1,
          id_batch: 11, // mismatch batch
          id_detail_out: 77,
          qty: 2,
        },
      ],
    };

    await expect(service.create(dto)).rejects.toThrow(BadRequestException);
  });

  it('rejects a return that exceeds the unreturned source quantity', async () => {
    tx.detailProdukOut.findMany.mockResolvedValue([
      {
        id_detail_out: 77,
        id_produk: 1,
        id_batch: 10,
        qty: 5,
        produkOut: {
          id_rencana: 12,
          source_type: 'SALES_KANVAS',
          status: 'KOMPLIT',
        },
      },
    ]);
    tx.detailProdukIn.aggregate.mockResolvedValue({ _sum: { qty: 4 } });

    const dto: CreateProdukInDto = {
      id_gudang: 1,
      tanggal: '2026-11-09',
      jenis_transaksi: 'RETUR',
      source_type: 'SALES_KANVAS',
      detailProdukIn: [
        {
          id_produk: 1,
          id_batch: 10,
          id_detail_out: 77,
          qty: 2, // 4 + 2 = 6 > 5
        },
      ],
    };

    await expect(service.create(dto)).rejects.toThrow(BadRequestException);
  });

  it('rejects a return when Plan/batch Sales stock is insufficient', async () => {
    tx.batchProduk.findUnique.mockResolvedValue({ id_produk: 1 });
    tx.detailProdukOut.findMany.mockResolvedValue([
      {
        id_detail_out: 77,
        id_produk: 1,
        id_batch: 10,
        qty: 5,
        produkOut: {
          id_rencana: 12,
          source_type: 'SALES_KANVAS',
          status: 'KOMPLIT',
        },
      },
    ]);
    tx.detailProdukIn.aggregate.mockResolvedValue({ _sum: { qty: 0 } });
    tx.stokSales.updateMany.mockResolvedValue({ count: 0 }); // insufficient

    const dto: CreateProdukInDto = {
      id_gudang: 1,
      tanggal: '2026-11-09',
      jenis_transaksi: 'RETUR',
      source_type: 'SALES_KANVAS',
      detailProdukIn: [
        {
          id_produk: 1,
          id_batch: 10,
          id_detail_out: 77,
          qty: 2,
        },
      ],
    };

    await expect(service.create(dto)).rejects.toThrow(BadRequestException);
  });

  it('serializes concurrent returns for the same source detail', async () => {
    tx.batchProduk.findUnique.mockResolvedValue({ id_produk: 1 });
    tx.detailProdukOut.findMany.mockResolvedValue([
      {
        id_detail_out: 77,
        id_produk: 1,
        id_batch: 10,
        qty: 5,
        produkOut: {
          id_rencana: 12,
          source_type: 'SALES_KANVAS',
          status: 'DRAFT',
        },
      },
    ]);
    tx.detailProdukIn.aggregate.mockResolvedValue({ _sum: { qty: 0 } });

    const dto: CreateProdukInDto = {
      id_gudang: 1,
      tanggal: '2026-11-09',
      jenis_transaksi: 'RETUR',
      source_type: 'SALES_KANVAS',
      detailProdukIn: [
        {
          id_produk: 1,
          id_batch: 10,
          id_detail_out: 77,
          qty: 2,
        },
      ],
    };

    await service.create(dto);

    expect(tx.$queryRaw.mock.calls[1][0].join(' ')).toContain(
      'id_detail_out',
    );
  });

  it('propagates Sales mutation failure so the transaction can roll back all stock changes', async () => {
    tx.batchProduk.findUnique.mockResolvedValue({ id_produk: 1 });
    tx.detailProdukOut.findMany.mockResolvedValue([
      {
        id_detail_out: 77,
        id_produk: 1,
        id_batch: 10,
        qty: 5,
        produkOut: {
          id_rencana: 12,
          source_type: 'SALES_KANVAS',
          status: 'DRAFT',
        },
      },
    ]);
    tx.detailProdukIn.aggregate.mockResolvedValue({ _sum: { qty: 0 } });
    const error = new Error('Sales mutation failed');
    tx.mutasiStokSales.create.mockRejectedValue(error);

    const dto: CreateProdukInDto = {
      id_gudang: 1,
      tanggal: '2026-11-09',
      jenis_transaksi: 'RETUR',
      source_type: 'SALES_KANVAS',
      detailProdukIn: [
        {
          id_produk: 1,
          id_batch: 10,
          id_detail_out: 77,
          qty: 2,
        },
      ],
    };

    await expect(service.create(dto)).rejects.toThrow(error);
  });

  it('cancels Produk In by updating status without deleting history', async () => {
    tx.produkIn.findUnique.mockResolvedValue({
      id_produk_in: 7,
      id_gudang: 1,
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

    const result = await service.remove(7);

    expect(tx.produkIn.update).toHaveBeenCalledWith({
      where: { id_produk_in: 7 },
      data: { status: 'BATAL' },
    });
    expect(result.status).toBe('BATAL');
  });

  it('reverses warehouse stock and records a compensating mutation when cancelling PRODUKSI', async () => {
    tx.produkIn.findUnique.mockResolvedValue({
      id_produk_in: 7,
      id_gudang: 1,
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

    await service.remove(7);

    expect(tx.stokGudang.updateMany).toHaveBeenCalledWith({
      where: {
        id_batch: 10,
        id_gudang: 1,
        stok: { gte: 5 },
      },
      data: {
        stok: { decrement: 5 },
      },
    });

    expect(tx.mutasiBatch.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        id_produk: 1,
        id_gudang: 1,
        id_batch: 10,
        id_detail_in: 200,
        reversal_of_id: 300,
        stok_masuk: 0,
        stok_keluar: 5,
      }),
    });
  });

  it('rejects cancellation when warehouse stock is insufficient', async () => {
    tx.produkIn.findUnique.mockResolvedValue({
      id_produk_in: 7,
      id_gudang: 1,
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

    tx.stokGudang.updateMany.mockResolvedValue({ count: 0 });

    await expect(service.remove(7)).rejects.toThrow(BadRequestException);
  });

  it('reverses warehouse stock when cancelling Produk In from TOKO', async () => {
    tx.produkIn.findUnique.mockResolvedValue({
      id_produk_in: 7,
      id_gudang: 1,
      source_type: 'TOKO',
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

    await service.remove(7);

    expect(tx.stokGudang.updateMany).toHaveBeenCalledWith({
      where: {
        id_batch: 10,
        id_gudang: 1,
        stok: { gte: 5 },
      },
      data: {
        stok: { decrement: 5 },
      },
    });

    expect(tx.mutasiBatch.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        id_produk: 1,
        id_gudang: 1,
        id_batch: 10,
        id_detail_in: 200,
        reversal_of_id: 300,
        stok_masuk: 0,
        stok_keluar: 5,
      }),
    });
  });

  it('reverses warehouse and sales stock when cancelling SALES_KANVAS return', async () => {
    tx.produkIn.findUnique.mockResolvedValue({
      id_produk_in: 7,
      id_gudang: 1,
      source_type: 'SALES_KANVAS',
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
          mutasiStokSalesSources: [
            {
              id_mutasi_stok_sales: 400,
              id_detail_in: 200,
              id_rencana: 12,
              kondisi: 'NORMAL',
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

    expect(tx.stokSales.updateMany).toHaveBeenCalledWith({
      where: {
        id_rencana: 12,
        id_batch: 10,
        kondisi: 'NORMAL',
      },
      data: {
        stok: { increment: 5 },
      },
    });

    expect(tx.mutasiStokSales.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        id_rencana: 12,
        id_batch: 10,
        kondisi: 'NORMAL',
        jenis: 'MASUK',
        qty: 5,
        id_detail_in: 200,
        reversal_of_id: 400,
      }),
    });
  });

  describe('cancelByPlan', () => {
    beforeEach(async () => {
      tx.$queryRaw.mockResolvedValue([{ id_rencana: 5 }]);
    });

    it('cancels detail of one Plan, keeps other plan and non-plan details active, and updates header status accordingly', async () => {
      tx.produkIn.findUnique.mockResolvedValue({
        id_produk_in: 10,
        id_gudang: 1,
        source_type: 'SALES_KANVAS',
        status: 'POSTED',
        detailProdukIn: [
          {
            id_detail_in: 101,
            id_produk: 1,
            id_batch: 10,
            qty: 2,
            status: 'AKTIF',
            detailProdukOut: { produkOut: { id_rencana: 5 } },
            mutasiBatchSources: [
              { id_mutasi: 1, id_detail_in: 101, stok_masuk: 2, stok_keluar: 0, reversal_of_id: null, reversals: [] },
            ],
            mutasiStokSalesSources: [
              { id_mutasi_stok_sales: 11, id_detail_in: 101, id_rencana: 5, kondisi: 'NORMAL', jenis: 'KELUAR', qty: 2, reversal_of_id: null, reversals: [] },
            ],
          },
          {
            id_detail_in: 102,
            id_produk: 1,
            id_batch: 11,
            qty: 3,
            status: 'AKTIF',
            detailProdukOut: { produkOut: { id_rencana: 6 } },
            mutasiBatchSources: [
              { id_mutasi: 2, id_detail_in: 102, stok_masuk: 3, stok_keluar: 0, reversal_of_id: null, reversals: [] },
            ],
            mutasiStokSalesSources: [],
          },
        ],
      });

      tx.stokSales.updateMany.mockResolvedValue({ count: 1 });
      tx.stokGudang.updateMany.mockResolvedValue({ count: 1 });
      tx.detailProdukIn.count.mockResolvedValue(1); // 1 active detail remaining (Plan 6)

      await service.cancelByPlan(10, 5);

      expect(tx.detailProdukIn.updateMany).toHaveBeenCalledWith({
        where: {
          id_detail_in: { in: [101] },
          status: 'AKTIF',
        },
        data: { status: 'DIBATALKAN' },
      });
      expect(tx.produkIn.update).not.toHaveBeenCalled();
    });

    it('sets header status to BATAL when all details are cancelled', async () => {
      tx.produkIn.findUnique
        .mockResolvedValueOnce({
          id_produk_in: 10,
          id_gudang: 1,
          source_type: 'PRODUKSI',
          status: 'POSTED',
          detailProdukIn: [
            {
              id_detail_in: 101,
              id_produk: 1,
              id_batch: 10,
              qty: 2,
              status: 'AKTIF',
              detailProdukOut: { produkOut: { id_rencana: 5 } },
              mutasiBatchSources: [
                { id_mutasi: 1, id_detail_in: 101, stok_masuk: 2, stok_keluar: 0, reversal_of_id: null, reversals: [] },
              ],
              mutasiStokSalesSources: [],
            },
          ],
        })
        .mockResolvedValueOnce({
          id_produk_in: 10,
          status: 'BATAL',
        });

      tx.stokGudang.updateMany.mockResolvedValue({ count: 1 });
      tx.detailProdukIn.count.mockResolvedValue(0);

      await service.cancelByPlan(10, 5);

      expect(tx.produkIn.update).toHaveBeenCalledWith({
        where: { id_produk_in: 10 },
        data: { status: 'BATAL' },
      });
    });

    it('rejects double reversal if mutation was already reversed', async () => {
      tx.produkIn.findUnique.mockResolvedValue({
        id_produk_in: 10,
        id_gudang: 1,
        source_type: 'PRODUKSI',
        status: 'POSTED',
        detailProdukIn: [
          {
            id_detail_in: 101,
            id_produk: 1,
            id_batch: 10,
            qty: 2,
            status: 'AKTIF',
            detailProdukOut: { produkOut: { id_rencana: 5 } },
            mutasiBatchSources: [
              {
                id_mutasi: 1,
                id_detail_in: 101,
                stok_masuk: 2,
                stok_keluar: 0,
                reversal_of_id: null,
                reversals: [{ id_mutasi: 99 }],
              },
            ],
            mutasiStokSalesSources: [],
          },
        ],
      });

      await expect(service.cancelByPlan(10, 5)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('synchronizes concurrent cancellations with row lock', async () => {
      await service.cancelByPlan(10, 5);

      expect(tx.$queryRaw).toHaveBeenCalledWith(
        expect.arrayContaining([expect.stringContaining('FOR UPDATE')]),
        expect.any(Number),
      );
    });
  });
});
