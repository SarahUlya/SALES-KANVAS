import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { StatusKasbon } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateKasbonSchema } from './dto/create-kasbon.dto';
import { UpdateKasbonSchema } from './dto/update-kasbon.dto';
import { KasbonService } from './kasbon.service';

const testUser = {
  id_user: 1,
  username: 'test-user',
  role: { id: 4, name: 'Keuangan' },
  permissions: [],
};

const supervisorUser = {
  id_user: 2,
  username: 'supervisor',
  role: { id: 5, name: 'Supervisor' },
  permissions: ['kasbon:terpadu:create'],
};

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
    kasbonOperasional: { findFirst: jest.Mock; create: jest.Mock };
  };
  let transaction: jest.Mock;

  beforeEach(async () => {
    tx = {
      rencanaKanvas: { findUnique: jest.fn() },
      karyawan: { findUnique: jest.fn() },
      kasbonProduk: { findFirst: jest.fn(), create: jest.fn() },
      kasbonOperasional: { findFirst: jest.fn(), create: jest.fn() },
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
      supervisorUser,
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

  it('rejects integrated Kasbon creation for roles other than Supervisor', async () => {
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
        testUser,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(transaction).not.toHaveBeenCalled();
  });

  it('rejects Supervisor without kasbon:terpadu:create permission', async () => {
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
        {
          ...supervisorUser,
          permissions: [],
        },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(transaction).not.toHaveBeenCalled();
  });

  it('does not allow a non-Supervisor role to create integrated Kasbons', async () => {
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
        {
          ...supervisorUser,
          role: { id: 1, name: 'Super Admin' },
          permissions: ['kasbon:terpadu:create'],
        },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(transaction).not.toHaveBeenCalled();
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
        supervisorUser,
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
        supervisorUser,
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
        supervisorUser,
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
        supervisorUser,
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
        supervisorUser,
      ),
    ).rejects.toThrow(BadRequestException);

    expect(tx.kasbonProduk.create).not.toHaveBeenCalled();
    expect(tx.kasbonOperasional.create).not.toHaveBeenCalled();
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

});
