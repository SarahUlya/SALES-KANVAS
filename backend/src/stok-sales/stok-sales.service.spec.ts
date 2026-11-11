import { PrismaService } from '../prisma/prisma.service';
import { StokSalesService } from './stok-sales.service';

describe('StokSalesService', () => {
  let service: StokSalesService;
  const prisma = {
    stokSales: {
      findMany: jest.fn(),
      count: jest.fn(),
    },
    mutasiStokSales: {
      findMany: jest.fn(),
      count: jest.fn(),
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    service = new StokSalesService(prisma as unknown as PrismaService);
    prisma.stokSales.findMany.mockResolvedValue([]);
    prisma.stokSales.count.mockResolvedValue(0);
    prisma.mutasiStokSales.findMany.mockResolvedValue([]);
    prisma.mutasiStokSales.count.mockResolvedValue(0);
  });

  it('filters saldo by plan and batch with paginated query', async () => {
    await service.findSaldo({
      id_rencana: 12,
      id_batch: 34,
      page: 2,
      limit: 5,
    });

    expect(prisma.stokSales.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id_rencana: 12, id_batch: 34 },
        skip: 5,
        take: 5,
      }),
    );
    expect(prisma.stokSales.count).toHaveBeenCalledWith({
      where: { id_rencana: 12, id_batch: 34 },
    });
  });

  it('returns mutation history newest first with sources and reversal relations', async () => {
    await service.findMutasi({
      id_rencana: 12,
      id_batch: 34,
      page: 1,
      limit: 10,
    });

    expect(prisma.mutasiStokSales.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id_rencana: 12, id_batch: 34 },
        orderBy: [
          { created_at: 'desc' },
          { id_mutasi_stok_sales: 'desc' },
        ],
        include: expect.objectContaining({
          detailProdukOut: expect.any(Object),
          detailInvoice: expect.any(Object),
          reversalOf: expect.any(Object),
          reversals: expect.any(Object),
        }),
      }),
    );
  });
});
