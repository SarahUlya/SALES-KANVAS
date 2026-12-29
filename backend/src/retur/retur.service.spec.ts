
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ReturService } from './retur.service';

describe('ReturService', () => {
  let service: ReturService;

  const tx = {
    rencanaKanvas: { findUnique: jest.fn() },
    detailRencanaKanvas: { findFirst: jest.fn() },
    batchProduk: { findUnique: jest.fn() },
    invoiceReturProduk: { create: jest.fn(), findUnique: jest.fn() },
    stokSales: { upsert: jest.fn(), updateMany: jest.fn() },
    mutasiStokSales: { create: jest.fn(), findMany: jest.fn(), findFirst: jest.fn() },
    kartuPiutangOutlet: { create: jest.fn() },
    $queryRaw: jest.fn().mockResolvedValue([{ id_rencana: 12 }]),
  };

  const prisma = {
    $transaction: jest.fn(),
    invoiceReturProduk: {
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  };

  const createDto = (jenis_transaksi: 'TUNAI' | 'KREDIT') => ({
    id_rencana: 12,
    id_outlet: 8,
    tanggal: '2026-11-21',
    jenis_transaksi,
    alasan: 'Barang dikembalikan',
    status: 'DRAFT',
    detailRetur: [
      { id_produk: 3, id_batch: 31, qty: 2, harga: 50 },
    ],
  });

  beforeEach(() => {
    jest.clearAllMocks();

    tx.rencanaKanvas.findUnique.mockResolvedValue({ id_rencana: 12 });
    tx.detailRencanaKanvas.findFirst.mockResolvedValue({
      id_rencana: 12,
      id_outlet: 8,
    });
    tx.batchProduk.findUnique.mockResolvedValue({
      id_produk: 3,
    });
    tx.invoiceReturProduk.create.mockResolvedValue({
      id_retur: 90,
      id_rencana: 12,
      id_outlet: 8,
      detailRetur: [
        {
          id_detail_retur: 700,
          id_produk: 3,
          id_batch: 31,
          qty: 2,
          harga: 50,
        },
      ],
    });
    tx.stokSales.upsert.mockResolvedValue({});
    tx.mutasiStokSales.create.mockResolvedValue({});
    tx.kartuPiutangOutlet.create.mockResolvedValue({});
    prisma.$transaction.mockImplementation((callback) => callback(tx));

    service = new ReturService(prisma as unknown as PrismaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('creates return and adds stock with RETUR condition', async () => {
    await service.create(createDto('TUNAI'));

    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.rencanaKanvas.findUnique.mock.invocationCallOrder[0],
    );
    expect(tx.invoiceReturProduk.create).toHaveBeenCalledTimes(1);
    expect(tx.stokSales.upsert).toHaveBeenCalledWith({
      where: {
        id_rencana_id_batch_kondisi: {
          id_rencana: 12,
          id_batch: 31,
          kondisi: 'RETUR',
        },
      },
      create: {
        id_rencana: 12,
        id_batch: 31,
        kondisi: 'RETUR',
        stok: 2,
      },
      update: {
        stok: { increment: 2 },
      },
    });
    expect(tx.mutasiStokSales.create).toHaveBeenCalledWith({
      data: {
        id_rencana: 12,
        id_batch: 31,
        kondisi: 'RETUR',
        jenis: 'MASUK',
        qty: 2,
        id_detail_retur: 700,
        idempotency_key: 'retur-detail:700',
        keterangan: 'Retur produk Plan 12',
      },
    });
  });

  it('records receivable reduction for KREDIT return', async () => {
    await service.create(createDto('KREDIT'));

    expect(tx.kartuPiutangOutlet.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        id_outlet: 8,
        id_retur: 90,
        debit: expect.anything(),
        kredit: expect.anything(),
      }),
    });
  });

  it('does not record receivable reduction for TUNAI return', async () => {
    await service.create(createDto('TUNAI'));

    expect(tx.kartuPiutangOutlet.create).not.toHaveBeenCalled();
  });

  it('rejects when plan does not exist', async () => {
    tx.rencanaKanvas.findUnique.mockResolvedValue(null);

    await expect(service.create(createDto('KREDIT'))).rejects.toBeInstanceOf(
      NotFoundException,
    );

    expect(tx.invoiceReturProduk.create).not.toHaveBeenCalled();
  });

  it('rejects outlet that is not registered in the plan', async () => {
    tx.detailRencanaKanvas.findFirst.mockResolvedValue(null);

    await expect(service.create(createDto('KREDIT'))).rejects.toBeInstanceOf(
      BadRequestException,
    );

    expect(tx.invoiceReturProduk.create).not.toHaveBeenCalled();
  });

  it('rejects when batch does not exist', async () => {
    tx.batchProduk.findUnique.mockResolvedValue(null);

    await expect(service.create(createDto('KREDIT'))).rejects.toBeInstanceOf(
      NotFoundException,
    );

    expect(tx.invoiceReturProduk.create).not.toHaveBeenCalled();
  });

  it('rejects when product does not match batch', async () => {
    tx.batchProduk.findUnique.mockResolvedValue({
      id_produk: 99,
    });

    await expect(service.create(createDto('KREDIT'))).rejects.toBeInstanceOf(
      BadRequestException,
    );

    expect(tx.invoiceReturProduk.create).not.toHaveBeenCalled();
  });

  it('updates retur reason without changing details or stock', async () => {
    prisma.invoiceReturProduk.findUnique.mockResolvedValue({
      id_retur: 90,
      alasan: 'Alasan lama',
    });

    prisma.invoiceReturProduk.update.mockResolvedValue({
      id_retur: 90,
      alasan: 'Alasan baru',
    });

    await service.update(90, {
      alasan: 'Alasan baru',
    });

    expect(prisma.invoiceReturProduk.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id_retur: 90 },
        data: { alasan: 'Alasan baru' },
      }),
    );

    expect(tx.stokSales.upsert).not.toHaveBeenCalled();
    expect(tx.mutasiStokSales.create).not.toHaveBeenCalled();
    expect(tx.kartuPiutangOutlet.create).not.toHaveBeenCalled();
  });

  it('propagates mutation failures from the transaction', async () => {
    const failure = new Error('mutation write failed');
    tx.mutasiStokSales.create.mockRejectedValue(failure);

    await expect(service.create(createDto('KREDIT'))).rejects.toBe(failure);
  });

  it('rejects direct deletion of a return', async () => {
    prisma.invoiceReturProduk.findUnique.mockResolvedValue({
      id_retur: 90,
    });

    await expect(service.remove(90)).rejects.toBeInstanceOf(
      BadRequestException,
    );

    expect(prisma.invoiceReturProduk.delete).not.toHaveBeenCalled();
  });

  describe('cancelStockInTransaction', () => {
    beforeEach(() => {
      tx.invoiceReturProduk.findUnique.mockResolvedValue({
        id_retur: 90,
        id_rencana: 12,
        detailRetur: [
          {
            id_detail_retur: 700,
            id_batch: 31,
            qty: 2,
          },
        ],
      });
    });

    it('successfully reverses RETUR stock and creates compensating KELUAR mutation', async () => {
      tx.mutasiStokSales.findMany.mockResolvedValue([
        {
          id_mutasi_stok_sales: 60,
          id_rencana: 12,
          id_batch: 31,
          kondisi: 'RETUR',
          qty: 2,
        },
      ]);
      tx.mutasiStokSales.findFirst.mockResolvedValue(null);
      tx.stokSales.updateMany.mockResolvedValue({ count: 1 });
      tx.mutasiStokSales.create.mockResolvedValue({});

      await service.cancelStockInTransaction(tx as unknown as Prisma.TransactionClient, 90);

      expect(tx.$queryRaw).toHaveBeenCalledWith(
        expect.any(Array),
        12,
      );
      expect(tx.stokSales.updateMany).toHaveBeenCalledWith({
        where: { id_rencana: 12, id_batch: 31, kondisi: 'RETUR', stok: { gte: 2 } },
        data: { stok: { decrement: 2 } },
      });
      expect(tx.mutasiStokSales.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            jenis: 'KELUAR',
            kondisi: 'RETUR',
            qty: 2,
            reversal_of_id: 60,
          }),
        }),
      );
    });

    it('rejects when source MASUK RETUR mutation is missing', async () => {
      tx.mutasiStokSales.findMany.mockResolvedValue([]);

      await expect(
        service.cancelStockInTransaction(tx as unknown as Prisma.TransactionClient, 90),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects when multiple source MASUK RETUR mutations exist', async () => {
      tx.mutasiStokSales.findMany.mockResolvedValue([
        { id_mutasi_stok_sales: 60, id_rencana: 12, id_batch: 31, kondisi: 'RETUR', qty: 2 },
        { id_mutasi_stok_sales: 61, id_rencana: 12, id_batch: 31, kondisi: 'RETUR', qty: 2 },
      ]);

      await expect(
        service.cancelStockInTransaction(tx as unknown as Prisma.TransactionClient, 90),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects double reversal when source mutation is already reversed', async () => {
      tx.mutasiStokSales.findMany.mockResolvedValue([
        {
          id_mutasi_stok_sales: 60,
          id_rencana: 12,
          id_batch: 31,
          kondisi: 'RETUR',
          qty: 2,
        },
      ]);
      tx.mutasiStokSales.findFirst.mockResolvedValue({ id_mutasi_stok_sales: 99 });

      await expect(
        service.cancelStockInTransaction(tx as unknown as Prisma.TransactionClient, 90),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects when RETUR stock is insufficient', async () => {
      tx.mutasiStokSales.findMany.mockResolvedValue([
        {
          id_mutasi_stok_sales: 60,
          id_rencana: 12,
          id_batch: 31,
          kondisi: 'RETUR',
          qty: 2,
        },
      ]);
      tx.mutasiStokSales.findFirst.mockResolvedValue(null);
      tx.stokSales.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        service.cancelStockInTransaction(tx as unknown as Prisma.TransactionClient, 90),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects when source mutation plan or batch does not match', async () => {
      tx.mutasiStokSales.findMany.mockResolvedValue([
        {
          id_mutasi_stok_sales: 60,
          id_rencana: 99,
          id_batch: 31,
          kondisi: 'RETUR',
          qty: 2,
        },
      ]);
      tx.mutasiStokSales.findFirst.mockResolvedValue(null);

      await expect(
        service.cancelStockInTransaction(tx as unknown as Prisma.TransactionClient, 90),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
