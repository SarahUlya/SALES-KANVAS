import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { InvoiceService } from './invoice.service';

describe('InvoiceService', () => {
  let service: InvoiceService;
  const tx = {
    rencanaKanvas: { findUnique: jest.fn() },
    outlet: { findUnique: jest.fn() },
    batchProduk: { findMany: jest.fn() },
    produkHarga: { findMany: jest.fn() },
    invoiceOutlet: { create: jest.fn(), findUnique: jest.fn() },
    pembayaranInvoice: { create: jest.fn() },
    kartuPiutangOutlet: { create: jest.fn() },
    stokSales: { updateMany: jest.fn() },
    mutasiStokSales: {
      create: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
    },
    $queryRaw: jest.fn().mockResolvedValue([{ id_rencana: 12 }]),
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
    status: 'TUNAI' | 'KREDIT',
    details: Array<{
      id_produk: number;
      id_batch: number;
      qty: number;
      harga?: number;
    }> = [{ id_produk: 3, id_batch: 31, qty: 2, harga: 50 }],
    jenis_transaksi: 'TUNAI' | 'KREDIT' | 'SAMPLE' = status,
  ) => ({
    id_outlet: 8,
    id_rencana: 12,
    tanggal: '2026-11-09',
    status,
    jenis_transaksi,
    detailInvoice: details,
  });
  const persistedInvoice = (status: 'TUNAI' | 'KREDIT') => ({
    id_invoice: 91,
    id_outlet: 8,
    id_rencana: 12,
    tanggal: new Date('2026-11-09'),
    status,
    total: new Prisma.Decimal(160),
    outlet: {},
    rencanaKanvas: {},
    detailInvoice: [
      {
        id_detail_invoice: 1,
        id_produk: 3,
        id_batch: 31,
        qty: 2,
        produk: {},
        batch: {},
      },
    ],
  });
  let nextIdempotencyKey = 0;
  const createInvoice = (dto: ReturnType<typeof createDto>) =>
    service.create(dto, `invoice-test-${++nextIdempotencyKey}`);

  beforeEach(() => {
    jest.clearAllMocks();
    nextIdempotencyKey = 0;
    tx.rencanaKanvas.findUnique.mockResolvedValue({
      id_rencana: 12,
      status: 'KOMPLIT',
    });
    tx.outlet.findUnique.mockResolvedValue({
      id_outlet: 8,
      id_tipe_harga: 1,
      tipeHarga: { is_active: true },
    });
    tx.batchProduk.findMany.mockResolvedValue([
      { id_batch: 31, id_produk: 3 },
      { id_batch: 32, id_produk: 4 },
      { id_batch: 33, id_produk: 3 },
    ]);
    tx.produkHarga.findMany.mockResolvedValue([
      { id_produk: 3, harga: new Prisma.Decimal(80) },
      { id_produk: 4, harga: new Prisma.Decimal(30) },
    ]);
    tx.invoiceOutlet.create.mockImplementation(({ data }) =>
      Promise.resolve({
        id_invoice: 90,
        id_outlet: data.id_outlet,
        id_rencana: data.id_rencana,
        tanggal: data.tanggal,
        status: data.status,
        total: data.total,
        outlet: {},
        rencanaKanvas: {},
        detailInvoice: data.detailInvoice.create.map(
          (
            detail: {
              id_produk: number;
              id_batch: number;
              qty: number;
              harga: Prisma.Decimal;
              subtotal: Prisma.Decimal;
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
    tx.pembayaranInvoice.create.mockResolvedValue({
      id_pembayaran: 501,
      id_invoice: 90,
      tanggal: new Date('2026-11-09'),
      jumlah: new Prisma.Decimal(160),
      metode: 'CASH',
    });
    tx.kartuPiutangOutlet.create.mockResolvedValue({});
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
    const invoices = [{
      id_invoice: 90,
      outlet: { id_outlet: 8, id_tipe_harga: 1 },
      detailInvoice: [
        { id_produk: 3, harga: new Prisma.Decimal(80), subtotal: new Prisma.Decimal(160) },
      ],
    }];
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

  it('returns a historical snapshot without rereading the current price or type status', async () => {
    const invoice = {
      id_invoice: 91,
      outlet: { id_outlet: 8, id_tipe_harga: 1 },
      detailInvoice: [
        {
          id_detail_invoice: 1,
          id_produk: 3,
          id_batch: 31,
          qty: 2,
          harga: new Prisma.Decimal(80),
          subtotal: new Prisma.Decimal(160),
          produk: {},
          batch: {},
        },
      ],
    };
    prisma.invoiceOutlet.findUnique.mockResolvedValue(invoice);
    tx.outlet.findUnique.mockResolvedValue({
      id_outlet: 8,
      id_tipe_harga: 1,
      tipeHarga: { is_active: false },
    });
    tx.produkHarga.findMany.mockResolvedValue([
      { id_produk: 3, harga: new Prisma.Decimal(999) },
    ]);

    await expect(service.findOne(91)).resolves.toBe(invoice);

    expect(prisma.invoiceOutlet.findUnique).toHaveBeenCalledWith({
      where: { id_invoice: 91 },
      include: {
        outlet: true,
        rencanaKanvas: true,
        detailInvoice: {
          include: { produk: true, batch: true },
        },
      },
    });
    expect(invoice.detailInvoice[0].harga.toString()).toBe('80');
    expect(invoice.detailInvoice[0].subtotal.toString()).toBe('160');
    expect(tx.outlet.findUnique).not.toHaveBeenCalled();
    expect(tx.produkHarga.findMany).not.toHaveBeenCalled();
  });

  it('creates an invoice for a KOMPLIT Plan and outlet with an active price type', async () => {
    await createInvoice(createDto('TUNAI'));

    expect(tx.rencanaKanvas.findUnique).toHaveBeenCalledWith({
      where: { id_rencana: 12 },
      select: { id_rencana: true, status: true },
    });
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.rencanaKanvas.findUnique.mock.invocationCallOrder[0],
    );
    expect(tx.outlet.findUnique).toHaveBeenCalledWith({
      where: { id_outlet: 8 },
      select: {
        id_outlet: true,
        id_tipe_harga: true,
        tipeHarga: { select: { is_active: true } },
      },
    });
    expect(tx.invoiceOutlet.create).toHaveBeenCalled();
  });

  it.each(['DISETUJUI', 'DRAFT'] as const)(
    'rejects a new invoice when the Plan is %s',
    async (status) => {
      tx.rencanaKanvas.findUnique.mockResolvedValue({
        id_rencana: 12,
        status,
      });

      await expect(createInvoice(createDto('TUNAI'))).rejects.toBeInstanceOf(
        BadRequestException,
      );

      expect(tx.invoiceOutlet.create).not.toHaveBeenCalled();
      expect(tx.stokSales.updateMany).not.toHaveBeenCalled();
      expect(tx.mutasiStokSales.create).not.toHaveBeenCalled();
    },
  );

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
          orderBy: { id_detail_invoice: 'asc' },
          include: {
            produk: true,
            batch: true,
          },
        },
      },
    });
  });

  it.each(['TUNAI', 'KREDIT'] as const)(
    'replays a previously processed %s invoice without duplicate payment or receivable',
    async (status) => {
      const idempotencyKey = 'invoice-request-1';
      const existing = persistedInvoice(status);
      prisma.invoiceOutlet.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(existing);

      await service.create(createDto(status), idempotencyKey);
      tx.rencanaKanvas.findUnique.mockResolvedValue({
        id_rencana: 12,
        status: 'DRAFT',
      });
      await expect(
        service.create(createDto(status), idempotencyKey),
      ).resolves.toEqual(existing);

      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(tx.invoiceOutlet.create).toHaveBeenCalledTimes(1);
      expect(tx.produkHarga.findMany).toHaveBeenCalledTimes(1);
      expect(tx.pembayaranInvoice.create).toHaveBeenCalledTimes(
        status === 'TUNAI' ? 1 : 0,
      );
      expect(tx.kartuPiutangOutlet.create).toHaveBeenCalledTimes(
        status === 'KREDIT' ? 1 : 0,
      );
      expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    },
  );

  it('returns 409 when an idempotency key is reused with a different payload', async () => {
    prisma.invoiceOutlet.findUnique.mockResolvedValue(
      persistedInvoice('TUNAI'),
    );

    await expect(
      service.create(
        createDto('TUNAI', [{ id_produk: 3, id_batch: 31, qty: 3 }]),
        'invoice-request-conflict',
      ),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(tx.pembayaranInvoice.create).not.toHaveBeenCalled();
    expect(tx.kartuPiutangOutlet.create).not.toHaveBeenCalled();
  });

  it('returns the existing invoice when concurrent creation hits a unique conflict', async () => {
    const idempotencyKey = 'invoice-request-1';
    const existing = persistedInvoice('TUNAI');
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
    expect(tx.pembayaranInvoice.create).not.toHaveBeenCalled();
  });

  it('rejects concurrent reuse of a key when the winning payload differs', async () => {
    const uniqueConflict = new Prisma.PrismaClientKnownRequestError(
      'Unique constraint failed',
      { code: 'P2002', clientVersion: 'test' },
    );
    prisma.invoiceOutlet.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(persistedInvoice('KREDIT'));
    tx.invoiceOutlet.create.mockRejectedValueOnce(uniqueConflict);

    await expect(
      service.create(createDto('TUNAI'), 'invoice-race-conflict'),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(prisma.invoiceOutlet.findUnique).toHaveBeenCalledTimes(2);
    expect(tx.pembayaranInvoice.create).not.toHaveBeenCalled();
    expect(tx.kartuPiutangOutlet.create).not.toHaveBeenCalled();
  });

  it.each(['TUNAI', 'KREDIT'] as const)(
    'reduces StokSales and records KELUAR for %s invoices',
    async (status) => {
      await createInvoice(createDto(status));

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
    await createInvoice(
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

  it('uses master prices instead of request prices for detail snapshots and total', async () => {
    await createInvoice(
      createDto('TUNAI', [
        { id_produk: 3, id_batch: 31, qty: 2, harga: 1 },
        { id_produk: 4, id_batch: 32, qty: 5, harga: 9999 },
      ]),
    );

    expect(tx.produkHarga.findMany).toHaveBeenCalledWith({
      where: {
        id_tipe_harga: 1,
        id_produk: { in: [3, 4] },
      },
      select: { id_produk: true, harga: true },
    });
    const invoiceData = tx.invoiceOutlet.create.mock.calls[0][0].data;
    expect(invoiceData.total.toString()).toBe('310');
    expect(invoiceData.detailInvoice.create.map(
      (detail: { harga: Prisma.Decimal; subtotal: Prisma.Decimal }) => ({
        harga: detail.harga.toString(),
        subtotal: detail.subtotal.toString(),
      }),
    )).toEqual([
      { harga: '80', subtotal: '160' },
      { harga: '30', subtotal: '150' },
    ]);
  });

  it('calculates repeated product details using the same master price', async () => {
    await createInvoice(
      createDto('TUNAI', [
        { id_produk: 3, id_batch: 31, qty: 2 },
        { id_produk: 3, id_batch: 33, qty: 3 },
      ]),
    );

    expect(tx.produkHarga.findMany).toHaveBeenCalledWith({
      where: {
        id_tipe_harga: 1,
        id_produk: { in: [3] },
      },
      select: { id_produk: true, harga: true },
    });
    const invoiceData = tx.invoiceOutlet.create.mock.calls[0][0].data;
    expect(invoiceData.total.toString()).toBe('400');
    expect(invoiceData.detailInvoice.create.map(
      (detail: { harga: Prisma.Decimal; subtotal: Prisma.Decimal }) =>
        detail.subtotal.toString(),
    )).toEqual(['160', '240']);
  });

  it.each([
    ['TUNAI', false],
    ['KREDIT', true],
  ] as const)(
    'creates an initial receivable only for %s invoices',
    async (status, createsReceivable) => {
      await createInvoice(createDto(status));

      if (createsReceivable) {
        expect(tx.kartuPiutangOutlet.create).toHaveBeenCalledWith({
          data: {
            id_outlet: 8,
            id_invoice: 90,
            tanggal: new Date('2026-11-09'),
            debit: new Prisma.Decimal(160),
            kredit: 0,
            sumber: 'INVOICE_AWAL',
            keterangan: 'Piutang dari Invoice Outlet #90',
          },
        });
        expect(tx.pembayaranInvoice.create).not.toHaveBeenCalled();
      } else {
        expect(tx.kartuPiutangOutlet.create).not.toHaveBeenCalled();
        expect(tx.pembayaranInvoice.create).toHaveBeenCalledWith({
          data: {
            id_invoice: 90,
            tanggal: new Date('2026-11-09'),
            jumlah: new Prisma.Decimal(160),
            metode: 'CASH',
          },
          include: { invoice: true },
        });
      }
    },
  );

  it('creates a full CASH payment dated on the invoice date for TUNAI invoices', async () => {
    await createInvoice(createDto('TUNAI'));

    expect(tx.pembayaranInvoice.create).toHaveBeenCalledWith({
      data: {
        id_invoice: 90,
        tanggal: new Date('2026-11-09'),
        jumlah: new Prisma.Decimal(160),
        metode: 'CASH',
      },
      include: { invoice: true },
    });
    expect(tx.kartuPiutangOutlet.create).not.toHaveBeenCalled();
  });

  it('rolls back invoice creation when automatic payment creation fails', async () => {
    const failure = new Error('payment creation failed');
    tx.pembayaranInvoice.create.mockRejectedValue(failure);

    await expect(createInvoice(createDto('TUNAI'))).rejects.toBe(failure);

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.invoiceOutlet.create).toHaveBeenCalledTimes(1);
    expect(tx.stokSales.updateMany).toHaveBeenCalledTimes(1);
    expect(tx.mutasiStokSales.create).toHaveBeenCalledTimes(1);
    expect(tx.kartuPiutangOutlet.create).not.toHaveBeenCalled();
  });

  it('uses status rather than the legacy transaction type when storing invoice classification', async () => {
    await createInvoice(createDto('KREDIT', undefined, 'SAMPLE'));

    expect(tx.invoiceOutlet.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'KREDIT',
          jenis_transaksi: 'KREDIT',
        }),
      }),
    );
    expect(tx.kartuPiutangOutlet.create).toHaveBeenCalled();
  });

  it('rejects an outlet without a price type before creating an invoice', async () => {
    tx.outlet.findUnique.mockResolvedValue({
      id_outlet: 8,
      id_tipe_harga: null,
      tipeHarga: null,
    });

    await expect(createInvoice(createDto('TUNAI'))).rejects.toThrow(
      'Outlet 8 belum memiliki tipe harga',
    );

    expect(tx.produkHarga.findMany).not.toHaveBeenCalled();
    expect(tx.invoiceOutlet.create).not.toHaveBeenCalled();
    expect(tx.stokSales.updateMany).not.toHaveBeenCalled();
    expect(tx.mutasiStokSales.create).not.toHaveBeenCalled();
  });

  it('rejects an outlet with an inactive price type before creating an invoice', async () => {
    tx.outlet.findUnique.mockResolvedValue({
      id_outlet: 8,
      id_tipe_harga: 1,
      tipeHarga: { is_active: false },
    });

    await expect(createInvoice(createDto('TUNAI'))).rejects.toThrow(
      'Tipe Harga 1 pada Outlet 8 tidak aktif',
    );

    expect(tx.produkHarga.findMany).not.toHaveBeenCalled();
    expect(tx.invoiceOutlet.create).not.toHaveBeenCalled();
    expect(tx.stokSales.updateMany).not.toHaveBeenCalled();
    expect(tx.mutasiStokSales.create).not.toHaveBeenCalled();
  });

  it('rejects when a product has no master price before creating invoice or stock mutations', async () => {
    tx.produkHarga.findMany.mockResolvedValue([
      { id_produk: 4, harga: new Prisma.Decimal(30) },
    ]);

    await expect(createInvoice(createDto('KREDIT'))).rejects.toThrow(
      'Harga untuk produk 3 pada tipe harga 1 tidak tersedia',
    );

    expect(tx.invoiceOutlet.create).not.toHaveBeenCalled();
    expect(tx.stokSales.updateMany).not.toHaveBeenCalled();
    expect(tx.mutasiStokSales.create).not.toHaveBeenCalled();
  });

  it('rejects when StokSales is insufficient within the transaction', async () => {
    tx.stokSales.updateMany.mockResolvedValue({ count: 0 });

    await expect(createInvoice(createDto('KREDIT'))).rejects.toBeInstanceOf(
      BadRequestException,
    );

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.invoiceOutlet.create).toHaveBeenCalledTimes(1);
    expect(tx.mutasiStokSales.create).not.toHaveBeenCalled();
  });

  it('propagates mutation failures from the transaction', async () => {
    const failure = new Error('mutation write failed');
    tx.mutasiStokSales.create.mockRejectedValue(failure);

    await expect(createInvoice(createDto('TUNAI'))).rejects.toBe(failure);

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.stokSales.updateMany).toHaveBeenCalledTimes(1);
  });

  it('rejects a missing plan before creating the invoice', async () => {
    tx.rencanaKanvas.findUnique.mockResolvedValue(null);

    await expect(createInvoice(createDto('TUNAI'))).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(tx.invoiceOutlet.create).not.toHaveBeenCalled();
  });

  it('rejects a batch that does not belong to the requested product', async () => {
    tx.batchProduk.findMany.mockResolvedValue([
      { id_batch: 31, id_produk: 99 },
    ]);

    await expect(createInvoice(createDto('TUNAI'))).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(tx.invoiceOutlet.create).not.toHaveBeenCalled();
  });

  describe('cancelStockInTransaction', () => {
    beforeEach(() => {
      tx.invoiceOutlet.findUnique.mockResolvedValue({
        id_invoice: 91,
        id_rencana: 12,
        detailInvoice: [
          {
            id_detail_invoice: 1,
            id_batch: 31,
            qty: 2,
          },
        ],
      });
    });

    it('successfully restores stock and creates compensating MASUK mutation', async () => {
      tx.mutasiStokSales.findMany.mockResolvedValue([
        {
          id_mutasi_stok_sales: 50,
          id_rencana: 12,
          id_batch: 31,
          kondisi: 'NORMAL',
          qty: 2,
        },
      ]);
      tx.mutasiStokSales.findFirst.mockResolvedValue(null);
      tx.stokSales.updateMany.mockResolvedValue({ count: 1 });
      tx.mutasiStokSales.create.mockResolvedValue({});

      await service.cancelStockInTransaction(tx as unknown as Prisma.TransactionClient, 91);

      expect(tx.stokSales.updateMany).toHaveBeenCalledWith({
        where: { id_rencana: 12, id_batch: 31, kondisi: 'NORMAL' },
        data: { stok: { increment: 2 } },
      });
      expect(tx.mutasiStokSales.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            jenis: 'MASUK',
            qty: 2,
            reversal_of_id: 50,
          }),
        }),
      );
    });

    it('rejects when source KELUAR mutation is missing', async () => {
      tx.mutasiStokSales.findMany.mockResolvedValue([]);

      await expect(
        service.cancelStockInTransaction(tx as unknown as Prisma.TransactionClient, 91),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects when multiple source KELUAR mutations exist', async () => {
      tx.mutasiStokSales.findMany.mockResolvedValue([
        { id_mutasi_stok_sales: 50, id_rencana: 12, id_batch: 31, kondisi: 'NORMAL', qty: 2 },
        { id_mutasi_stok_sales: 51, id_rencana: 12, id_batch: 31, kondisi: 'NORMAL', qty: 2 },
      ]);

      await expect(
        service.cancelStockInTransaction(tx as unknown as Prisma.TransactionClient, 91),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects double reversal when source mutation is already reversed', async () => {
      tx.mutasiStokSales.findMany.mockResolvedValue([
        {
          id_mutasi_stok_sales: 50,
          id_rencana: 12,
          id_batch: 31,
          kondisi: 'NORMAL',
          qty: 2,
        },
      ]);
      tx.mutasiStokSales.findFirst.mockResolvedValue({ id_mutasi_stok_sales: 99 });

      await expect(
        service.cancelStockInTransaction(tx as unknown as Prisma.TransactionClient, 91),
      ).rejects.toThrow(BadRequestException);
    });

    it('fails and rolls back when stock recovery updateMany count is not 1', async () => {
      tx.mutasiStokSales.findMany.mockResolvedValue([
        {
          id_mutasi_stok_sales: 50,
          id_rencana: 12,
          id_batch: 31,
          kondisi: 'NORMAL',
          qty: 2,
        },
      ]);
      tx.mutasiStokSales.findFirst.mockResolvedValue(null);
      tx.stokSales.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        service.cancelStockInTransaction(tx as unknown as Prisma.TransactionClient, 91),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
