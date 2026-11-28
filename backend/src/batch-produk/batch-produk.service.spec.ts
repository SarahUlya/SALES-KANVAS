
import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { BatchProdukService } from './batch-produk.service';
import { PrismaService } from '../prisma/prisma.service';

describe('BatchProdukService', () => {
  let service: BatchProdukService;

  const prismaMock = {
    batchProduk: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    stokGudang: {
      findMany: jest.fn(),
    },
  };

  const batchMock = {
    id_batch: 1,
    id_produk: 10,
    kode_batch: 'BATCH-001',
    expired_date: new Date('2027-12-31'),
    stok: 200,
    produk: {
      id_produk: 10,
      nama_produk: 'Produk Test',
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BatchProdukService,
        {
          provide: PrismaService,
          useValue: prismaMock,
        },
      ],
    }).compile();

    service = module.get<BatchProdukService>(BatchProdukService);
  });

  describe('create', () => {
    it('should create batch with initial stock', async () => {
      const dto = {
        id_produk: 10,
        kode_batch: 'BATCH-001',
        expired_date: '2027-12-31',
        stok: 200,
      };

      prismaMock.batchProduk.create.mockResolvedValue(batchMock);

      const result = await service.create(dto);

      expect(prismaMock.batchProduk.create).toHaveBeenCalledWith({
        data: {
          id_produk: 10,
          kode_batch: 'BATCH-001',
          expired_date: new Date('2027-12-31'),
          stok: 200,
        },
        include: {
          produk: true,
        },
      });

      expect(result).toEqual(batchMock);
    });
  });

  describe('findAll', () => {
    it('should return all batches ordered by descending id', async () => {
      prismaMock.batchProduk.findMany.mockResolvedValue([batchMock]);

      const result = await service.findAll();

      expect(prismaMock.batchProduk.findMany).toHaveBeenCalledWith({
        orderBy: { id_batch: 'desc' },
        include: { produk: true },
      });

      expect(result).toEqual([batchMock]);
    });
  });

  describe('findStokGudang', () => {
    it('should return stock by warehouse', async () => {
      const stokGudang = [
        {
          id_batch: 1,
          id_gudang: 2,
          stok: 150,
        },
      ];

      prismaMock.stokGudang.findMany.mockResolvedValue(stokGudang);

      const result = await service.findStokGudang(2);

      expect(prismaMock.stokGudang.findMany).toHaveBeenCalledWith({
        where: { id_gudang: 2 },
        select: {
          id_batch: true,
          id_gudang: true,
          stok: true,
        },
      });

      expect(result).toEqual(stokGudang);
    });
  });

  describe('findOne', () => {
    it('should return batch by id', async () => {
      prismaMock.batchProduk.findUnique.mockResolvedValue(batchMock);

      const result = await service.findOne(1);

      expect(prismaMock.batchProduk.findUnique).toHaveBeenCalledWith({
        where: { id_batch: 1 },
        include: { produk: true },
      });

      expect(result).toEqual(batchMock);
    });

    it('should throw NotFoundException when batch does not exist', async () => {
      prismaMock.batchProduk.findUnique.mockResolvedValue(null);

      await expect(service.findOne(999)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('update', () => {
    it('should update batch information without changing initial stock', async () => {
      const dto = {
        kode_batch: 'BATCH-UPDATED',
        expired_date: '2028-01-31',
      };

      prismaMock.batchProduk.findUnique.mockResolvedValue(batchMock);
      prismaMock.batchProduk.update.mockResolvedValue({
        ...batchMock,
        kode_batch: 'BATCH-UPDATED',
        expired_date: new Date('2028-01-31'),
      });

      const result = await service.update(1, dto);

      expect(prismaMock.batchProduk.update).toHaveBeenCalledWith({
        where: { id_batch: 1 },
        data: {
          kode_batch: 'BATCH-UPDATED',
          expired_date: new Date('2028-01-31'),
        },
        include: { produk: true },
      });

      expect(
        prismaMock.batchProduk.update.mock.calls[0][0].data,
      ).not.toHaveProperty('stok');

      expect(result.kode_batch).toBe('BATCH-UPDATED');
    });

    it('should throw NotFoundException when batch does not exist', async () => {
      prismaMock.batchProduk.findUnique.mockResolvedValue(null);

      await expect(
        service.update(999, { kode_batch: 'UPDATED' }),
      ).rejects.toThrow(NotFoundException);

      expect(prismaMock.batchProduk.update).not.toHaveBeenCalled();
    });
  });
});
