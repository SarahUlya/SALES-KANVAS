
import {
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PembayaranInvoiceService } from './pembayaran-invoice.service';

describe('PembayaranInvoiceService', () => {
  let service: PembayaranInvoiceService;

  const tx = {
    invoiceOutlet: {
      findUnique: jest.fn(),
    },
    rencanaKanvas: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
    },
    $queryRaw: jest.fn(),
    pembayaranInvoice: {
      aggregate: jest.fn(),
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    pembayaranInvoiceIdempotencyReceipt: {
      create: jest.fn(),
      update: jest.fn(),
    },
    kartuPiutangOutlet: {
      create: jest.fn(),
      deleteMany: jest.fn(),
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
    pembayaranInvoiceIdempotencyReceipt: {
      findUnique: jest.fn(),
    },
  };

  const invoice = {
    id_invoice: 5,
    id_rencana: 15,
    id_outlet: 10,
    status: 'KREDIT',
    total: 100,
    tanggal: new Date('2026-11-09'),
  };

  beforeEach(() => {
    jest.resetAllMocks();

    tx.$queryRaw.mockImplementation(
      async (_query: TemplateStringsArray, idRencana: number) => [
        { id_rencana: idRencana },
      ],
    );
    prisma.$transaction.mockImplementation(
      (callback: (transaction: typeof tx) => Promise<unknown>) =>
        callback(tx),
    );
    prisma.pembayaranInvoiceIdempotencyReceipt.findUnique.mockResolvedValue(
      null,
    );
    tx.pembayaranInvoiceIdempotencyReceipt.create.mockResolvedValue({});
    tx.pembayaranInvoiceIdempotencyReceipt.update.mockImplementation(
      ({ data }: { data: { response_snapshot: unknown } }) => ({
        response_snapshot: data.response_snapshot,
      }),
    );
    tx.kartuPiutangOutlet.create.mockResolvedValue({});
    tx.rencanaKanvas.findUnique.mockResolvedValue({
      id_rencana: 15,
      status: 'KOMPLIT',
    });
    tx.rencanaKanvas.findMany.mockResolvedValue([
      { id_rencana: 15, status: 'KOMPLIT' },
      { id_rencana: 12, status: 'KOMPLIT' },
    ]);

    service = new PembayaranInvoiceService(
      prisma as unknown as PrismaService,
    );
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('creates a partial payment and its receivable credit', async () => {
    const idempotencyKey = 'payment-partial-1';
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
    }, idempotencyKey);

    expect(tx.invoiceOutlet.findUnique.mock.invocationCallOrder[0]).toBeLessThan(
      tx.$queryRaw.mock.invocationCallOrder[0],
    );
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.pembayaranInvoice.aggregate.mock.invocationCallOrder[0],
    );
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.pembayaranInvoice.create.mock.invocationCallOrder[0],
    );
    expect(tx.$queryRaw.mock.calls[0][1]).toBe(15);
    expect(tx.pembayaranInvoice.create).toHaveBeenCalled();
    expect(tx.pembayaranInvoiceIdempotencyReceipt.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ idempotency_key: idempotencyKey }),
    });
    expect(tx.pembayaranInvoiceIdempotencyReceipt.update).toHaveBeenCalled();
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
      }, 'payment-settle-1'),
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
      }, 'payment-overpay-1'),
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
        }, `payment-status-${status}`),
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
      }, 'payment-missing-invoice-1'),
    ).rejects.toThrow('Invoice tidak ditemukan');
  });

  it('rejects payment for an invoice belonging to a BATAL plan', async () => {
    tx.invoiceOutlet.findUnique.mockResolvedValue(invoice);
    tx.rencanaKanvas.findUnique.mockResolvedValue({
      id_rencana: 12,
      status: 'BATAL',
    });

    await expect(
      service.create({
        id_invoice: 5,
        tanggal: '2026-11-10',
        jumlah: 40,
        metode: 'CASH',
      }, 'payment-batal-plan'),
    ).rejects.toThrow(
      'Pembayaran tidak dapat dibuat untuk Invoice dari Plan yang sudah dibatalkan',
    );

    expect(tx.pembayaranInvoice.create).not.toHaveBeenCalled();
    expect(tx.kartuPiutangOutlet.create).not.toHaveBeenCalled();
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
      }, 'payment-ledger-failure-1'),
    ).rejects.toThrow('Receivable creation failed');
    expect(
      tx.pembayaranInvoiceIdempotencyReceipt.update,
    ).not.toHaveBeenCalled();
  });

  it('returns the stored response for the same key and payload without another payment', async () => {
    const dto = {
      id_invoice: 5,
      tanggal: '2026-11-10',
      jumlah: 40,
      metode: 'CASH',
    };
    const key = 'payment-replay-1';
    tx.invoiceOutlet.findUnique.mockResolvedValue(invoice);
    tx.pembayaranInvoice.aggregate.mockResolvedValue({
      _sum: { jumlah: 0 },
    });
    const originalPayment = {
      id_pembayaran: 110,
      id_invoice: 5,
      jumlah: 40,
      tanggal: new Date('2026-11-10'),
      invoice,
    };
    tx.pembayaranInvoice.create.mockResolvedValue(originalPayment);

    await service.create(dto, key);
    const savedReceipt = tx.pembayaranInvoiceIdempotencyReceipt.create.mock
      .calls[0][0].data;
    const snapshot =
      tx.pembayaranInvoiceIdempotencyReceipt.update.mock.calls[0][0].data
        .response_snapshot;
    prisma.pembayaranInvoiceIdempotencyReceipt.findUnique.mockResolvedValue({
      ...savedReceipt,
      response_snapshot: snapshot,
    });
    tx.pembayaranInvoice.create.mockClear();
    tx.kartuPiutangOutlet.create.mockClear();

    await expect(service.create(dto, key)).resolves.toEqual(snapshot);

    expect(tx.pembayaranInvoice.create).not.toHaveBeenCalled();
    expect(tx.kartuPiutangOutlet.create).not.toHaveBeenCalled();
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
  });

  it('rejects reusing a key with a different payload', async () => {
    const key = 'payment-mismatch-1';
    const dto = {
      id_invoice: 5,
      tanggal: '2026-11-10',
      jumlah: 40,
      metode: 'CASH',
    };
    tx.invoiceOutlet.findUnique.mockResolvedValue(invoice);
    tx.pembayaranInvoice.aggregate.mockResolvedValue({
      _sum: { jumlah: 0 },
    });
    tx.pembayaranInvoice.create.mockResolvedValue({
      id_pembayaran: 111,
      id_invoice: 5,
      jumlah: 40,
      tanggal: new Date('2026-11-10'),
      invoice,
    });
    await service.create(dto, key);
    const savedReceipt = tx.pembayaranInvoiceIdempotencyReceipt.create.mock
      .calls[0][0].data;
    prisma.pembayaranInvoiceIdempotencyReceipt.findUnique.mockResolvedValue({
      ...savedReceipt,
      response_snapshot: {},
    });
    const transactionCount = prisma.$transaction.mock.calls.length;

    await expect(
      service.create({ ...dto, jumlah: 41 }, key),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(prisma.$transaction).toHaveBeenCalledTimes(transactionCount);
  });

  it('does not create a second payment when concurrent requests race on one key', async () => {
    const key = 'payment-concurrent-1';
    const dto = {
      id_invoice: 5,
      tanggal: '2026-11-10',
      jumlah: 40,
      metode: 'CASH',
    };
    const uniqueConflict = new Prisma.PrismaClientKnownRequestError(
      'Unique constraint failed',
      { code: 'P2002', clientVersion: 'test' },
    );
    let receiptCreateCalls = 0;
    let lookupCalls = 0;
    let committedReceipt: {
      fingerprint: string;
      response_snapshot: unknown;
    } | null = null;
    let resolveSecondReceiptCreate!: () => void;
    const secondReceiptCreate = new Promise<void>((resolve) => {
      resolveSecondReceiptCreate = resolve;
    });
    let resolveFirstTransaction!: () => void;
    const firstTransactionCommitted = new Promise<void>((resolve) => {
      resolveFirstTransaction = resolve;
    });

    prisma.pembayaranInvoiceIdempotencyReceipt.findUnique.mockImplementation(
      async () => {
        lookupCalls += 1;
        if (lookupCalls <= 2) return null;
        await firstTransactionCommitted;
        return committedReceipt;
      },
    );
    tx.pembayaranInvoiceIdempotencyReceipt.create.mockImplementation(
      async ({ data }: { data: { fingerprint: string } }) => {
        receiptCreateCalls += 1;
        if (receiptCreateCalls === 2) {
          resolveSecondReceiptCreate();
          throw uniqueConflict;
        }
        return data;
      },
    );
    tx.invoiceOutlet.findUnique.mockResolvedValue(invoice);
    tx.pembayaranInvoice.aggregate.mockResolvedValue({
      _sum: { jumlah: 0 },
    });
    tx.pembayaranInvoice.create.mockImplementation(async () => {
      await secondReceiptCreate;
      return {
        id_pembayaran: 112,
        id_invoice: 5,
        jumlah: 40,
        tanggal: new Date('2026-11-10'),
        invoice,
      };
    });
    tx.kartuPiutangOutlet.create.mockResolvedValue({});
    tx.pembayaranInvoiceIdempotencyReceipt.update.mockImplementation(
      async ({
        where,
        data,
      }: {
        where: { idempotency_key: string };
        data: { response_snapshot: unknown };
      }) => {
        const receiptData =
          tx.pembayaranInvoiceIdempotencyReceipt.create.mock.calls[0][0].data;
        committedReceipt = {
          fingerprint: receiptData.fingerprint,
          response_snapshot: data.response_snapshot,
        };
        expect(where.idempotency_key).toBe(key);
        return committedReceipt;
      },
    );
    prisma.$transaction.mockImplementation(
      async (callback: (transaction: typeof tx) => Promise<unknown>) => {
        const result = await callback(tx);
        resolveFirstTransaction();
        return result;
      },
    );

    const [first, second] = await Promise.all([
      service.create(dto, key),
      service.create(dto, key),
    ]);

    expect(first).toEqual(second);
    expect(tx.pembayaranInvoice.create).toHaveBeenCalledTimes(1);
    expect(tx.kartuPiutangOutlet.create).toHaveBeenCalledTimes(1);
    expect(tx.pembayaranInvoiceIdempotencyReceipt.create).toHaveBeenCalledTimes(
      2,
    );
  });

  it('retries a P2034 transaction and completes the payment once', async () => {
    const dto = {
      id_invoice: 5,
      tanggal: '2026-11-10',
      jumlah: 40,
      metode: 'CASH',
    };
    const serializationFailure = new Prisma.PrismaClientKnownRequestError(
      'Transaction failed due to a write conflict or a deadlock',
      { code: 'P2034', clientVersion: 'test' },
    );
    tx.invoiceOutlet.findUnique.mockResolvedValue(invoice);
    tx.pembayaranInvoice.aggregate.mockResolvedValue({
      _sum: { jumlah: 0 },
    });
    tx.pembayaranInvoice.create.mockResolvedValue({
      id_pembayaran: 113,
      id_invoice: 5,
      jumlah: 40,
      tanggal: new Date('2026-11-10'),
      invoice,
    });
    prisma.$transaction
      .mockRejectedValueOnce(serializationFailure)
      .mockImplementationOnce(
        (callback: (transaction: typeof tx) => Promise<unknown>) =>
          callback(tx),
      );

    await expect(
      service.create(dto, 'payment-serialization-retry-1'),
    ).resolves.toBeDefined();

    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
    expect(tx.pembayaranInvoice.create).toHaveBeenCalledTimes(1);
    expect(tx.kartuPiutangOutlet.create).toHaveBeenCalledTimes(1);
  });

  it('stops after three P2034 transaction attempts', async () => {
    const serializationFailure = new Prisma.PrismaClientKnownRequestError(
      'Transaction failed due to a write conflict or a deadlock',
      { code: 'P2034', clientVersion: 'test' },
    );
    prisma.$transaction.mockRejectedValue(serializationFailure);

    await expect(
      service.create(
        {
          id_invoice: 5,
          tanggal: '2026-11-10',
          jumlah: 40,
          metode: 'CASH',
        },
        'payment-serialization-exhausted-1',
      ),
    ).rejects.toBe(serializationFailure);

    expect(prisma.$transaction).toHaveBeenCalledTimes(3);
    expect(tx.pembayaranInvoice.create).not.toHaveBeenCalled();
    expect(tx.kartuPiutangOutlet.create).not.toHaveBeenCalled();
  });

  it('rethrows P2002 when no receipt exists for the requested key', async () => {
    const uniqueConflict = new Prisma.PrismaClientKnownRequestError(
      'Unique constraint failed',
      { code: 'P2002', clientVersion: 'test' },
    );
    prisma.$transaction.mockRejectedValueOnce(uniqueConflict);

    await expect(
      service.create(
        {
          id_invoice: 5,
          tanggal: '2026-11-10',
          jumlah: 40,
          metode: 'CASH',
        },
        'payment-unrelated-unique-conflict-1',
      ),
    ).rejects.toBe(uniqueConflict);

    expect(prisma.pembayaranInvoiceIdempotencyReceipt.findUnique).toHaveBeenCalledTimes(
      2,
    );
    expect(tx.pembayaranInvoice.create).not.toHaveBeenCalled();
    expect(tx.kartuPiutangOutlet.create).not.toHaveBeenCalled();
  });

  it('rejects P2002 replay when the matching receipt has a different fingerprint', async () => {
    const uniqueConflict = new Prisma.PrismaClientKnownRequestError(
      'Unique constraint failed',
      { code: 'P2002', clientVersion: 'test' },
    );
    prisma.pembayaranInvoiceIdempotencyReceipt.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        fingerprint: 'different-fingerprint',
        response_snapshot: { id_pembayaran: 114 },
      });
    prisma.$transaction.mockRejectedValueOnce(uniqueConflict);

    await expect(
      service.create(
        {
          id_invoice: 5,
          tanggal: '2026-11-10',
          jumlah: 40,
          metode: 'CASH',
        },
        'payment-p2002-mismatch-1',
      ),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(tx.pembayaranInvoice.create).not.toHaveBeenCalled();
    expect(tx.kartuPiutangOutlet.create).not.toHaveBeenCalled();
  });


  it('rejects changing payment to a SAMPLE invoice', async () => {
    tx.pembayaranInvoice.findUnique.mockResolvedValue({
      id_pembayaran: 20,
      id_invoice: 5,
      jumlah: 50,
      tanggal: new Date('2026-11-09'),
      invoice: {
        id_invoice: 5,
        id_rencana: 15,
        status: 'KREDIT',
      },
      kartuPiutang: null,
    });

    tx.invoiceOutlet.findUnique.mockResolvedValue({
      id_invoice: 5,
      id_rencana: 15,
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
        id_rencana: 15,
        status: 'SAMPLE',
      },
      kartuPiutang: null,
    });

    tx.invoiceOutlet.findUnique.mockResolvedValue({
      id_invoice: 5,
      id_rencana: 15,
      id_outlet: 10,
      status: 'SAMPLE',
      total: 100,
    });

    await expect(
      service.update(20, { jumlah: 50 }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(tx.pembayaranInvoice.update).not.toHaveBeenCalled();
  });

  it('locks source and destination Plans in ascending order when moving a payment across Plans', async () => {
    const sourceInvoice = {
      ...invoice,
      id_rencana: 25,
    };
    const targetInvoice = {
      ...invoice,
      id_invoice: 6,
      id_rencana: 7,
    };
    tx.pembayaranInvoice.findUnique.mockResolvedValue({
      id_pembayaran: 20,
      id_invoice: 5,
      jumlah: 50,
      tanggal: new Date('2026-11-09'),
      invoice: sourceInvoice,
      kartuPiutang: null,
    });
    tx.invoiceOutlet.findUnique.mockResolvedValue(targetInvoice);
    tx.pembayaranInvoice.aggregate.mockResolvedValue({
      _sum: { jumlah: 0 },
    });

    await service.update(20, { id_invoice: 6, jumlah: 50 });

    expect(tx.$queryRaw.mock.calls.map((call) => call[1])).toEqual([7, 25]);
    expect(tx.pembayaranInvoice.findUnique.mock.invocationCallOrder[0]).toBeLessThan(
      tx.$queryRaw.mock.invocationCallOrder[0],
    );
    expect(tx.invoiceOutlet.findUnique.mock.invocationCallOrder[0]).toBeLessThan(
      tx.$queryRaw.mock.invocationCallOrder[0],
    );
    expect(tx.$queryRaw.mock.invocationCallOrder[1]).toBeLessThan(
      tx.pembayaranInvoice.findUnique.mock.invocationCallOrder[1],
    );
    expect(tx.$queryRaw.mock.invocationCallOrder[1]).toBeLessThan(
      tx.pembayaranInvoice.update.mock.invocationCallOrder[0],
    );
    const updateArgs = tx.pembayaranInvoice.update.mock.calls[0][0];
    expect(updateArgs.where).toEqual({ id_pembayaran: 20 });
    expect(updateArgs.data.id_invoice).toBe(6);
    expect(updateArgs.data.jumlah.toString()).toBe('50');
  });

  it('locks the Invoice Plan before deleting its receivable and payment', async () => {
    tx.pembayaranInvoice.findUnique.mockResolvedValue({
      id_pembayaran: 20,
      id_invoice: 5,
    });
    tx.invoiceOutlet.findUnique.mockResolvedValue(invoice);

    await service.remove(20);

    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(tx.$queryRaw.mock.calls[0][1]).toBe(15);
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.pembayaranInvoice.findUnique.mock.invocationCallOrder[1],
    );
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.kartuPiutangOutlet.deleteMany.mock.invocationCallOrder[0],
    );
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.pembayaranInvoice.delete.mock.invocationCallOrder[0],
    );
  });

});
