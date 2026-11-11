// import { Test, TestingModule } from '@nestjs/testing';
// import { KartuPiutangOutletService } from './kartu-piutang.service';

// describe('KartuPiutangService', () => {
//   let service: KartuPiutangOutletService;

//   beforeEach(async () => {
//     const module: TestingModule = await Test.createTestingModule({
//       providers: [KartuPiutangOutletService],
//     }).compile();

//     service = module.get<KartuPiutangOutletService>(KartuPiutangOutletService);
//   });

//   it('should be defined', () => {
//     expect(service).toBeDefined();
//   });
// });

import { BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { KartuPiutangOutletService } from './kartu-piutang.service';

describe('KartuPiutangOutletService SAMPLE invoices', () => {
  const prisma = {
    invoiceOutlet: { findUnique: jest.fn() },
    outlet: { findUnique: jest.fn() },
    kartuPiutangOutlet: {
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  };
  let service: KartuPiutangOutletService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new KartuPiutangOutletService(
      prisma as unknown as PrismaService,
    );
    prisma.invoiceOutlet.findUnique.mockResolvedValue({
      id_invoice: 5,
      status: 'SAMPLE',
    });
  });

  it('rejects creating piutang for a SAMPLE invoice', async () => {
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
  });

  it('rejects changing piutang to a SAMPLE invoice', async () => {
    prisma.kartuPiutangOutlet.findUnique.mockResolvedValue({
      id_piutang: 20,
      id_invoice: 5,
    });

    await expect(
      service.update(20, { id_invoice: 5 }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.kartuPiutangOutlet.update).not.toHaveBeenCalled();
  });

  it('rejects updating piutang fields when its existing invoice is SAMPLE', async () => {
    prisma.kartuPiutangOutlet.findUnique.mockResolvedValue({
      id_piutang: 20,
      id_invoice: 5,
    });

    await expect(
      service.update(20, { keterangan: 'updated note' }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.invoiceOutlet.findUnique).toHaveBeenCalledWith({
      where: { id_invoice: 5 },
    });
    expect(prisma.kartuPiutangOutlet.update).not.toHaveBeenCalled();
  });
});
