import {
  BadRequestException,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../prisma/prisma.service';
import {
  PERMISSIONS_KEY,
} from '../common/decorators/require-permission.decorator';
import { PermissionsGuard } from '../common/guards/permission.guard';
import { ProdukOutController } from './produk-out.controller';
import { ProdukOutService } from './produk-out.service';

type CancellationTransaction = {
  rencanaKanvas: {
    findUnique: jest.Mock;
    updateMany: jest.Mock;
  };
  produkOut: {
    findUnique: jest.Mock;
    create: jest.Mock;
    updateMany: jest.Mock;
    findUniqueOrThrow: jest.Mock;
  };
  stokGudang: {
    findMany: jest.Mock;
    updateMany: jest.Mock;
  };
  mutasiBatch: {
    create: jest.Mock;
  };
  stokSales: {
    updateMany: jest.Mock;
    upsert: jest.Mock;
  };
  mutasiStokSales: {
    findMany: jest.Mock;
    create: jest.Mock;
  };
  kasbonProduk: {
    findUnique: jest.Mock;
    updateMany: jest.Mock;
  };
  $queryRaw: jest.Mock;
};

const makeProdukOut = (overrides = {}) => ({
  id_produk_out: 7,
  id_rencana: 4,
  rencanaKanvas: { id_rencana: 4, status: 'KOMPLIT' },
  id_gudang: 3,
  status: 'DRAFT',
  source_type: null,
  id_kasbon_produk: null,
  detailProdukOut: [
    { id_detail_out: 1, id_produk: 11, id_batch: 21, qty: 2 },
  ],
  kasbonProduk: null,
  ...overrides,
});

describe('ProdukOut cancellation', () => {
  let service: ProdukOutService;
  let tx: CancellationTransaction;
  let transaction: jest.Mock;
  let rollback: jest.Mock;
  let produkOutRecord: ReturnType<typeof makeProdukOut>;

  beforeEach(() => {
    produkOutRecord = makeProdukOut();
    tx = {
      rencanaKanvas: {
        findUnique: jest.fn().mockResolvedValue({
          id_rencana: 4,
          status: 'DISETUJUI',
        }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      produkOut: {
        findUnique: jest.fn().mockImplementation(async ({ where }) =>
          where.id_kasbon_produk === undefined ? produkOutRecord : null,
        ),
        create: jest.fn().mockResolvedValue({ id_produk_out: 7 }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUniqueOrThrow: jest.fn().mockImplementation(async () => ({
          ...produkOutRecord,
          status: 'BATAL',
          rencanaKanvas: {
            ...produkOutRecord.rencanaKanvas,
            status: 'DISETUJUI',
          },
        })),
      },
      stokGudang: {
        findMany: jest.fn().mockResolvedValue([
          { id_batch: 21, stok: 5, batch: { id_produk: 11 } },
        ]),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      mutasiBatch: {
        create: jest.fn().mockResolvedValue({}),
      },
      stokSales: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        upsert: jest.fn().mockResolvedValue({}),
      },
      mutasiStokSales: {
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockResolvedValue({}),
      },
      kasbonProduk: {
        findUnique: jest.fn().mockResolvedValue({
          id_kasbon_produk: 9,
          id_rencana: 4,
          status: 'DISETUJUI',
          detailKasbonProduk: [{ id_produk: 11, qty: 2 }],
        }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      $queryRaw: jest.fn().mockResolvedValue([{ id_rencana: 4 }]),
    };
    rollback = jest.fn();
    transaction = jest.fn(
      async (callback: (client: CancellationTransaction) => Promise<unknown>) => {
        try {
          return await callback(tx);
        } catch (error) {
          rollback();
          throw error;
        }
      },
    );
    service = new ProdukOutService({
      $transaction: transaction,
    } as unknown as PrismaService);
  });

  it('cancels a Produk Out without Kasbon and returns its stock', async () => {
    const result = await service.cancel(7);

    expect(tx.produkOut.findUnique).toHaveBeenCalledWith({
      where: { id_produk_out: 7 },
      include: {
        detailProdukOut: true,
        kasbonProduk: true,
        rencanaKanvas: true,
      },
    });
    expect(tx.produkOut.updateMany).toHaveBeenCalledWith({
      where: { id_produk_out: 7, status: 'DRAFT' },
      data: { status: 'BATAL' },
    });
    expect(tx.stokGudang.updateMany).toHaveBeenCalledWith({
      where: { id_batch: 21, id_gudang: 3 },
      data: { stok: { increment: 2 } },
    });
    expect(tx.kasbonProduk.updateMany).not.toHaveBeenCalled();
    expect(tx.rencanaKanvas.updateMany).toHaveBeenCalledWith({
      where: { id_rencana: 4, status: 'KOMPLIT' },
      data: { status: 'DISETUJUI' },
    });
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.produkOut.updateMany.mock.invocationCallOrder[0],
    );
    expect(tx.produkOut.findUnique.mock.invocationCallOrder[0]).toBeLessThan(
      tx.$queryRaw.mock.invocationCallOrder[0],
    );
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.produkOut.findUnique.mock.invocationCallOrder[1],
    );
    expect(result.rencanaKanvas.status).toBe('DISETUJUI');
    expect(transaction).toHaveBeenCalledTimes(1);
  });

  it('rejects if the Produk Out source Plan changes after the lock pre-read', async () => {
    tx.produkOut.findUnique
      .mockResolvedValueOnce({ id_rencana: 4 })
      .mockResolvedValueOnce({
        ...produkOutRecord,
        id_rencana: 5,
      });

    await expect(service.cancel(7)).rejects.toThrow(
      'Plan sumber Produk Out berubah',
    );

    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(tx.produkOut.updateMany).not.toHaveBeenCalled();
    expect(tx.stokGudang.updateMany).not.toHaveBeenCalled();
    expect(rollback).toHaveBeenCalledTimes(1);
  });

  it('rolls back all cancellation changes when the Plan is not KOMPLIT', async () => {
    produkOutRecord = makeProdukOut({
      source_type: 'SALES_KANVAS',
      id_kasbon_produk: 9,
      kasbonProduk: { id_kasbon_produk: 9, status: 'ONLOADING' },
    });
    tx.mutasiStokSales.findMany
      .mockResolvedValueOnce([
        {
          id_mutasi_stok_sales: 501,
          id_detail_out: 1,
          id_rencana: 4,
          id_batch: 21,
          kondisi: 'NORMAL',
          qty: 2,
        },
      ])
      .mockResolvedValueOnce([]);
    tx.rencanaKanvas.updateMany.mockResolvedValue({ count: 0 });

    await expect(service.cancel(7)).rejects.toThrow('Status Plan berubah');

    expect(tx.produkOut.updateMany).toHaveBeenCalledWith({
      where: { id_produk_out: 7, status: 'DRAFT' },
      data: { status: 'BATAL' },
    });
    expect(tx.stokSales.updateMany).toHaveBeenCalled();
    expect(tx.mutasiStokSales.create).toHaveBeenCalled();
    expect(tx.stokGudang.updateMany).toHaveBeenCalled();
    expect(tx.mutasiBatch.create).toHaveBeenCalled();
    expect(tx.kasbonProduk.updateMany).toHaveBeenCalledWith({
      where: { id_kasbon_produk: 9, status: 'ONLOADING' },
      data: { status: 'BATAL' },
    });
    expect(rollback).toHaveBeenCalledTimes(1);
    expect(tx.produkOut.findUniqueOrThrow).not.toHaveBeenCalled();
  });

  it('records the Produk Out reference on mutations from the general create path', async () => {
    await service.create(
      {
        id_rencana: 4,
        id_gudang: 3,
        tanggal: '2026-11-01',
        detailProdukOut: [{ id_produk: 11, qty: 2 }],
      },
      1,
      '127.0.0.1',
    );

    expect(tx.mutasiBatch.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        id_batch: 21,
        id_produk_out: 7,
        stok_masuk: 0,
        stok_keluar: 2,
      }),
    });
  });

  it('processes an approved Kasbon and completes its Plan', async () => {
    tx.stokGudang.findMany.mockResolvedValue([
      { id_batch: 21, stok: 1, batch: { id_produk: 11 } },
      { id_batch: 22, stok: 3, batch: { id_produk: 11 } },
    ]);
    tx.produkOut.create.mockResolvedValue({
      id_produk_out: 7,
      id_rencana: 4,
      source_type: 'SALES_KANVAS',
      rencanaKanvas: { id_rencana: 4, status: 'DISETUJUI' },
      detailProdukOut: [
        { id_detail_out: 101, id_batch: 21, qty: 1 },
        { id_detail_out: 102, id_batch: 22, qty: 1 },
      ],
    });

    const result = await service.createFromKasbon(9, 3);

    expect(tx.rencanaKanvas.findUnique).toHaveBeenCalledWith({
      where: { id_rencana: 4 },
      select: { id_rencana: true, status: true },
    });
    expect(tx.stokGudang.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: [
          { batch: { expired_date: 'asc' } },
          { id_batch: 'asc' },
        ],
      }),
    );
    expect(tx.$queryRaw).toHaveBeenCalledTimes(2);
    expect(tx.kasbonProduk.findUnique.mock.invocationCallOrder[0]).toBeLessThan(
      tx.$queryRaw.mock.invocationCallOrder[0],
    );
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.$queryRaw.mock.invocationCallOrder[1],
    );
    expect(tx.$queryRaw.mock.invocationCallOrder[1]).toBeLessThan(
      tx.kasbonProduk.findUnique.mock.invocationCallOrder[1],
    );
    expect(tx.kasbonProduk.findUnique.mock.invocationCallOrder[1]).toBeLessThan(
      tx.rencanaKanvas.findUnique.mock.invocationCallOrder[0],
    );
    expect(tx.$queryRaw.mock.invocationCallOrder[1]).toBeLessThan(
      tx.stokGudang.findMany.mock.invocationCallOrder[0],
    );
    expect(tx.produkOut.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          detailProdukOut: {
            create: [
              { id_produk: 11, id_batch: 21, qty: 1 },
              { id_produk: 11, id_batch: 22, qty: 1 },
            ],
          },
        }),
      }),
    );
    expect(tx.stokGudang.updateMany).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: { id_batch: 21, id_gudang: 3, stok: { gte: 1 } },
        data: { stok: { decrement: 1 } },
      }),
    );
    expect(tx.stokGudang.updateMany).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: { id_batch: 22, id_gudang: 3, stok: { gte: 1 } },
        data: { stok: { decrement: 1 } },
      }),
    );
    expect(tx.mutasiBatch.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        id_batch: 21,
        id_produk_out: 7,
        stok_masuk: 0,
        stok_keluar: 1,
      }),
    });
    expect(tx.stokSales.upsert).toHaveBeenNthCalledWith(1, {
      where: {
        id_rencana_id_batch_kondisi: {
          id_rencana: 4,
          id_batch: 21,
          kondisi: 'NORMAL',
        },
      },
      create: {
        id_rencana: 4,
        id_batch: 21,
        kondisi: 'NORMAL',
        stok: 1,
      },
      update: { stok: { increment: 1 } },
    });
    expect(tx.stokSales.upsert).toHaveBeenNthCalledWith(2, {
      where: {
        id_rencana_id_batch_kondisi: {
          id_rencana: 4,
          id_batch: 22,
          kondisi: 'NORMAL',
        },
      },
      create: {
        id_rencana: 4,
        id_batch: 22,
        kondisi: 'NORMAL',
        stok: 1,
      },
      update: { stok: { increment: 1 } },
    });
    expect(tx.mutasiStokSales.create).toHaveBeenNthCalledWith(1, {
      data: expect.objectContaining({
        jenis: 'MASUK',
        id_detail_out: 101,
        id_batch: 21,
        qty: 1,
        idempotency_key: 'produk-out-detail:101',
      }),
    });
    expect(tx.mutasiStokSales.create).toHaveBeenNthCalledWith(2, {
      data: expect.objectContaining({
        jenis: 'MASUK',
        id_detail_out: 102,
        id_batch: 22,
        qty: 1,
        idempotency_key: 'produk-out-detail:102',
      }),
    });
    expect(tx.kasbonProduk.updateMany).toHaveBeenCalledWith({
      where: { id_kasbon_produk: 9, status: 'DISETUJUI' },
      data: { status: 'ONLOADING' },
    });
    expect(tx.rencanaKanvas.updateMany).toHaveBeenCalledWith({
      where: { id_rencana: 4, status: 'DISETUJUI' },
      data: { status: 'KOMPLIT' },
    });
    expect(tx.kasbonProduk.findUnique.mock.invocationCallOrder[0]).toBeLessThan(
      tx.$queryRaw.mock.invocationCallOrder[0],
    );
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.rencanaKanvas.findUnique.mock.invocationCallOrder[0],
    );
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.produkOut.create.mock.invocationCallOrder[0],
    );
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.rencanaKanvas.updateMany.mock.invocationCallOrder[0],
    );
    expect(
      tx.rencanaKanvas.updateMany.mock.invocationCallOrder[0],
    ).toBeGreaterThan(tx.kasbonProduk.updateMany.mock.invocationCallOrder[0]);
    expect(result.rencanaKanvas.status).toBe('KOMPLIT');
    expect(result.kasbonProduk.status).toBe('ONLOADING');
  });

  it('keeps Kasbon product order for allocation but mutates warehouse stock by batch ID', async () => {
    tx.kasbonProduk.findUnique.mockResolvedValue({
      id_kasbon_produk: 9,
      id_rencana: 4,
      status: 'DISETUJUI',
      detailKasbonProduk: [
        { id_produk: 12, qty: 1 },
        { id_produk: 11, qty: 1 },
      ],
    });
    tx.stokGudang.findMany.mockResolvedValue([
      { id_batch: 21, stok: 2, batch: { id_produk: 11 } },
      { id_batch: 42, stok: 2, batch: { id_produk: 12 } },
    ]);

    await service.createFromKasbon(9, 3);

    expect(tx.produkOut.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          detailProdukOut: {
            create: [
              { id_produk: 12, id_batch: 42, qty: 1 },
              { id_produk: 11, id_batch: 21, qty: 1 },
            ],
          },
        }),
      }),
    );
    expect(
      tx.stokGudang.updateMany.mock.calls.map(
        ([args]) => args.where.id_batch,
      ),
    ).toEqual([21, 42]);
    expect(
      tx.mutasiBatch.create.mock.calls.map(
        ([args]) => args.data.id_batch,
      ),
    ).toEqual([21, 42]);
  });

  it('rejects a DRAFT Kasbon without processing it', async () => {
    tx.kasbonProduk.findUnique.mockResolvedValue({
      id_kasbon_produk: 9,
      id_rencana: 4,
      status: 'DRAFT',
      detailKasbonProduk: [{ id_produk: 11, qty: 2 }],
    });

    await expect(service.createFromKasbon(9, 3)).rejects.toThrow(
      'berstatus DISETUJUI',
    );

    expect(tx.rencanaKanvas.findUnique).not.toHaveBeenCalled();
    expect(tx.stokGudang.findMany).not.toHaveBeenCalled();
    expect(tx.produkOut.create).not.toHaveBeenCalled();
    expect(tx.stokGudang.updateMany).not.toHaveBeenCalled();
    expect(tx.mutasiBatch.create).not.toHaveBeenCalled();
  });

  it('rejects if the Kasbon Plan changes after pre-read and row lock', async () => {
    tx.kasbonProduk.findUnique
      .mockResolvedValueOnce({
        id_kasbon_produk: 9,
        id_rencana: 4,
      })
      .mockResolvedValueOnce({
        id_kasbon_produk: 9,
        id_rencana: 5,
        status: 'DISETUJUI',
        detailKasbonProduk: [{ id_produk: 11, qty: 2 }],
      });

    await expect(service.createFromKasbon(9, 3)).rejects.toThrow(
      'Plan Kasbon berubah',
    );

    expect(tx.$queryRaw).toHaveBeenCalledTimes(2);
    expect(tx.$queryRaw.mock.calls[0][1]).toBe(4);
    expect(tx.rencanaKanvas.findUnique).not.toHaveBeenCalled();
    expect(tx.stokGudang.findMany).not.toHaveBeenCalled();
    expect(tx.produkOut.create).not.toHaveBeenCalled();
  });

  it('locks and rereads a Kasbon without a Plan before rejecting onloading', async () => {
    tx.kasbonProduk.findUnique.mockResolvedValue({
      id_kasbon_produk: 9,
      id_rencana: null,
      status: 'DISETUJUI',
      detailKasbonProduk: [{ id_produk: 11, qty: 2 }],
    });

    await expect(service.createFromKasbon(9, 3)).rejects.toThrow(
      'belum terhubung dengan Plan',
    );

    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(tx.kasbonProduk.findUnique).toHaveBeenCalledTimes(2);
    expect(tx.rencanaKanvas.findUnique).not.toHaveBeenCalled();
    expect(tx.stokGudang.findMany).not.toHaveBeenCalled();
  });

  it('does not process an approved Kasbon when its Plan is not approved', async () => {
    tx.rencanaKanvas.findUnique.mockResolvedValue({
      id_rencana: 4,
      status: 'DRAFT',
    });

    await expect(service.createFromKasbon(9, 3)).rejects.toThrow(
      'Plan harus berstatus DISETUJUI',
    );

    expect(tx.stokGudang.findMany).not.toHaveBeenCalled();
    expect(tx.produkOut.create).not.toHaveBeenCalled();
    expect(tx.stokGudang.updateMany).not.toHaveBeenCalled();
    expect(tx.mutasiBatch.create).not.toHaveBeenCalled();
  });

  it('rolls back stock and Kasbon changes if completing the Plan fails', async () => {
    tx.stokGudang.findMany.mockResolvedValue([
      { id_batch: 21, stok: 5, batch: { id_produk: 11 } },
    ]);
    tx.produkOut.create.mockResolvedValue({
      id_produk_out: 7,
      id_rencana: 4,
      source_type: 'SALES_KANVAS',
      rencanaKanvas: { id_rencana: 4, status: 'DISETUJUI' },
      detailProdukOut: [
        { id_detail_out: 101, id_batch: 21, qty: 2 },
      ],
    });
    tx.rencanaKanvas.updateMany.mockResolvedValue({ count: 0 });

    await expect(service.createFromKasbon(9, 3)).rejects.toThrow(
      'Status Plan berubah',
    );

    expect(tx.stokGudang.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id_batch: 21, id_gudang: 3, stok: { gte: 2 } },
        data: { stok: { decrement: 2 } },
      }),
    );
    expect(tx.stokSales.upsert).toHaveBeenCalled();
    expect(tx.kasbonProduk.updateMany).toHaveBeenCalledWith({
      where: { id_kasbon_produk: 9, status: 'DISETUJUI' },
      data: { status: 'ONLOADING' },
    });
    expect(rollback).toHaveBeenCalledTimes(1);
  });

  it('does not complete the Plan if the Kasbon status changes concurrently', async () => {
    tx.kasbonProduk.updateMany.mockResolvedValue({ count: 0 });

    await expect(service.createFromKasbon(9, 3)).rejects.toThrow(
      'Status Kasbon berubah',
    );

    expect(tx.rencanaKanvas.updateMany).not.toHaveBeenCalled();
    expect(rollback).toHaveBeenCalledTimes(1);
  });

  it('cancels the Kasbon linked to a Produk Out', async () => {
    produkOutRecord = makeProdukOut({
      id_kasbon_produk: 9,
      kasbonProduk: { id_kasbon_produk: 9, status: 'ONLOADING' },
    });

    await service.cancel(7);

    expect(tx.kasbonProduk.updateMany).toHaveBeenCalledWith({
      where: { id_kasbon_produk: 9, status: 'ONLOADING' },
      data: { status: 'BATAL' },
    });
  });

  it('returns stock and records an inbound mutation for every source batch', async () => {
    produkOutRecord = makeProdukOut({
      detailProdukOut: [
        { id_detail_out: 2, id_produk: 11, id_batch: 22, qty: 5 },
        { id_detail_out: 1, id_produk: 11, id_batch: 21, qty: 2 },
      ],
    });

    await service.cancel(7);

    expect(tx.stokGudang.updateMany).toHaveBeenNthCalledWith(1, {
      where: { id_batch: 21, id_gudang: 3 },
      data: { stok: { increment: 2 } },
    });
    expect(tx.stokGudang.updateMany).toHaveBeenNthCalledWith(2, {
      where: { id_batch: 22, id_gudang: 3 },
      data: { stok: { increment: 5 } },
    });
    expect(tx.mutasiBatch.create).toHaveBeenNthCalledWith(1, {
      data: expect.objectContaining({
        id_produk: 11,
        id_gudang: 3,
        id_batch: 21,
        id_produk_out: 7,
        stok_masuk: 2,
        stok_keluar: 0,
        keterangan: 'Pembatalan Produk Out #7',
      }),
    });
    expect(tx.mutasiBatch.create).toHaveBeenNthCalledWith(2, {
      data: expect.objectContaining({
        id_batch: 22,
        id_produk_out: 7,
        stok_masuk: 5,
        stok_keluar: 0,
      }),
    });
  });

  it('reverses Sales stock by the original inbound mutation and avoids detail source FKs', async () => {
    produkOutRecord = makeProdukOut({
      source_type: 'SALES_KANVAS',
      id_kasbon_produk: 9,
      kasbonProduk: { id_kasbon_produk: 9, status: 'ONLOADING' },
    });
    tx.mutasiStokSales.findMany
      .mockResolvedValueOnce([
        {
          id_mutasi_stok_sales: 501,
          id_detail_out: 1,
          id_rencana: 4,
          id_batch: 21,
          kondisi: 'NORMAL',
          qty: 2,
        },
      ])
      .mockResolvedValueOnce([]);

    await service.cancel(7);

    expect(tx.stokSales.updateMany).toHaveBeenCalledWith({
      where: { id_rencana: 4, id_batch: 21, kondisi: 'NORMAL', stok: { gte: 2 } },
      data: { stok: { decrement: 2 } },
    });
    expect(tx.mutasiStokSales.create).toHaveBeenCalledWith({
      data: {
        id_rencana: 4,
        id_batch: 21,
        kondisi: 'NORMAL',
        jenis: 'KELUAR',
        qty: 2,
        reversal_of_id: 501,
        idempotency_key: 'produk-out-cancel:501',
        keterangan: 'Pembatalan Produk Out #7',
      },
    });
    expect(tx.kasbonProduk.updateMany).toHaveBeenCalledWith({
      where: { id_kasbon_produk: 9, status: 'ONLOADING' },
      data: { status: 'BATAL' },
    });
    expect(tx.rencanaKanvas.updateMany).toHaveBeenCalledWith({
      where: { id_rencana: 4, status: 'KOMPLIT' },
      data: { status: 'DISETUJUI' },
    });
  });

  it('rolls back cancellation when Sales stock is insufficient', async () => {
    produkOutRecord = makeProdukOut({ source_type: 'SALES_KANVAS' });
    tx.mutasiStokSales.findMany
      .mockResolvedValueOnce([
        {
          id_mutasi_stok_sales: 501,
          id_detail_out: 1,
          id_rencana: 4,
          id_batch: 21,
          kondisi: 'NORMAL',
          qty: 2,
        },
      ])
      .mockResolvedValueOnce([]);
    tx.stokSales.updateMany.mockResolvedValue({ count: 0 });

    await expect(service.cancel(7)).rejects.toThrow(
      'Stok Sales untuk Plan 4 batch 21 tidak cukup',
    );

    expect(rollback).toHaveBeenCalledTimes(1);
    expect(tx.mutasiStokSales.create).not.toHaveBeenCalled();
    expect(tx.stokGudang.updateMany).not.toHaveBeenCalled();
    expect(tx.mutasiBatch.create).not.toHaveBeenCalled();
  });

  it('rejects cancellation if a reversal already exists for the inbound mutation', async () => {
    produkOutRecord = makeProdukOut({ source_type: 'SALES_KANVAS' });
    tx.mutasiStokSales.findMany
      .mockResolvedValueOnce([
        {
          id_mutasi_stok_sales: 501,
          id_detail_out: 1,
          id_rencana: 4,
          id_batch: 21,
          kondisi: 'NORMAL',
          qty: 2,
        },
      ])
      .mockResolvedValueOnce([{ reversal_of_id: 501 }]);

    await expect(service.cancel(7)).rejects.toThrow(
      'sudah memiliki pembatalan Stok Sales',
    );

    expect(tx.stokSales.updateMany).not.toHaveBeenCalled();
    expect(tx.mutasiStokSales.create).not.toHaveBeenCalled();
    expect(rollback).toHaveBeenCalledTimes(1);
  });

  it('rejects cancellation if an allocated detail has no inbound Sales mutation', async () => {
    produkOutRecord = makeProdukOut({ source_type: 'SALES_KANVAS' });

    await expect(service.cancel(7)).rejects.toThrow(
      'Mutasi masuk Stok Sales untuk detail Produk Out tidak lengkap',
    );

    expect(tx.stokSales.updateMany).not.toHaveBeenCalled();
    expect(tx.mutasiStokSales.create).not.toHaveBeenCalled();
    expect(rollback).toHaveBeenCalledTimes(1);
  });

  it('rolls back cancellation when reversal mutation creation fails', async () => {
    produkOutRecord = makeProdukOut({ source_type: 'SALES_KANVAS' });
    tx.mutasiStokSales.findMany
      .mockResolvedValueOnce([
        {
          id_mutasi_stok_sales: 501,
          id_detail_out: 1,
          id_rencana: 4,
          id_batch: 21,
          kondisi: 'NORMAL',
          qty: 2,
        },
      ])
      .mockResolvedValueOnce([]);
    const failure = new Error('Sales reversal insert failed');
    tx.mutasiStokSales.create.mockRejectedValue(failure);

    await expect(service.cancel(7)).rejects.toBe(failure);

    expect(tx.stokSales.updateMany).toHaveBeenCalledTimes(1);
    expect(rollback).toHaveBeenCalledTimes(1);
  });

  it('rolls back cancellation when the Sales balance update fails', async () => {
    produkOutRecord = makeProdukOut({ source_type: 'SALES_KANVAS' });
    tx.mutasiStokSales.findMany
      .mockResolvedValueOnce([
        {
          id_mutasi_stok_sales: 501,
          id_detail_out: 1,
          id_rencana: 4,
          id_batch: 21,
          kondisi: 'NORMAL',
          qty: 2,
        },
      ])
      .mockResolvedValueOnce([]);
    const failure = new Error('Sales balance update failed');
    tx.stokSales.updateMany.mockRejectedValue(failure);

    await expect(service.cancel(7)).rejects.toBe(failure);

    expect(tx.mutasiStokSales.create).not.toHaveBeenCalled();
    expect(rollback).toHaveBeenCalledTimes(1);
  });

  it('does not touch Sales stock for a non-Sales source type', async () => {
    produkOutRecord = makeProdukOut({ source_type: 'TOKO' });

    await service.cancel(7);

    expect(tx.mutasiStokSales.findMany).not.toHaveBeenCalled();
    expect(tx.stokSales.updateMany).not.toHaveBeenCalled();
    expect(tx.mutasiStokSales.create).not.toHaveBeenCalled();
  });

  it('rejects repeated cancellation before changing stock or creating mutations', async () => {
    produkOutRecord = makeProdukOut({
      status: 'BATAL',
      source_type: 'SALES_KANVAS',
    });

    await expect(service.cancel(7)).rejects.toThrow(BadRequestException);

    expect(tx.produkOut.updateMany).not.toHaveBeenCalled();
    expect(tx.stokGudang.updateMany).not.toHaveBeenCalled();
    expect(tx.mutasiBatch.create).not.toHaveBeenCalled();
    expect(tx.mutasiStokSales.findMany).not.toHaveBeenCalled();
    expect(tx.stokSales.updateMany).not.toHaveBeenCalled();
    expect(tx.mutasiStokSales.create).not.toHaveBeenCalled();
    expect(tx.kasbonProduk.updateMany).not.toHaveBeenCalled();
  });

  it('rejects when the conditional status update loses a race', async () => {
    produkOutRecord = makeProdukOut({ source_type: 'SALES_KANVAS' });
    tx.produkOut.updateMany.mockResolvedValue({ count: 0 });

    await expect(service.cancel(7)).rejects.toThrow(BadRequestException);

    expect(tx.stokGudang.updateMany).not.toHaveBeenCalled();
    expect(tx.mutasiBatch.create).not.toHaveBeenCalled();
    expect(tx.mutasiStokSales.findMany).not.toHaveBeenCalled();
    expect(tx.stokSales.updateMany).not.toHaveBeenCalled();
    expect(tx.kasbonProduk.updateMany).not.toHaveBeenCalled();
  });

  it('rolls back the transaction when a stock update fails', async () => {
    tx.stokGudang.updateMany.mockResolvedValue({ count: 0 });

    await expect(service.cancel(7)).rejects.toThrow(BadRequestException);

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(rollback).toHaveBeenCalledTimes(1);
    expect(tx.mutasiBatch.create).not.toHaveBeenCalled();
  });

  it('rolls back the transaction when mutation creation fails', async () => {
    const failure = new Error('mutation insert failed');
    tx.mutasiBatch.create.mockRejectedValue(failure);

    await expect(service.cancel(7)).rejects.toBe(failure);

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(rollback).toHaveBeenCalledTimes(1);
  });

  it('rolls back the transaction when Kasbon cancellation fails', async () => {
    produkOutRecord = makeProdukOut({ id_kasbon_produk: 9 });
    tx.kasbonProduk.updateMany.mockResolvedValue({ count: 0 });

    await expect(service.cancel(7)).rejects.toThrow(BadRequestException);

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(tx.produkOut.updateMany).toHaveBeenCalledTimes(1);
    expect(tx.stokGudang.updateMany).toHaveBeenCalledTimes(1);
    expect(tx.mutasiBatch.create).toHaveBeenCalledTimes(1);
    expect(rollback).toHaveBeenCalledTimes(1);
  });

  it('rejects cancellation for a user without the Gudang permission', () => {
    const reflector = {
      getAllAndOverride: jest.fn((key: string) =>
        key === PERMISSIONS_KEY ? ['produk-out:cancel'] : undefined,
      ),
    } as unknown as Reflector;
    const guard = new PermissionsGuard(reflector);
    const user = { role: { name: 'Sales' }, permissions: ['produk-out:read'] };
    const context = {
      getHandler: jest.fn(),
      getClass: jest.fn(),
      switchToHttp: () => ({ getRequest: () => ({ user }) }),
    } as unknown as ExecutionContext;

    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
    expect(
      Reflect.getMetadata(
        PERMISSIONS_KEY,
        ProdukOutController.prototype.cancel,
      ),
    ).toEqual(['produk-out:cancel']);
  });
});
