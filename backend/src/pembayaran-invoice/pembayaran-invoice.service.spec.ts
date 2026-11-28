
import { BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PembayaranInvoiceService } from './pembayaran-invoice.service';

describe('PembayaranInvoiceService', () => {
  let service: PembayaranInvoiceService;

  const tx = {
    invoiceOutlet: {
      findUnique: jest.fn(),
    },
    pembayaranInvoice: {
      aggregate: jest.fn(),
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    kartuPiutangOutlet: {
      create: jest.fn(),
    },
  };

  const prisma = {
    $transaction: jest.fn(),
    invoiceOutlet: { findUnique: jest.fn() },
    pembayaranInvoice: {
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  };

  const invoice = {
    id_invoice: 5,
    id_outlet: 10,
    status: 'KREDIT',
    total: 100,
    tanggal: new Date('2026-11-09'),
  };

  beforeEach(() => {
    jest.clearAllMocks();

    prisma.$transaction.mockImplementation(
      (callback: (transaction: typeof tx) => Promise<unknown>) =>
        callback(tx),
    );

    service = new PembayaranInvoiceService(
      prisma as unknown as PrismaService,
    );
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('creates a partial payment and its receivable credit', async () => {
    tx.invoiceOutlet.findUnique.mockResolvedValue(invoice);
    tx.pembayaranInvoice.aggregate.mockResolvedValue({
      _sum: { jumlah: 30 },
    });
    tx.pembayaranInvoice.create.mockResolvedValue({
      id_pembayaran: 101,
      id_invoice: 5,
      jumlah: 40,
      tanggal: new Date('2026-11-10'),
      invoice,
    });

    await service.create({
      id_invoice: 5,
      tanggal: '2026-11-10',
      jumlah: 40,
      metode: 'CASH',
    });

    expect(tx.pembayaranInvoice.create).toHaveBeenCalled();
    expect(tx.kartuPiutangOutlet.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        id_outlet: 10,
        id_invoice: 5,
        id_pembayaran: 101,
        debit: 0,
        kredit: 40,
      }),
    });
  });

  it('allows payment that exactly settles the remaining invoice balance', async () => {
    tx.invoiceOutlet.findUnique.mockResolvedValue(invoice);
    tx.pembayaranInvoice.aggregate.mockResolvedValue({
      _sum: { jumlah: 60 },
    });
    tx.pembayaranInvoice.create.mockResolvedValue({
      id_pembayaran: 102,
      id_invoice: 5,
      jumlah: 40,
      tanggal: new Date('2026-11-10'),
    });

    await expect(
      service.create({
        id_invoice: 5,
        tanggal: '2026-11-10',
        jumlah: 40,
        metode: 'TRANSFER',
      }),
    ).resolves.toBeDefined();

    expect(tx.kartuPiutangOutlet.create).toHaveBeenCalled();
  });

  it('rejects payment exceeding the remaining invoice balance', async () => {
    tx.invoiceOutlet.findUnique.mockResolvedValue(invoice);
    tx.pembayaranInvoice.aggregate.mockResolvedValue({
      _sum: { jumlah: 70 },
    });

    await expect(
      service.create({
        id_invoice: 5,
        tanggal: '2026-11-10',
        jumlah: 40,
        metode: 'CASH',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(tx.pembayaranInvoice.create).not.toHaveBeenCalled();
    expect(tx.kartuPiutangOutlet.create).not.toHaveBeenCalled();
  });

  it.each(['TUNAI', 'SAMPLE'])(
    'rejects payment for a %s invoice',
    async (status) => {
      tx.invoiceOutlet.findUnique.mockResolvedValue({
        ...invoice,
        status,
      });

      await expect(
        service.create({
          id_invoice: 5,
          tanggal: '2026-11-10',
          jumlah: 40,
          metode: 'CASH',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(tx.pembayaranInvoice.create).not.toHaveBeenCalled();
      expect(tx.kartuPiutangOutlet.create).not.toHaveBeenCalled();
    },
  );

  it('rejects payment when invoice does not exist', async () => {
    tx.invoiceOutlet.findUnique.mockResolvedValue(null);

    await expect(
      service.create({
        id_invoice: 999,
        tanggal: '2026-11-10',
        jumlah: 40,
        metode: 'CASH',
      }),
    ).rejects.toThrow('Invoice tidak ditemukan');
  });

  it('propagates receivable creation failure', async () => {
    tx.invoiceOutlet.findUnique.mockResolvedValue(invoice);
    tx.pembayaranInvoice.aggregate.mockResolvedValue({
      _sum: { jumlah: 0 },
    });
    tx.pembayaranInvoice.create.mockResolvedValue({
      id_pembayaran: 103,
      id_invoice: 5,
      jumlah: 40,
      tanggal: new Date('2026-11-10'),
    });
    tx.kartuPiutangOutlet.create.mockRejectedValue(
      new Error('Receivable creation failed'),
    );

    await expect(
      service.create({
        id_invoice: 5,
        tanggal: '2026-11-10',
        jumlah: 40,
        metode: 'CASH',
      }),
    ).rejects.toThrow('Receivable creation failed');
  });


  it('rejects changing payment to a SAMPLE invoice', async () => {
    tx.pembayaranInvoice.findUnique.mockResolvedValue({
      id_pembayaran: 20,
      id_invoice: 5,
      jumlah: 50,
      tanggal: new Date('2026-11-09'),
      invoice: {
        id_invoice: 5,
        status: 'KREDIT',
      },
      kartuPiutang: null,
    });

    tx.invoiceOutlet.findUnique.mockResolvedValue({
      id_invoice: 5,
      id_outlet: 10,
      status: 'SAMPLE',
      total: 100,
    });

    await expect(
      service.update(20, { id_invoice: 5 }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(tx.pembayaranInvoice.update).not.toHaveBeenCalled();
  });

  it('rejects updating payment fields when its existing invoice is SAMPLE', async () => {
    tx.pembayaranInvoice.findUnique.mockResolvedValue({
      id_pembayaran: 20,
      id_invoice: 5,
      jumlah: 50,
      tanggal: new Date('2026-11-09'),
      invoice: {
        id_invoice: 5,
        status: 'SAMPLE',
      },
      kartuPiutang: null,
    });

    tx.invoiceOutlet.findUnique.mockResolvedValue({
      id_invoice: 5,
      id_outlet: 10,
      status: 'SAMPLE',
      total: 100,
    });

    await expect(
      service.update(20, { jumlah: 50 }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(tx.pembayaranInvoice.update).not.toHaveBeenCalled();
  });

});
