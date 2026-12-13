import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { InvoiceService } from './invoice.service';

describe('InvoiceService', () => {
  let service: InvoiceService;
  const tx = {
    rencanaKanvas: { findUnique: jest.fn() },
    outlet: { findUnique: jest.fn() },
    batchProduk: { findMany: jest.fn() },
    invoiceOutlet: { create: jest.fn() },
    stokSales: { updateMany: jest.fn() },
    mutasiStokSales: { create: jest.fn() },
  };
  const prisma = {
    $transaction: jest.fn(),
    invoiceOutlet: {
      findMany: jest.fn(),
      count: jest.fn(),
      findUnique: jest.fn(),
    },
  };

  const createDto = (
    jenis_transaksi: 'TUNAI' | 'KREDIT' | 'SAMPLE',
    details = [{ id_produk: 3, id_batch: 31, qty: 2, harga: 50 }],
  ) => ({
    id_outlet: 8,
    id_rencana: 12,
    tanggal: '2026-11-09',
    status: 'DRAFT',
    jenis_transaksi,
    detailInvoice: details,
  });

  beforeEach(() => {
    jest.clearAllMocks();
    tx.rencanaKanvas.findUnique.mockResolvedValue({ id_rencana: 12 });
    tx.outlet.findUnique.mockResolvedValue({ id_outlet: 8 });
    tx.batchProduk.findMany.mockResolvedValue([
      { id_batch: 31, id_produk: 3 },
      { id_batch: 32, id_produk: 4 },
    ]);
    tx.invoiceOutlet.create.mockImplementation(({ data }) =>
      Promise.resolve({
        id_invoice: 90,
        id_rencana: data.id_rencana,
        outlet: {},
        rencanaKanvas: {},
        detailInvoice: data.detailInvoice.create.map(
          (
            detail: {
              id_produk: number;
              id_batch: number;
              qty: number;
              harga: number;
              subtotal: number;
            },
            index: number,
          ) => ({
            id_detail_invoice: 700 + index,
            ...detail,
          }),
        ),
      }),
    );
    tx.stokSales.updateMany.mockResolvedValue({ count: 1 });
    tx.mutasiStokSales.create.mockResolvedValue({});
    prisma.$transaction.mockImplementation((callback) => callback(tx));
    prisma.invoiceOutlet.findMany.mockResolvedValue([]);
    prisma.invoiceOutlet.count.mockResolvedValue(0);
    prisma.invoiceOutlet.findUnique.mockResolvedValue(null);
    service = new InvoiceService(prisma as unknown as PrismaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('does not expose invoice edit or delete methods', () => {
    expect(Reflect.get(service, 'update')).toBeUndefined();
    expect(Reflect.get(service, 'remove')).toBeUndefined();
  });

  it('paginates invoices and searches by outlet name', async () => {
    const invoices = [{ id_invoice: 90 }];
    prisma.invoiceOutlet.findMany.mockResolvedValue(invoices);
    prisma.invoiceOutlet.count.mockResolvedValue(11);

    const result = await service.findAll({
      page: 2,
      limit: 5,
      search: 'Outlet Utama',
    });

    const where = {
      outlet: {
        nama_outlet: {
          contains: 'Outlet Utama',
          mode: 'insensitive',
        },
      },
    };
    expect(prisma.invoiceOutlet.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where,
        skip: 5,
        take: 5,
        orderBy: { id_invoice: 'desc' },
        include: expect.objectContaining({
          outlet: true,
          rencanaKanvas: true,
          detailInvoice: expect.any(Object),
        }),
      }),
    );
    expect(prisma.invoiceOutlet.count).toHaveBeenCalledWith({ where });
    expect(result).toEqual({
      items: invoices,
      meta: { page: 2, limit: 5, total: 11, totalPages: 3 },
    });
  });

  it('returns the default first-page result without a search filter', async () => {
    await service.findAll({ page: 1, limit: 10 });

    expect(prisma.invoiceOutlet.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {},
        skip: 0,
        take: 10,
      }),
    );
    expect(prisma.invoiceOutlet.count).toHaveBeenCalledWith({ where: {} });
  });

  it('stores the idempotency key with a newly created invoice', async () => {
    const idempotencyKey = 'invoice-request-1';

    await service.create(createDto('TUNAI'), idempotencyKey);

    expect(tx.invoiceOutlet.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          idempotency_key: idempotencyKey,
        }),
      }),
    );
    expect(prisma.invoiceOutlet.findUnique).toHaveBeenCalledWith({
      where: { idempotency_key: idempotencyKey },
      include: {
        outlet: true,
        rencanaKanvas: true,
        detailInvoice: {
          include: {
            produk: true,
            batch: true,
          },
        },
      },
    });
  });

  it('returns an existing invoice for a previously processed key', async () => {
    const idempotencyKey = 'invoice-request-1';
    const existing = { id_invoice: 91 };
    prisma.invoiceOutlet.findUnique.mockResolvedValue(existing);

    await expect(
      service.create(createDto('TUNAI'), idempotencyKey),
    ).resolves.toBe(existing);

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('returns the existing invoice when concurrent creation hits a unique conflict', async () => {
    const idempotencyKey = 'invoice-request-1';
    const existing = { id_invoice: 91 };
    const uniqueConflict = new Prisma.PrismaClientKnownRequestError(
      'Unique constraint failed',
      { code: 'P2002', clientVersion: 'test' },
    );
    prisma.invoiceOutlet.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(existing);
    tx.invoiceOutlet.create.mockRejectedValueOnce(uniqueConflict);

    await expect(
      service.create(createDto('TUNAI'), idempotencyKey),
    ).resolves.toBe(existing);

    expect(prisma.invoiceOutlet.findUnique).toHaveBeenCalledTimes(2);
    expect(tx.stokSales.updateMany).not.toHaveBeenCalled();
    expect(tx.mutasiStokSales.create).not.toHaveBeenCalled();
  });

  it.each(['TUNAI', 'KREDIT', 'SAMPLE'] as const)(
    'reduces StokSales and records KELUAR for %s invoices',
    async (status) => {
      await service.create(createDto(status));

      expect(tx.stokSales.updateMany).toHaveBeenCalledWith({
        where: {
          id_rencana: 12,
          id_batch: 31,
          kondisi: 'NORMAL',
          stok: { gte: 2 },
        },
        data: { stok: { decrement: 2 } },
      });
      expect(tx.mutasiStokSales.create).toHaveBeenCalledWith({
        data: {
          id_rencana: 12,
          id_batch: 31,
          kondisi: 'NORMAL',
          jenis: 'KELUAR',
          qty: 2,
          id_detail_invoice: 700,
          idempotency_key: 'invoice-detail:700',
          keterangan: 'Invoice Outlet #90',
        },
      });
    },
  );

  it('records each detail against its own plan, batch, and quantity', async () => {
    await service.create(
      createDto('TUNAI', [
        { id_produk: 3, id_batch: 31, qty: 2, harga: 50 },
        { id_produk: 4, id_batch: 32, qty: 5, harga: 25 },
      ]),
    );

    expect(tx.stokSales.updateMany).toHaveBeenNthCalledWith(1, {
      where: {
        id_rencana: 12,
        id_batch: 31,
        kondisi: 'NORMAL',
        stok: { gte: 2 },
      },
      data: { stok: { decrement: 2 } },
    });
    expect(tx.stokSales.updateMany).toHaveBeenNthCalledWith(2, {
      where: {
        id_rencana: 12,
        id_batch: 32,
        kondisi: 'NORMAL',
        stok: { gte: 5 },
      },
      data: { stok: { decrement: 5 } },
    });
    expect(tx.mutasiStokSales.create).toHaveBeenNthCalledWith(2, {
      data: expect.objectContaining({
        id_rencana: 12,
        id_batch: 32,
        qty: 5,
        id_detail_invoice: 701,
        idempotency_key: 'invoice-detail:701',
      }),
    });
  });

  it('rejects when StokSales is insufficient within the transaction', async () => {
    tx.stokSales.updateMany.mockResolvedValue({ count: 0 });

    await expect(service.create(createDto('KREDIT'))).rejects.toBeInstanceOf(
      BadRequestException,
    );

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.invoiceOutlet.create).toHaveBeenCalledTimes(1);
    expect(tx.mutasiStokSales.create).not.toHaveBeenCalled();
  });

  it('propagates mutation failures from the transaction', async () => {
    const failure = new Error('mutation write failed');
    tx.mutasiStokSales.create.mockRejectedValue(failure);

    await expect(service.create(createDto('SAMPLE'))).rejects.toBe(failure);

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.stokSales.updateMany).toHaveBeenCalledTimes(1);
  });

  it('rejects a missing plan before creating the invoice', async () => {
    tx.rencanaKanvas.findUnique.mockResolvedValue(null);

    await expect(service.create(createDto('TUNAI'))).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(tx.invoiceOutlet.create).not.toHaveBeenCalled();
  });

  it('rejects a batch that does not belong to the requested product', async () => {
    tx.batchProduk.findMany.mockResolvedValue([
      { id_batch: 31, id_produk: 99 },
    ]);

    await expect(service.create(createDto('TUNAI'))).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(tx.invoiceOutlet.create).not.toHaveBeenCalled();
  });
});
