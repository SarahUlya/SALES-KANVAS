import { BadRequestException } from '@nestjs/common';
import { SumberPiutang } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { KartuPiutangOutletService } from './kartu-piutang.service';

describe('KartuPiutangOutletService', () => {
  let prisma: {
    $transaction: jest.Mock;
    invoiceOutlet: { findUnique: jest.Mock };
    outlet: { findUnique: jest.Mock };
    kartuPiutangOutlet: {
      create: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
  };
  let tx: {
    $queryRaw: jest.Mock;
    invoiceOutlet: { findUnique: jest.Mock };
    outlet: { findUnique: jest.Mock };
    kartuPiutangOutlet: {
      create: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
  };
  let service: KartuPiutangOutletService;

  const manualPiutang = {
    id_piutang: 20,
    id_outlet: 8,
    id_invoice: 5,
    id_pembayaran: null,
    id_retur: null,
    sumber: SumberPiutang.MANUAL,
  };

  const invoiceAwalPiutang = {
    ...manualPiutang,
    sumber: SumberPiutang.INVOICE_AWAL,
  };

  const pembayaranPiutang = {
    ...manualPiutang,
    id_pembayaran: 30,
    sumber: SumberPiutang.PEMBAYARAN,
  };

  const returPiutang = {
    ...manualPiutang,
    id_retur: 40,
    sumber: SumberPiutang.RETUR,
  };

  const nullSumberPiutang = {
    ...manualPiutang,
    sumber: null,
  };

  beforeEach(() => {
    jest.clearAllMocks();

    tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ id_rencana: 2 }, { id_invoice: 5 }, { id_piutang: 20 }]),
      invoiceOutlet: {
        findUnique: jest.fn().mockImplementation(({ where }) => {
          if (where.id_invoice === 5) return Promise.resolve({ id_invoice: 5, status: 'KREDIT', id_rencana: 10 });
          if (where.id_invoice === 7) return Promise.resolve({ id_invoice: 7, status: 'KREDIT', id_rencana: 5 });
          if (where.id_invoice === 6) return Promise.resolve({ id_invoice: 6, status: 'TUNAI', id_rencana: 2 });
          return Promise.resolve(null);
        }),
      },
      outlet: { findUnique: jest.fn().mockResolvedValue({ id_outlet: 8 }) },
      kartuPiutangOutlet: {
        create: jest.fn(),
        findUnique: jest.fn().mockResolvedValue(manualPiutang),
        update: jest.fn(),
        delete: jest.fn(),
      },
    };

    prisma = {
      $transaction: jest.fn((callback) => callback(tx)),
      invoiceOutlet: {
        findUnique: jest.fn().mockImplementation(({ where }) => {
          if (where.id_invoice === 5) return Promise.resolve({ id_invoice: 5, status: 'KREDIT', id_rencana: 10 });
          if (where.id_invoice === 7) return Promise.resolve({ id_invoice: 7, status: 'KREDIT', id_rencana: 5 });
          if (where.id_invoice === 6) return Promise.resolve({ id_invoice: 6, status: 'TUNAI', id_rencana: 2 });
          return Promise.resolve(null);
        }),
      },
      outlet: { findUnique: jest.fn().mockResolvedValue({ id_outlet: 8 }) },
      kartuPiutangOutlet: {
        create: jest.fn(),
        findUnique: jest.fn().mockResolvedValue(manualPiutang),
        update: jest.fn(),
        delete: jest.fn(),
      },
    };

    service = new KartuPiutangOutletService(
      prisma as unknown as PrismaService,
    );
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it.each(['TUNAI', 'SAMPLE'])(
    'rejects creating piutang for a %s invoice',
    async (status) => {
      prisma.invoiceOutlet.findUnique.mockResolvedValue({
        id_invoice: 5,
        status,
        id_rencana: 2,
      });

      await expect(
        service.create({
          id_outlet: 8,
          id_invoice: 5,
          tanggal: '2026-11-09',
          debit: 100,
          kredit: 0,
          keterangan: 'test',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(tx.kartuPiutangOutlet.create).not.toHaveBeenCalled();
    },
  );

  it('allows creating piutang for a KREDIT invoice with plan lock and always sets sumber to MANUAL', async () => {
    tx.kartuPiutangOutlet.create.mockResolvedValue({
      id_piutang: 20,
      sumber: SumberPiutang.MANUAL,
    });

    await service.create({
      id_outlet: 8,
      id_invoice: 5,
      tanggal: '2026-11-09',
      debit: 100,
      kredit: 0,
      keterangan: 'test',
    });

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.$queryRaw).toHaveBeenCalledTimes(2); // Plan lock and invoice lock
    expect(tx.kartuPiutangOutlet.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          sumber: SumberPiutang.MANUAL,
        }),
      }),
    );
  });

  it.each([
    ['INVOICE_AWAL', invoiceAwalPiutang],
    ['PEMBAYARAN', pembayaranPiutang],
    ['RETUR', returPiutang],
    ['NULL', nullSumberPiutang],
  ])('rejects updating non-manual piutang (source: %s)', async (_, record) => {
    prisma.kartuPiutangOutlet.findUnique.mockResolvedValue(record);

    await expect(
      service.update(20, { keterangan: 'updated note' }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('allows updating manual piutang with multi-plan / multi-invoice ascending locks and row lock', async () => {
    tx.kartuPiutangOutlet.update.mockResolvedValue({
      ...manualPiutang,
      id_invoice: 7,
      keterangan: 'updated note',
    });

    await service.update(20, { id_invoice: 7, keterangan: 'updated note' });

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.$queryRaw).toHaveBeenCalled();
    // Verify multi-plan locked ascending (plans 5 and 10)
    const planLockCalls = tx.$queryRaw.mock.calls.filter((call) =>
      call[0].join('').includes('rencana_kanvas'),
    );
    expect(planLockCalls.length).toBe(2);
    expect(planLockCalls[0][1]).toBe(5);
    expect(planLockCalls[1][1]).toBe(10);

    expect(tx.kartuPiutangOutlet.update).toHaveBeenCalled();
  });

  it('detects concurrent relation changes during update', async () => {
    // Simulate concurrent change: existing record changed its id_invoice inside transaction
    tx.kartuPiutangOutlet.findUnique.mockResolvedValue({
      ...manualPiutang,
      id_invoice: 99,
    });

    await expect(
      service.update(20, { id_invoice: 7, keterangan: 'updated note' }),
    ).rejects.toThrow(BadRequestException);
  });

  it.each([
    ['INVOICE_AWAL', invoiceAwalPiutang],
    ['PEMBAYARAN', pembayaranPiutang],
    ['RETUR', returPiutang],
    ['NULL', nullSumberPiutang],
  ])('rejects deleting non-manual piutang (source: %s)', async (_, record) => {
    prisma.kartuPiutangOutlet.findUnique.mockResolvedValue(record);

    await expect(
      service.remove(20),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('allows deleting manual piutang with plan, invoice, and row locks', async () => {
    tx.kartuPiutangOutlet.delete.mockResolvedValue(manualPiutang);

    await service.remove(20);

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.$queryRaw).toHaveBeenCalled();
    expect(tx.kartuPiutangOutlet.delete).toHaveBeenCalledWith({
      where: { id_piutang: 20 },
    });
  });
});
