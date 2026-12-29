import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ProdukOutService } from '../produk-out/produk-out.service';
import { UpdateKasbonProdukSchema } from './dto/update-kasbon_produk.dto';
import { KasbonProdukService } from './kasbon_produk.service';

describe('KasbonProdukService', () => {
  let service: KasbonProdukService;
  const mockPrismaService = {
    $transaction: jest.fn(),
    $queryRaw: jest.fn(),
    kasbonProduk: {
      findUnique: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
  };
  const mockProdukOutService = {
    createFromKasbon: jest.fn(),
  };

  beforeEach(async () => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
    mockPrismaService.$transaction.mockImplementation(
      (callback: (tx: typeof mockPrismaService) => Promise<unknown>) =>
        callback(mockPrismaService),
    );
    mockPrismaService.$queryRaw.mockResolvedValue([
      { id_kasbon_produk: 1 },
    ]);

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
    mockPrismaService.kasbonProduk.findUnique
      .mockResolvedValueOnce({ id_rencana: 3 })
      .mockResolvedValueOnce({
      id_kasbon_produk: 1,
      id_rencana: 3,
      status: 'DRAFT',
      });

    mockPrismaService.kasbonProduk.update.mockResolvedValue({
      id_kasbon_produk: 1,
    });

    await service.update(1, { keterangan: 'Updated' });

    expect(mockPrismaService.$queryRaw).toHaveBeenCalledTimes(2);
    expect(mockPrismaService.$queryRaw.mock.calls[0][1]).toBe(3);
    expect(
      mockPrismaService.$queryRaw.mock.invocationCallOrder[0],
    ).toBeLessThan(mockPrismaService.$queryRaw.mock.invocationCallOrder[1]);
    expect(
      mockPrismaService.$queryRaw.mock.invocationCallOrder[1],
    ).toBeLessThan(
      mockPrismaService.kasbonProduk.findUnique.mock.invocationCallOrder[1],
    );
    expect(mockPrismaService.kasbonProduk.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id_kasbon_produk: 1 },
        data: { keterangan: 'Updated' },
      }),
    );
  });

  it('locks and rereads a Kasbon without a Plan before updating it', async () => {
    mockPrismaService.kasbonProduk.findUnique
      .mockResolvedValueOnce({ id_rencana: null })
      .mockResolvedValueOnce({
        id_kasbon_produk: 1,
        id_rencana: null,
        status: 'DRAFT',
      });
    mockPrismaService.kasbonProduk.update.mockResolvedValue({
      id_kasbon_produk: 1,
    });

    await service.update(1, { keterangan: 'Updated' });

    expect(mockPrismaService.$queryRaw).toHaveBeenCalledTimes(1);
    expect(mockPrismaService.kasbonProduk.findUnique).toHaveBeenCalledTimes(2);
    expect(
      mockPrismaService.$queryRaw.mock.invocationCallOrder[0],
    ).toBeLessThan(
      mockPrismaService.kasbonProduk.findUnique.mock.invocationCallOrder[1],
    );
    expect(mockPrismaService.kasbonProduk.update).toHaveBeenCalled();
  });

  it('approves a DRAFT Kasbon and returns its relations', async () => {
    const sourceBon = { id_rencana: 3 };
    const draftBon = {
      id_kasbon_produk: 1,
      id_rencana: 3,
      status: 'DRAFT',
    };
    const approvedBon = {
      id_kasbon_produk: 1,
      id_rencana: 3,
      status: 'DISETUJUI',
      detailKasbonProduk: [],
    };
    mockPrismaService.kasbonProduk.findUnique
      .mockResolvedValueOnce(sourceBon)
      .mockResolvedValueOnce(draftBon)
      .mockResolvedValueOnce(approvedBon);
    mockPrismaService.kasbonProduk.updateMany.mockResolvedValue({ count: 1 });

    await expect(service.approve(1)).resolves.toEqual(approvedBon);

    expect(mockPrismaService.$transaction).toHaveBeenCalledTimes(1);
    expect(mockPrismaService.$queryRaw).toHaveBeenCalledTimes(2);
    expect(mockPrismaService.$queryRaw.mock.calls[0][1]).toBe(3);
    expect(
      mockPrismaService.$queryRaw.mock.invocationCallOrder[0],
    ).toBeLessThan(mockPrismaService.$queryRaw.mock.invocationCallOrder[1]);
    expect(
      mockPrismaService.$queryRaw.mock.invocationCallOrder[1],
    ).toBeLessThan(
      mockPrismaService.kasbonProduk.findUnique.mock.invocationCallOrder[1],
    );
    expect(mockPrismaService.kasbonProduk.updateMany).toHaveBeenCalledWith({
      where: { id_kasbon_produk: 1, status: 'DRAFT' },
      data: { status: 'DISETUJUI' },
    });
    expect(mockPrismaService.kasbonProduk.findUnique).toHaveBeenLastCalledWith({
      where: { id_kasbon_produk: 1 },
      include: {
        karyawan: true,
        rencanaKanvas: true,
        detailKasbonProduk: {
          include: { produk: true },
        },
      },
    });
  });

  it('locks and rereads a Kasbon without a Plan before approving it', async () => {
    mockPrismaService.kasbonProduk.findUnique
      .mockResolvedValueOnce({ id_rencana: null })
      .mockResolvedValueOnce({
        id_kasbon_produk: 1,
        id_rencana: null,
        status: 'DRAFT',
      })
      .mockResolvedValueOnce({
        id_kasbon_produk: 1,
        id_rencana: null,
        status: 'DISETUJUI',
      });
    mockPrismaService.kasbonProduk.updateMany.mockResolvedValue({ count: 1 });

    await service.approve(1);

    expect(mockPrismaService.$queryRaw).toHaveBeenCalledTimes(1);
    expect(mockPrismaService.kasbonProduk.findUnique).toHaveBeenCalledTimes(3);
    expect(
      mockPrismaService.$queryRaw.mock.invocationCallOrder[0],
    ).toBeLessThan(
      mockPrismaService.kasbonProduk.findUnique.mock.invocationCallOrder[1],
    );
    expect(
      mockPrismaService.kasbonProduk.findUnique.mock.invocationCallOrder[1],
    ).toBeLessThan(
      mockPrismaService.kasbonProduk.updateMany.mock.invocationCallOrder[0],
    );
  });

  it('returns 404 when approving a Kasbon that does not exist', async () => {
    mockPrismaService.kasbonProduk.findUnique.mockResolvedValue(null);

    await expect(service.approve(99)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(mockPrismaService.kasbonProduk.updateMany).not.toHaveBeenCalled();
  });

  it('rejects approval when the Kasbon is not DRAFT', async () => {
    mockPrismaService.kasbonProduk.findUnique
      .mockResolvedValueOnce({ id_rencana: 3 })
      .mockResolvedValueOnce({
        id_kasbon_produk: 1,
        id_rencana: 3,
        status: 'DISETUJUI',
      });

    await expect(service.approve(1)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(mockPrismaService.kasbonProduk.updateMany).not.toHaveBeenCalled();
  });

  it('rejects approval if the Kasbon status changes concurrently', async () => {
    mockPrismaService.kasbonProduk.findUnique
      .mockResolvedValueOnce({ id_rencana: 3 })
      .mockResolvedValueOnce({
        id_kasbon_produk: 1,
        id_rencana: 3,
        status: 'DRAFT',
      });
    mockPrismaService.kasbonProduk.updateMany.mockResolvedValue({ count: 0 });

    await expect(service.approve(1)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(mockPrismaService.kasbonProduk.updateMany).toHaveBeenCalledWith({
      where: { id_kasbon_produk: 1, status: 'DRAFT' },
      data: { status: 'DISETUJUI' },
    });
    expect(mockPrismaService.kasbonProduk.findUnique).toHaveBeenCalledTimes(2);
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

  it('rejects updating if Kasbon status changed before its row lock', async () => {
    mockPrismaService.kasbonProduk.findUnique
      .mockResolvedValueOnce({ id_rencana: 3 })
      .mockResolvedValueOnce({
        id_kasbon_produk: 1,
        id_rencana: 3,
        status: 'DISETUJUI',
      });

    await expect(
      service.update(1, { keterangan: 'Updated' }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(mockPrismaService.kasbonProduk.update).not.toHaveBeenCalled();
  });

  it('rejects if the Kasbon Plan changes between pre-read and row lock', async () => {
    mockPrismaService.kasbonProduk.findUnique
      .mockResolvedValueOnce({ id_rencana: 3 })
      .mockResolvedValueOnce({
        id_kasbon_produk: 1,
        id_rencana: 4,
        status: 'DRAFT',
      });

    await expect(
      service.update(1, { keterangan: 'Updated' }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(mockPrismaService.kasbonProduk.update).not.toHaveBeenCalled();
    expect(mockPrismaService.$queryRaw.mock.calls[0][1]).toBe(3);
  });
});