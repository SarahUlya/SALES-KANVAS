import {
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { OutletService } from './outlet.service';

describe('OutletService', () => {
  const prisma = {
    outlet: {
      findMany: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    tipeHarga: {
      findUnique: jest.fn(),
    },
    $transaction: jest.fn(),
  };
  let service: OutletService;

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.tipeHarga.findUnique.mockResolvedValue({
      id_tipe_harga: 3,
      is_active: true,
    });
    prisma.$transaction.mockImplementation((callback, _options) =>
      callback(prisma),
    );
    service = new OutletService(prisma as unknown as PrismaService);
  });

  it('creates an outlet with a valid price type and returns the relation', async () => {
    const dto = {
      id_wilayah: 2,
      id_tipe_harga: 3,
      nama_outlet: 'Outlet Baru',
      alamat: null,
      no_hp: null,
    };
    const result = { id_outlet: 1, ...dto, tipeHarga: { id_tipe_harga: 3 } };
    prisma.tipeHarga.findUnique.mockResolvedValue({
      id_tipe_harga: 3,
      is_active: true,
    });
    prisma.outlet.create.mockResolvedValue(result);

    await expect(service.create(dto, 1, '127.0.0.1')).resolves.toBe(result);

    expect(prisma.tipeHarga.findUnique).toHaveBeenCalledWith({
      where: { id_tipe_harga: 3 },
      select: { id_tipe_harga: true, is_active: true },
    });
    expect(prisma.outlet.create).toHaveBeenCalledWith({
      data: dto,
      include: { wilayahKanvas: true, tipeHarga: true },
    });
    expect(prisma.$transaction).toHaveBeenCalledWith(
      expect.any(Function),
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  });

  it('rejects creation when the price type is inactive', async () => {
    prisma.tipeHarga.findUnique.mockResolvedValue({
      id_tipe_harga: 3,
      is_active: false,
    });

    await expect(
      service.create(
        {
          id_wilayah: 2,
          id_tipe_harga: 3,
          nama_outlet: 'Outlet Baru',
          alamat: null,
          no_hp: null,
        },
        1,
        '127.0.0.1',
      ),
    ).rejects.toThrow(BadRequestException);

    expect(prisma.outlet.create).not.toHaveBeenCalled();
  });

  it('returns a conflict if the price type changes during creation', async () => {
    prisma.$transaction.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError(
        'Transaction failed due to a write conflict or a deadlock',
        { code: 'P2034', clientVersion: 'test' },
      ),
    );

    await expect(
      service.create(
        {
          id_wilayah: 2,
          id_tipe_harga: 3,
          nama_outlet: 'Outlet Baru',
          alamat: null,
          no_hp: null,
        },
        1,
        '127.0.0.1',
      ),
    ).rejects.toThrow('Status Tipe Harga atau data Outlet berubah');

    expect(prisma.outlet.create).not.toHaveBeenCalled();
  });

  it('updates the outlet price type and returns the relation', async () => {
    const dto = { id_tipe_harga: 4, nama_outlet: 'Outlet Diperbarui' };
    const result = { id_outlet: 1, ...dto, tipeHarga: { id_tipe_harga: 4 } };
    prisma.tipeHarga.findUnique.mockResolvedValue({
      id_tipe_harga: 4,
      is_active: true,
    });
    prisma.outlet.update.mockResolvedValue(result);

    await expect(service.update(1, dto, 1, '127.0.0.1')).resolves.toBe(result);

    expect(prisma.outlet.update).toHaveBeenCalledWith({
      where: { id_outlet: 1 },
      data: dto,
      include: { wilayahKanvas: true, tipeHarga: true },
    });
  });

  it('rejects an update to an inactive price type', async () => {
    prisma.tipeHarga.findUnique.mockResolvedValue({
      id_tipe_harga: 4,
      is_active: false,
    });

    await expect(
      service.update(1, { id_tipe_harga: 4 }, 1, '127.0.0.1'),
    ).rejects.toThrow(BadRequestException);

    expect(prisma.outlet.update).not.toHaveBeenCalled();
  });

  it('updates other outlet fields without changing the price type', async () => {
    const result = {
      id_outlet: 1,
      id_tipe_harga: 7,
      nama_outlet: 'Nama Baru',
      tipeHarga: { id_tipe_harga: 7, is_active: false },
    };
    prisma.outlet.update.mockResolvedValue(result);

    await expect(
      service.update(1, { nama_outlet: 'Nama Baru' }, 1, '127.0.0.1'),
    ).resolves.toBe(result);

    expect(prisma.tipeHarga.findUnique).not.toHaveBeenCalled();
    expect(prisma.outlet.update).toHaveBeenCalledWith({
      where: { id_outlet: 1 },
      data: { nama_outlet: 'Nama Baru' },
      include: { wilayahKanvas: true, tipeHarga: true },
    });
  });

  it('includes the price type in outlet lists', async () => {
    const result = [{
      id_outlet: 1,
      tipeHarga: { id_tipe_harga: 3, is_active: false },
    }];
    prisma.outlet.findMany.mockResolvedValue(result);

    await expect(service.findAll()).resolves.toBe(result);

    expect(prisma.outlet.findMany).toHaveBeenCalledWith({
      orderBy: { nama_outlet: 'asc' },
      include: { wilayahKanvas: true, tipeHarga: true },
    });
  });

  it('includes the price type in outlet details', async () => {
    const result = {
      id_outlet: 1,
      tipeHarga: { id_tipe_harga: 3, is_active: false },
    };
    prisma.outlet.findUniqueOrThrow.mockResolvedValue(result);

    await expect(service.findOne(1)).resolves.toBe(result);

    expect(prisma.outlet.findUniqueOrThrow).toHaveBeenCalledWith({
      where: { id_outlet: 1 },
      include: { wilayahKanvas: true, tipeHarga: true },
    });
  });

  it('rejects creation when the price type does not exist', async () => {
    prisma.tipeHarga.findUnique.mockResolvedValue(null);

    await expect(
      service.create(
        {
          id_wilayah: 2,
          id_tipe_harga: 99,
          nama_outlet: 'Outlet Baru',
          alamat: null,
          no_hp: null,
        },
        1,
        '127.0.0.1',
      ),
    ).rejects.toThrow(NotFoundException);

    expect(prisma.outlet.create).not.toHaveBeenCalled();
  });

  it('rejects an invalid price type update without updating the outlet', async () => {
    prisma.tipeHarga.findUnique.mockResolvedValue(null);

    await expect(
      service.update(1, { id_tipe_harga: 99 }, 1, '127.0.0.1'),
    ).rejects.toThrow(NotFoundException);

    expect(prisma.outlet.update).not.toHaveBeenCalled();
  });
});
