
import { BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { KartuPiutangOutletService } from './kartu-piutang.service';

describe('KartuPiutangOutletService', () => {
  const prisma = {
    invoiceOutlet: { findUnique: jest.fn() },
    outlet: { findUnique: jest.fn() },
    kartuPiutangOutlet: {
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  };

  let service: KartuPiutangOutletService;

  const manualPiutang = {
    id_piutang: 20,
    id_outlet: 8,
    id_invoice: 5,
    id_pembayaran: null,
    id_retur: null,
  };

  const pembayaranPiutang = {
    ...manualPiutang,
    id_pembayaran: 30,
  };

  const returPiutang = {
    ...manualPiutang,
    id_retur: 40,
  };
  beforeEach(() => {
    jest.clearAllMocks();

    service = new KartuPiutangOutletService(
      prisma as unknown as PrismaService,
    );
  });

  it.each(['TUNAI', 'SAMPLE'])(
    'rejects creating piutang for a %s invoice',
    async (status) => {
      prisma.invoiceOutlet.findUnique.mockResolvedValue({
        id_invoice: 5,
        status,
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

      expect(prisma.kartuPiutangOutlet.create).not.toHaveBeenCalled();
    },
  );

  it('allows creating piutang for a KREDIT invoice', async () => {
    prisma.invoiceOutlet.findUnique.mockResolvedValue({
      id_invoice: 5,
      status: 'KREDIT',
    });
    prisma.outlet.findUnique.mockResolvedValue({ id_outlet: 8 });
    prisma.kartuPiutangOutlet.create.mockResolvedValue({
      id_piutang: 20,
    });

    await service.create({
      id_outlet: 8,
      id_invoice: 5,
      tanggal: '2026-11-09',
      debit: 100,
      kredit: 0,
      keterangan: 'test',
    });

    expect(prisma.kartuPiutangOutlet.create).toHaveBeenCalled();
  });

  it('rejects updating a payment-linked piutang', async () => {
    prisma.kartuPiutangOutlet.findUnique.mockResolvedValue(
      pembayaranPiutang,
    );

    await expect(
      service.update(20, { keterangan: 'updated note' }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.kartuPiutangOutlet.update).not.toHaveBeenCalled();
    expect(prisma.invoiceOutlet.findUnique).not.toHaveBeenCalled();
  });

  it('rejects changing manual piutang to a TUNAI invoice', async () => {
    prisma.kartuPiutangOutlet.findUnique.mockResolvedValue(manualPiutang);
    prisma.invoiceOutlet.findUnique.mockResolvedValue({
      id_invoice: 6,
      status: 'TUNAI',
    });

    await expect(
      service.update(20, { id_invoice: 6 }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.kartuPiutangOutlet.update).not.toHaveBeenCalled();
  });

  it('allows updating manual piutang for a KREDIT invoice', async () => {
    prisma.kartuPiutangOutlet.findUnique.mockResolvedValue(manualPiutang);
    prisma.invoiceOutlet.findUnique.mockResolvedValue({
      id_invoice: 5,
      status: 'KREDIT',
    });
    prisma.kartuPiutangOutlet.update.mockResolvedValue({
      ...manualPiutang,
      keterangan: 'updated note',
    });

    await service.update(20, { keterangan: 'updated note' });

    expect(prisma.kartuPiutangOutlet.update).toHaveBeenCalled();
  });

  it('rejects deleting a payment-linked piutang', async () => {
    prisma.kartuPiutangOutlet.findUnique.mockResolvedValue(
      pembayaranPiutang,
    );

    await expect(
      service.remove(20),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.kartuPiutangOutlet.delete).not.toHaveBeenCalled();
  });

  it('rejects deleting a return-linked piutang', async () => {
    prisma.kartuPiutangOutlet.findUnique.mockResolvedValue(
      returPiutang,
    );

    await expect(
      service.remove(20),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.kartuPiutangOutlet.delete).not.toHaveBeenCalled();
  });

  it('allows deleting manual piutang', async () => {
    prisma.kartuPiutangOutlet.findUnique.mockResolvedValue(manualPiutang);
    prisma.kartuPiutangOutlet.delete.mockResolvedValue(manualPiutang);

    await service.remove(20);

    expect(prisma.kartuPiutangOutlet.delete).toHaveBeenCalledWith({
      where: { id_piutang: 20 },
    });
  });
});
