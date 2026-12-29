import {
  ConflictException,
  MethodNotAllowedException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { TipeHargaService } from './tipe-harga.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('TipeHargaService', () => {
  const prisma = {
    tipeHarga: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    produk: {
      count: jest.fn(),
    },
    outlet: {
      count: jest.fn(),
    },
    $transaction: jest.fn(),
  };
  let service: TipeHargaService;

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.tipeHarga.findUnique.mockResolvedValue({
      id_tipe_harga: 5,
      is_active: false,
    });
    prisma.produk.count.mockResolvedValue(0);
    prisma.outlet.count.mockResolvedValue(0);
    prisma.$transaction.mockImplementation((callback) => callback(prisma));
    service = new TipeHargaService(prisma as unknown as PrismaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('returns all types by default, including inactive types', async () => {
    const result = [
      { id_tipe_harga: 1, nama_tipe: 'NORMAL', is_active: true },
      { id_tipe_harga: 2, nama_tipe: 'VIP', is_active: false },
    ];
    prisma.tipeHarga.findMany.mockResolvedValue(result);

    await expect(service.findAll()).resolves.toBe(result);
    expect(prisma.tipeHarga.findMany).toHaveBeenCalledWith({
      orderBy: { nama_tipe: 'asc' },
    });
  });

  it('returns an inactive type by ID', async () => {
    const result = {
      id_tipe_harga: 2,
      nama_tipe: 'VIP',
      is_active: false,
    };
    prisma.tipeHarga.findUniqueOrThrow.mockResolvedValue(result);

    await expect(service.findOne(2)).resolves.toBe(result);
    expect(prisma.tipeHarga.findUniqueOrThrow).toHaveBeenCalledWith({
      where: { id_tipe_harga: 2 },
    });
  });

  it.each([true, false])('filters types by active=%s', async (isActive) => {
    prisma.tipeHarga.findMany.mockResolvedValue([]);

    await service.findAll(isActive);

    expect(prisma.tipeHarga.findMany).toHaveBeenCalledWith({
      where: { is_active: isActive },
      orderBy: { nama_tipe: 'asc' },
    });
  });

  it('creates a normalized dynamic name as inactive by default', async () => {
    const result = {
      id_tipe_harga: 5,
      nama_tipe: 'VIP Gold',
      is_active: false,
    };
    prisma.tipeHarga.create.mockResolvedValue(result);

    await expect(
      service.create({ nama_tipe: 'VIP Gold' }, 1, '127.0.0.1'),
    ).resolves.toBe(result);
    expect(prisma.tipeHarga.create).toHaveBeenCalledWith({
      data: { nama_tipe: 'VIP Gold', is_active: false },
    });
  });

  it('maps a normalized-name unique violation to a conflict', async () => {
    const duplicate = new Prisma.PrismaClientKnownRequestError(
      'Unique constraint failed',
      {
        code: 'P2002',
        clientVersion: 'test',
        meta: { target: 'tipe_harga_nama_tipe_normalized_key' },
      },
    );
    prisma.tipeHarga.create.mockRejectedValue(duplicate);

    await expect(
      service.create({ nama_tipe: 'normal' }, 1, '127.0.0.1'),
    ).rejects.toThrow(ConflictException);
  });

  it('activates a type when every product already has its price', async () => {
    const result = { id_tipe_harga: 5, nama_tipe: 'VIP', is_active: true };
    prisma.tipeHarga.update.mockResolvedValue(result);

    await expect(service.setActive(5, true)).resolves.toBe(result);
    expect(prisma.produk.count).toHaveBeenCalledWith({
      where: { produkHarga: { none: { id_tipe_harga: 5 } } },
    });
    expect(prisma.tipeHarga.update).toHaveBeenCalledWith({
      where: { id_tipe_harga: 5 },
      data: { is_active: true },
    });
    expect(prisma.$transaction).toHaveBeenCalledWith(
      expect.any(Function),
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  });

  it.each([1, 3])(
    'rejects activation when %s products have no price',
    async (missingCount) => {
      prisma.produk.count.mockResolvedValue(missingCount);

      await expect(service.setActive(5, true)).rejects.toThrow(
        `${missingCount} produk belum memiliki harga`,
      );
      expect(prisma.tipeHarga.update).not.toHaveBeenCalled();
    },
  );

  it('returns a conflict when the serializable activation check races', async () => {
    const serializationFailure = new Prisma.PrismaClientKnownRequestError(
      'Transaction failed due to a write conflict or a deadlock',
      { code: 'P2034', clientVersion: 'test' },
    );
    prisma.$transaction.mockRejectedValue(serializationFailure);

    await expect(service.setActive(5, true)).rejects.toThrow(
      'Data Produk, Harga, atau Outlet berubah selama pemeriksaan',
    );
    expect(prisma.tipeHarga.update).not.toHaveBeenCalled();
  });

  it('allows activation when there are no products', async () => {
    prisma.produk.count.mockResolvedValue(0);

    await service.setActive(5, true);

    expect(prisma.tipeHarga.update).toHaveBeenCalledWith({
      where: { id_tipe_harga: 5 },
      data: { is_active: true },
    });
  });

  it('still rejects deactivation while an outlet uses the type', async () => {
    prisma.outlet.count.mockResolvedValue(2);

    await expect(service.setActive(5, false)).rejects.toThrow(
      'masih digunakan oleh 2 Outlet',
    );
    expect(prisma.tipeHarga.update).not.toHaveBeenCalled();
    expect(prisma.produk.count).not.toHaveBeenCalled();
  });

  it('returns not found when activating a missing type', async () => {
    prisma.tipeHarga.findUnique.mockResolvedValue(null);

    await expect(service.setActive(404, true)).rejects.toThrow(
      NotFoundException,
    );
    expect(prisma.produk.count).not.toHaveBeenCalled();
    expect(prisma.tipeHarga.update).not.toHaveBeenCalled();
  });

  it('rejects deactivation while an outlet uses the type', async () => {
    prisma.outlet.count.mockResolvedValue(2);

    await expect(service.setActive(5, false)).rejects.toThrow(
      ConflictException,
    );
    expect(prisma.tipeHarga.update).not.toHaveBeenCalled();
  });

  it('rejects permanent deletion', () => {
    expect(() => service.remove(5)).toThrow(
      'Tipe Harga tidak dapat dihapus permanen',
    );
    expect(() => service.remove(5)).toThrow(MethodNotAllowedException);
  });
});
