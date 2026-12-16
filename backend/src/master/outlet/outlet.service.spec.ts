import { NotFoundException } from '@nestjs/common';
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
  };
  let service: OutletService;

  beforeEach(() => {
    jest.clearAllMocks();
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
    prisma.tipeHarga.findUnique.mockResolvedValue({ id_tipe_harga: 3 });
    prisma.outlet.create.mockResolvedValue(result);

    await expect(service.create(dto, 1, '127.0.0.1')).resolves.toBe(result);

    expect(prisma.tipeHarga.findUnique).toHaveBeenCalledWith({
      where: { id_tipe_harga: 3 },
      select: { id_tipe_harga: true },
    });
    expect(prisma.outlet.create).toHaveBeenCalledWith({
      data: dto,
      include: { wilayahKanvas: true, tipeHarga: true },
    });
  });

  it('updates the outlet price type and returns the relation', async () => {
    const dto = { id_tipe_harga: 4, nama_outlet: 'Outlet Diperbarui' };
    const result = { id_outlet: 1, ...dto, tipeHarga: { id_tipe_harga: 4 } };
    prisma.tipeHarga.findUnique.mockResolvedValue({ id_tipe_harga: 4 });
    prisma.outlet.update.mockResolvedValue(result);

    await expect(service.update(1, dto, 1, '127.0.0.1')).resolves.toBe(result);

    expect(prisma.outlet.update).toHaveBeenCalledWith({
      where: { id_outlet: 1 },
      data: dto,
      include: { wilayahKanvas: true, tipeHarga: true },
    });
  });

  it('includes the price type in outlet lists', async () => {
    const result = [{ id_outlet: 1, tipeHarga: { id_tipe_harga: 3 } }];
    prisma.outlet.findMany.mockResolvedValue(result);

    await expect(service.findAll()).resolves.toBe(result);

    expect(prisma.outlet.findMany).toHaveBeenCalledWith({
      orderBy: { nama_outlet: 'asc' },
      include: { wilayahKanvas: true, tipeHarga: true },
    });
  });

  it('includes the price type in outlet details', async () => {
    const result = { id_outlet: 1, tipeHarga: { id_tipe_harga: 3 } };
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
