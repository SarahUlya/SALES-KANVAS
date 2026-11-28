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
    rencanaKanvas: { findUnique: jest.Mock };
    karyawan: { findUnique: jest.Mock };
    kasbonProduk: { findFirst: jest.Mock; create: jest.Mock };
    kasbonOperasional: { findFirst: jest.Mock; create: jest.Mock; findUnique: jest.Mock; update: jest.Mock; updateMany: jest.Mock; };
  };
  let transaction: jest.Mock;

  beforeEach(async () => {
    tx = {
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

  it('creates both kasbons and product details in one transaction for an approved plan', async () => {
    tx.rencanaKanvas.findUnique.mockResolvedValue({
      id_rencana: 2,
      status: 'DISETUJUI',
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
    expect(tx.kasbonProduk.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          id_rencana: 2,
          status: StatusKasbon.DRAFT,
          detailKasbonProduk: {
            create: [{ id_produk: 3, qty: 5 }],
          },
        }),
      }),
    );
    expect(tx.kasbonOperasional.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          id_rencana: 2,
          status: StatusKasbon.DRAFT,
          jumlah: 125000,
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

  it('rejects creating Kasbons when one already exists for the Plan', async () => {
    tx.rencanaKanvas.findUnique.mockResolvedValue({
      id_rencana: 2,
      status: 'DISETUJUI',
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

  it('propagates product Bon creation failure and skips operational Bon creation', async () => {
    const failure = new Error('Kasbon Produk create failed');
    tx.rencanaKanvas.findUnique.mockResolvedValue({
      id_rencana: 2,
      status: 'DISETUJUI',
    });
    tx.karyawan.findUnique
      .mockResolvedValueOnce({ id_karyawan: 1 })
      .mockResolvedValueOnce({ id_karyawan: 4 });
    tx.kasbonProduk.create.mockRejectedValue(failure);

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
    ).rejects.toBe(failure);

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(tx.kasbonOperasional.create).not.toHaveBeenCalled();
  });

  it('propagates operational Bon creation failure after product Bon and details are attempted', async () => {
    const failure = new Error('Kasbon Operasional create failed');
    tx.rencanaKanvas.findUnique.mockResolvedValue({
      id_rencana: 2,
      status: 'DISETUJUI',
    });
    tx.karyawan.findUnique
      .mockResolvedValueOnce({ id_karyawan: 1 })
      .mockResolvedValueOnce({ id_karyawan: 4 });
    tx.kasbonProduk.create.mockResolvedValue({ id_kasbon_produk: 10 });
    tx.kasbonOperasional.create.mockRejectedValue(failure);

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
    ).rejects.toBe(failure);

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(tx.kasbonProduk.create).toHaveBeenCalledTimes(1);
    expect(tx.kasbonOperasional.create).toHaveBeenCalledTimes(1);
  });

  it('rejects the integrated create when an employee does not exist', async () => {
    tx.rencanaKanvas.findUnique.mockResolvedValue({
      id_rencana: 2,
      status: 'DISETUJUI',
    });
    tx.karyawan.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id_karyawan: 4 });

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

  it('rejects standalone Kasbon Operasional when employee does not exist', async () => {
    prisma.karyawan.findUnique.mockResolvedValue(null);

    await expect(
      service.createOperasional({
        id_karyawan: 999,
        tanggal: '2026-11-22',
        jumlah: 125000,
      }),
    ).rejects.toThrow(BadRequestException);

    expect(prisma.kasbonOperasional.create).not.toHaveBeenCalled();
  });

  it.each([StatusKasbon.DRAFT, StatusKasbon.REVISI])(
    'allows editing status %s',
    async (status) => {
      prisma.kasbonOperasional.findUnique.mockResolvedValue({ status });
      prisma.kasbonOperasional.update.mockResolvedValue({ id_kasbon_operasional: 3 });

      await service.update(3, { jumlah: 150 });

      expect(prisma.kasbonOperasional.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { jumlah: 150 },
        }),
      );
    },
  );

  it.each([StatusKasbon.DISETUJUI, StatusKasbon.BATAL])(
    'rejects editing status %s',
    async (status) => {
      prisma.kasbonOperasional.findUnique.mockResolvedValue({ status });

      await expect(
        service.update(3, { jumlah: 150 }),
      ).rejects.toThrow(
        BadRequestException,
      );

      expect(prisma.kasbonOperasional.update).not.toHaveBeenCalled();
    },
  );

  it('rejects editing a missing kasbon', async () => {
    prisma.kasbonOperasional.findUnique.mockResolvedValue(null);

    await expect(
      service.update(3, { jumlah: 150 }),
    ).rejects.toThrow(NotFoundException);
  });

  it('does not allow updates to Kasbon Operasional outside DRAFT or REVISI', async () => {
    prisma.kasbonOperasional.findUnique.mockResolvedValue({
      status: StatusKasbon.DISETUJUI,
    });

    await expect(service.update(3, { jumlah: 150 })).rejects.toThrow(
      BadRequestException,
    );

    expect(prisma.kasbonOperasional.update).not.toHaveBeenCalled();
  });

  it('settles Kasbon Operasional and calculates remaining money', async () => {
    const kasbon = {
      id_kasbon_operasional: 3,
      jumlah: new Prisma.Decimal(500000),
      status: StatusKasbon.DRAFT,
    };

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

    expect(tx.kasbonOperasional.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id_kasbon_operasional: 3,
          status: { in: ['DRAFT', 'REVISI'] },
        },
        data: expect.objectContaining({
          total_pengeluaran: 350000,
          sisa_uang: new Prisma.Decimal(150000),
          status: 'SELESAI',
        }),
      }),
    );

    expect(result?.status).toBe(StatusKasbon.SELESAI);
  });

  it('rejects settlement when Kasbon Operasional is not found', async () => {
    tx.kasbonOperasional.findUnique.mockResolvedValue(null);

    await expect(
      service.settle(999, { total_pengeluaran: 100000 }),
    ).rejects.toThrow(NotFoundException);

    expect(tx.kasbonOperasional.updateMany).not.toHaveBeenCalled();
  });

  it('rejects settlement when total expenses exceed Kasbon amount', async () => {
    tx.kasbonOperasional.findUnique.mockResolvedValue({
      id_kasbon_operasional: 3,
      jumlah: new Prisma.Decimal(500000),
      status: StatusKasbon.DRAFT,
    });

    await expect(
      service.settle(3, { total_pengeluaran: 600000 }),
    ).rejects.toThrow(BadRequestException);

    expect(tx.kasbonOperasional.updateMany).not.toHaveBeenCalled();
  });

  it('rejects settlement when Kasbon status does not allow settlement', async () => {
    tx.kasbonOperasional.findUnique.mockResolvedValue({
      id_kasbon_operasional: 3,
      jumlah: new Prisma.Decimal(500000),
      status: StatusKasbon.DISETUJUI,
    });

    await expect(
      service.settle(3, { total_pengeluaran: 300000 }),
    ).rejects.toThrow(BadRequestException);

    expect(tx.kasbonOperasional.updateMany).not.toHaveBeenCalled();
  });

  it('accepts a non-negative total expense for settlement', () => {
    expect(
      SettleKasbonOperasionalSchema.safeParse({
        total_pengeluaran: 100000,
      }).success,
    ).toBe(true);

    expect(
      SettleKasbonOperasionalSchema.safeParse({
        total_pengeluaran: -100,
      }).success,
    ).toBe(false);

    expect(
      SettleKasbonOperasionalSchema.safeParse({
        total_pengeluaran: 100000,
        status: 'SELESAI',
      }).success,
    ).toBe(false);
  });

});
