import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ProdukOutService } from '../produk-out/produk-out.service';
import { UpdateKasbonProdukSchema } from './dto/update-kasbon_produk.dto';
import { KasbonProdukService } from './kasbon_produk.service';

describe('KasbonProdukService', () => {
  let service: KasbonProdukService;
  const mockPrismaService = {
    kasbonProduk: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  };
  const mockProdukOutService = {
    createFromKasbon: jest.fn(),
  };

  beforeEach(async () => {
    jest.restoreAllMocks();
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        KasbonProdukService,
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
        {
          provide: ProdukOutService,
          useValue: mockProdukOutService,
        },
      ],
    }).compile();

    service = module.get<KasbonProdukService>(KasbonProdukService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('rejects identity and Plan changes in Kasbon Produk update payloads', () => {
    const result = UpdateKasbonProdukSchema.safeParse({
      id_karyawan: 2,
      id_rencana: 3,
      keterangan: 'Updated',
    });

    expect(result.success).toBe(false);
  });

  it('updates Kasbon Produk successfully', async () => {
    jest.spyOn(service, 'findOne').mockResolvedValue({
      id_kasbon_produk: 1,
      status: 'DRAFT',
    } as never);

    mockPrismaService.kasbonProduk.update.mockResolvedValue({
      id_kasbon_produk: 1,
    });

    await service.update(1, { keterangan: 'Updated' });

    expect(mockPrismaService.kasbonProduk.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id_kasbon_produk: 1 },
        data: { keterangan: 'Updated' },
      }),
    );
  });

  it('delegates onloading to Produk Out service', async () => {
    mockProdukOutService.createFromKasbon.mockResolvedValue({
      id_produk_out: 7,
    });

    await expect(service.onloading(1, 2)).resolves.toEqual({
      id_produk_out: 7,
    });

    expect(mockProdukOutService.createFromKasbon).toHaveBeenCalledWith(1, 2);
  });

  it('retains the existing status validation for Kasbon Produk updates', async () => {
    jest.spyOn(service, 'findOne').mockResolvedValue({
      id_kasbon_produk: 1,
      status: 'DISETUJUI',
    } as never);

    await expect(
      service.update(1, { keterangan: 'Updated' }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(mockPrismaService.kasbonProduk.update).not.toHaveBeenCalled();
  });
});