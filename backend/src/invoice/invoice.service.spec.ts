import { BadRequestException, NotFoundException } from '@nestjs/common';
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
    service = new InvoiceService(prisma as unknown as PrismaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('does not expose invoice edit or delete methods', () => {
    expect(Reflect.get(service, 'update')).toBeUndefined();
    expect(Reflect.get(service, 'remove')).toBeUndefined();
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
