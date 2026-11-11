import { BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PembayaranInvoiceService } from './pembayaran-invoice.service';

describe('PembayaranInvoiceService', () => {
  let service: PembayaranInvoiceService;
  const prisma = {
    invoiceOutlet: { findUnique: jest.fn() },
    pembayaranInvoice: {
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    service = new PembayaranInvoiceService(
      prisma as unknown as PrismaService,
    );
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('rejects creating payment for a SAMPLE invoice', async () => {
    prisma.invoiceOutlet.findUnique.mockResolvedValue({
      id_invoice: 5,
      status: 'SAMPLE',
    });

    await expect(
      service.create({
        id_invoice: 5,
        tanggal: '2026-11-09',
        jumlah: 100,
        metode: 'CASH',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.pembayaranInvoice.create).not.toHaveBeenCalled();
  });

  it('rejects changing payment to a SAMPLE invoice', async () => {
    prisma.pembayaranInvoice.findUnique.mockResolvedValue({
      id_pembayaran: 20,
      id_invoice: 5,
    });
    prisma.invoiceOutlet.findUnique.mockResolvedValue({
      id_invoice: 5,
      status: 'SAMPLE',
    });

    await expect(
      service.update(20, { id_invoice: 5 }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.pembayaranInvoice.update).not.toHaveBeenCalled();
  });

  it('rejects updating payment fields when its existing invoice is SAMPLE', async () => {
    prisma.pembayaranInvoice.findUnique.mockResolvedValue({
      id_pembayaran: 20,
      id_invoice: 5,
    });
    prisma.invoiceOutlet.findUnique.mockResolvedValue({
      id_invoice: 5,
      status: 'SAMPLE',
    });

    await expect(
      service.update(20, { jumlah: 50 }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.invoiceOutlet.findUnique).toHaveBeenCalledWith({
      where: { id_invoice: 5 },
    });
    expect(prisma.pembayaranInvoice.update).not.toHaveBeenCalled();
  });
});
