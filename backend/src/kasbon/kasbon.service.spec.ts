import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { StatusKasbon } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateKasbonSchema } from './dto/create-kasbon.dto';
import { UpdateKasbonSchema } from './dto/update-kasbon.dto';
import { KasbonService } from './kasbon.service';
import { SettleKasbonOperasionalSchema } from './dto/settle-kasbon-operasional.dto';
import { Prisma } from '@prisma/client';

describe('KasbonService', () => {
  let service: KasbonService;
  let prisma: {
    $transaction: jest.Mock;
    $queryRaw: jest.Mock;
    kasbonOperasional: {
      create: jest.Mock;
      findMany: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
    };
    karyawan: {
      findUnique: jest.Mock;
    };
    rencanaKanvas: {
      findUnique: jest.Mock;
    };
  };
  let tx: {
    $queryRaw: jest.Mock;
    rencanaKanvas: { findUnique: jest.Mock };
    karyawan: { findUnique: jest.Mock };
    kasbonProduk: { findFirst: jest.Mock; create: jest.Mock };
    kasbonOperasional: { findFirst: jest.Mock; create: jest.Mock; findUnique: jest.Mock; update: jest.Mock; updateMany: jest.Mock; };
  };
  let transaction: jest.Mock;

  beforeEach(async () => {
    tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ id_rencana: 2 }, { id_kasbon_operasional: 3 }]),
      rencanaKanvas: { findUnique: jest.fn() },
      karyawan: { findUnique: jest.fn() },
      kasbonProduk: { findFirst: jest.fn(), create: jest.fn() },
      kasbonOperasional: { findFirst: jest.fn(), create: jest.fn(), findUnique: jest.fn(), update: jest.fn(), updateMany: jest.fn() },
    };
    transaction = jest.fn(
      (callback: (client: typeof tx) => Promise<unknown>) => callback(tx),
    );
    prisma = {
      $transaction: transaction,
      $queryRaw: jest.fn(),
      kasbonOperasional: {
        create: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      karyawan: {
        findUnique: jest.fn(),
      },
      rencanaKanvas: {
        findUnique: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        KasbonService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<KasbonService>(KasbonService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('rejects client-supplied status on create and update', () => {
    const createResult = CreateKasbonSchema.safeParse({
      id_karyawan: 1,
      id_rencana: 2,
      tanggal: '2026-10-25',
      jumlah: 100,
      status: 'DISETUJUI',
    });
    const updateResult = UpdateKasbonSchema.safeParse({
      status: 'DISETUJUI',
    });

    expect(createResult.success).toBe(false);
    expect(updateResult.success).toBe(false);
  });

  it('rejects identity and Plan changes in operational Kasbon updates', () => {
    const updateResult = UpdateKasbonSchema.safeParse({
      id_karyawan: 2,
      id_rencana: 3,
      jumlah: 150,
    });

    expect(updateResult.success).toBe(false);
  });

  it('creates both kasbons and product details in one transaction with plan lock for an approved plan', async () => {
    tx.rencanaKanvas.findUnique.mockResolvedValue({
      id_rencana: 2,
      status: 'DISETUJUI',
      anggota: [{ id_karyawan: 1 }, { id_karyawan: 4 }],
    });
    tx.karyawan.findUnique
      .mockResolvedValueOnce({ id_karyawan: 1 })
      .mockResolvedValueOnce({ id_karyawan: 4 });
    tx.kasbonProduk.create.mockResolvedValue({
      id_kasbon_produk: 10,
      status: StatusKasbon.DRAFT,
    });
    tx.kasbonOperasional.create.mockResolvedValue({
      id_kasbon_operasional: 11,
      status: StatusKasbon.DRAFT,
    });

    const result = await service.createTerpadu(
      {
        id_rencana: 2,
        kasbonProduk: {
          id_karyawan: 1,
          tanggal: '2026-10-27',
          detailKasbonProduk: [{ id_produk: 3, qty: 5 }],
        },
        kasbonOperasional: {
          id_karyawan: 4,
          tanggal: '2026-10-27',
          jumlah: 125000,
        },
      },
    );

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(tx.$queryRaw.mock.calls[0][0].join('')).toContain('FOR UPDATE');
    expect(tx.rencanaKanvas.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        select: expect.objectContaining({
          anggota: {
            where: { id_karyawan: { in: [1, 4] } },
            select: { id_karyawan: true },
          },
        }),
      }),
    );
    expect(result).toEqual({
      kasbonProduk: expect.objectContaining({ id_kasbon_produk: 10 }),
      kasbonOperasional: expect.objectContaining({
        id_kasbon_operasional: 11,
      }),
    });
  });

  it('rejects Kasbon Produk when its employee is not a Plan member', async () => {
    tx.rencanaKanvas.findUnique.mockResolvedValue({
      id_rencana: 2,
      status: 'DISETUJUI',
      anggota: [{ id_karyawan: 4 }],
    });
    tx.karyawan.findUnique
      .mockResolvedValueOnce({ id_karyawan: 1 })
      .mockResolvedValueOnce({ id_karyawan: 4 });

    await expect(
      service.createTerpadu({
        id_rencana: 2,
        kasbonProduk: {
          id_karyawan: 1,
          tanggal: '2026-10-27',
          detailKasbonProduk: [{ id_produk: 3, qty: 5 }],
        },
        kasbonOperasional: {
          id_karyawan: 4,
          tanggal: '2026-10-27',
          jumlah: 125000,
        },
      }),
    ).rejects.toThrow('Karyawan Kasbon Produk bukan anggota Plan');

    expect(tx.kasbonProduk.create).not.toHaveBeenCalled();
    expect(tx.kasbonOperasional.create).not.toHaveBeenCalled();
  });

  it('rejects Kasbon Operasional when its employee is not a Plan member', async () => {
    tx.rencanaKanvas.findUnique.mockResolvedValue({
      id_rencana: 2,
      status: 'DISETUJUI',
      anggota: [{ id_karyawan: 1 }],
    });
    tx.karyawan.findUnique
      .mockResolvedValueOnce({ id_karyawan: 1 })
      .mockResolvedValueOnce({ id_karyawan: 4 });

    await expect(
      service.createTerpadu({
        id_rencana: 2,
        kasbonProduk: {
          id_karyawan: 1,
          tanggal: '2026-10-27',
          detailKasbonProduk: [{ id_produk: 3, qty: 5 }],
        },
        kasbonOperasional: {
          id_karyawan: 4,
          tanggal: '2026-10-27',
          jumlah: 125000,
        },
      }),
    ).rejects.toThrow('Karyawan Kasbon Operasional bukan anggota Plan');

    expect(tx.kasbonProduk.create).not.toHaveBeenCalled();
    expect(tx.kasbonOperasional.create).not.toHaveBeenCalled();
  });

  it('rejects creating Kasbons when one already exists for the Plan', async () => {
    tx.rencanaKanvas.findUnique.mockResolvedValue({
      id_rencana: 2,
      status: 'DISETUJUI',
      anggota: [{ id_karyawan: 1 }, { id_karyawan: 4 }],
    });
    tx.kasbonProduk.findFirst.mockResolvedValue({
      id_kasbon_produk: 10,
    });
    tx.kasbonOperasional.findFirst.mockResolvedValue(null);

    await expect(
      service.createTerpadu(
        {
          id_rencana: 2,
          kasbonProduk: {
            id_karyawan: 1,
            tanggal: '2026-10-27',
            detailKasbonProduk: [{ id_produk: 3, qty: 5 }],
          },
          kasbonOperasional: {
            id_karyawan: 4,
            tanggal: '2026-10-27',
            jumlah: 125000,
          },
        },
      ),
    ).rejects.toThrow('Kasbon untuk Plan ini sudah pernah dibuat');

    expect(tx.kasbonProduk.create).not.toHaveBeenCalled();
    expect(tx.kasbonOperasional.create).not.toHaveBeenCalled();
  });

  it('rejects the integrated create when the plan is not approved', async () => {
    tx.rencanaKanvas.findUnique.mockResolvedValue({
      id_rencana: 2,
      status: 'DRAFT',
    });

    await expect(
      service.createTerpadu(
        {
          id_rencana: 2,
          kasbonProduk: {
            id_karyawan: 1,
            tanggal: '2026-10-27',
            detailKasbonProduk: [{ id_produk: 3, qty: 5 }],
          },
          kasbonOperasional: {
            id_karyawan: 4,
            tanggal: '2026-10-27',
            jumlah: 125000,
          },
        },
      ),
    ).rejects.toThrow(BadRequestException);

    expect(tx.kasbonProduk.create).not.toHaveBeenCalled();
    expect(tx.kasbonOperasional.create).not.toHaveBeenCalled();
  });

  it('creates standalone Kasbon Operasional without a Plan', async () => {
    prisma.karyawan.findUnique.mockResolvedValue({ id_karyawan: 4 });
    prisma.kasbonOperasional.create.mockResolvedValue({
      id_kasbon_operasional: 12,
      id_karyawan: 4,
      id_rencana: null,
      jumlah: 125000,
      status: StatusKasbon.DRAFT,
    });

    const result = await service.createOperasional({
      id_karyawan: 4,
      tanggal: '2026-11-22',
      jumlah: 125000,
      keterangan: 'Kasbon operasional mandiri',
    });

    expect(prisma.kasbonOperasional.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          id_karyawan: 4,
          jumlah: 125000,
          status: 'DRAFT',
        }),
      }),
    );
    expect(result.status).toBe(StatusKasbon.DRAFT);
    expect(transaction).not.toHaveBeenCalled();
  });

  it.each([StatusKasbon.DRAFT, StatusKasbon.REVISI])(
    'allows editing status %s with plan lock, kasbon row lock, and re-read order',
    async (status) => {
      prisma.kasbonOperasional.findUnique.mockResolvedValueOnce({ id_rencana: 5 });
      tx.kasbonOperasional.findUnique.mockResolvedValue({
        id_kasbon_operasional: 3,
        id_rencana: 5,
        status,
      });
      tx.kasbonOperasional.update.mockResolvedValue({ id_kasbon_operasional: 3 });

      await service.update(3, { jumlah: 150 });

      expect(prisma.kasbonOperasional.findUnique).toHaveBeenCalledTimes(1);
      expect(transaction).toHaveBeenCalledTimes(1);
      expect(tx.$queryRaw).toHaveBeenCalledTimes(2); // Plan lock and kasbon row lock
      expect(tx.kasbonOperasional.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id_kasbon_operasional: 3 } }),
      );
      expect(tx.kasbonOperasional.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { jumlah: 150 },
        }),
      );
    },
  );

  it('locks and rereads a Kasbon without a Plan before updating it', async () => {
    prisma.kasbonOperasional.findUnique.mockResolvedValueOnce({ id_rencana: null });
    tx.kasbonOperasional.findUnique.mockResolvedValue({
      id_kasbon_operasional: 3,
      id_rencana: null,
      status: StatusKasbon.DRAFT,
    });
    tx.kasbonOperasional.update.mockResolvedValue({ id_kasbon_operasional: 3 });

    await service.update(3, { jumlah: 150 });

    expect(tx.$queryRaw).toHaveBeenCalledTimes(1); // Kasbon row lock only
    expect(tx.kasbonOperasional.findUnique).toHaveBeenCalledTimes(1);
    expect(tx.kasbonOperasional.update).toHaveBeenCalled();
  });

  it('rejects update when plan changes concurrently', async () => {
    prisma.kasbonOperasional.findUnique.mockResolvedValueOnce({ id_rencana: 5 });
    tx.kasbonOperasional.findUnique.mockResolvedValue({
      id_kasbon_operasional: 3,
      id_rencana: 99, // Changed concurrently
      status: StatusKasbon.DRAFT,
    });

    await expect(service.update(3, { jumlah: 150 })).rejects.toThrow(
      BadRequestException,
    );
    expect(tx.kasbonOperasional.update).not.toHaveBeenCalled();
  });

  it.each([StatusKasbon.DISETUJUI, StatusKasbon.BATAL])(
    'rejects editing status %s',
    async (status) => {
      prisma.kasbonOperasional.findUnique.mockResolvedValueOnce({ id_rencana: 5 });
      tx.kasbonOperasional.findUnique.mockResolvedValue({
        id_kasbon_operasional: 3,
        id_rencana: 5,
        status,
      });

      await expect(
        service.update(3, { jumlah: 150 }),
      ).rejects.toThrow(
        BadRequestException,
      );

      expect(tx.kasbonOperasional.update).not.toHaveBeenCalled();
    },
  );

  it('rejects editing a missing kasbon', async () => {
    prisma.kasbonOperasional.findUnique.mockResolvedValue(null);

    await expect(
      service.update(3, { jumlah: 150 }),
    ).rejects.toThrow(NotFoundException);
  });

  it('settles Kasbon Operasional with plan lock, kasbon row lock, and calculates remaining money', async () => {
    const kasbon = {
      id_kasbon_operasional: 3,
      id_rencana: 5,
      jumlah: new Prisma.Decimal(500000),
      status: StatusKasbon.DRAFT,
    };

    prisma.kasbonOperasional.findUnique.mockResolvedValueOnce({ id_rencana: 5 });
    tx.kasbonOperasional.findUnique.mockResolvedValue(kasbon);
    tx.kasbonOperasional.updateMany.mockResolvedValue({ count: 1 });
    tx.kasbonOperasional.findUnique
      .mockResolvedValueOnce(kasbon)
      .mockResolvedValueOnce({
        ...kasbon,
        total_pengeluaran: new Prisma.Decimal(350000),
        sisa_uang: new Prisma.Decimal(150000),
        status: StatusKasbon.SELESAI,
      });

    const result = await service.settle(3, {
      total_pengeluaran: 350000,
    });

    expect(tx.$queryRaw).toHaveBeenCalledTimes(2);
    expect(tx.kasbonOperasional.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id_kasbon_operasional: 3,
          status: { in: ['DRAFT', 'REVISI'] },
        },
        data: expect.objectContaining({
          total_pengeluaran: 350000,
          sisa_uang: kasbon.jumlah.minus(350000),
          status: StatusKasbon.SELESAI,
        }),
      }),
    );
    expect(result?.status).toBe(StatusKasbon.SELESAI);
  });

  it('settles Kasbon Operasional without a Plan', async () => {
    const kasbon = {
      id_kasbon_operasional: 3,
      id_rencana: null,
      jumlah: new Prisma.Decimal(500000),
      status: StatusKasbon.DRAFT,
    };

    prisma.kasbonOperasional.findUnique.mockResolvedValueOnce({ id_rencana: null });
    tx.kasbonOperasional.findUnique.mockResolvedValue(kasbon);
    tx.kasbonOperasional.updateMany.mockResolvedValue({ count: 1 });
    tx.kasbonOperasional.findUnique
      .mockResolvedValueOnce(kasbon)
      .mockResolvedValueOnce({
        ...kasbon,
        total_pengeluaran: new Prisma.Decimal(350000),
        sisa_uang: new Prisma.Decimal(150000),
        status: StatusKasbon.SELESAI,
      });

    const result = await service.settle(3, {
      total_pengeluaran: 350000,
    });

    expect(tx.$queryRaw).toHaveBeenCalledTimes(1); // Kasbon row lock only
    expect(tx.kasbonOperasional.updateMany).toHaveBeenCalled();
    expect(result?.status).toBe(StatusKasbon.SELESAI);
  });
});
