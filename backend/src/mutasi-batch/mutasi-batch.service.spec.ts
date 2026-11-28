
import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { MutasiBatchService } from './mutasi-batch.service';
import { PrismaService } from '../prisma/prisma.service';

describe('MutasiBatchService', () => {
  let service: MutasiBatchService;

  const prismaMock = {
    mutasiBatch: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MutasiBatchService,
        {
          provide: PrismaService,
          useValue: prismaMock,
        },
      ],
    }).compile();

    service = module.get<MutasiBatchService>(MutasiBatchService);
  });

  describe('findAll', () => {
    it('should return all mutation records ordered by latest ID', async () => {
      const mockData = [
        { id_mutasi: 2, stok_masuk: 10, stok_keluar: 0 },
        { id_mutasi: 1, stok_masuk: 0, stok_keluar: 5 },
      ];

      prismaMock.mutasiBatch.findMany.mockResolvedValue(mockData);

      const result = await service.findAll();

      expect(result).toEqual(mockData);
      expect(prismaMock.mutasiBatch.findMany).toHaveBeenCalledWith({
        orderBy: { id_mutasi: 'desc' },
        include: {
          produk: true,
          gudang: true,
          batch: true,
        },
      });
    });
  });

  describe('findOne', () => {
    it('should return mutation detail when record exists', async () => {
      const mockData = {
        id_mutasi: 1,
        stok_masuk: 10,
        stok_keluar: 0,
        produk: { id_produk: 1 },
        gudang: { id_gudang: 1 },
        batch: { id_batch: 1 },
      };

      prismaMock.mutasiBatch.findUnique.mockResolvedValue(mockData);

      const result = await service.findOne(1);

      expect(result).toEqual(mockData);
      expect(prismaMock.mutasiBatch.findUnique).toHaveBeenCalledWith({
        where: { id_mutasi: 1 },
        include: {
          produk: true,
          gudang: true,
          batch: true,
        },
      });
    });

    it('should throw NotFoundException when record does not exist', async () => {
      prismaMock.mutasiBatch.findUnique.mockResolvedValue(null);

      await expect(service.findOne(999)).rejects.toThrow(
        NotFoundException,
      );
      await expect(service.findOne(999)).rejects.toThrow(
        'Mutasi Batch tidak ditemukan',
      );
    });
  });
});
