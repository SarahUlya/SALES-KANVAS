import { Test, TestingModule } from '@nestjs/testing';
import { SettlementProdukService } from './settlement-produk.service';
import { PrismaService } from '../prisma/prisma.service';

describe('SettlementProdukService', () => {
  let service: SettlementProdukService;
  const prisma = {
    settlementProduk: { findUnique: jest.fn() },
    rencanaKanvas: { findUnique: jest.fn() },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SettlementProdukService,
        {
          provide: PrismaService,
          useValue: prisma,
        },
      ],
    }).compile();

    service = module.get<SettlementProdukService>(SettlementProdukService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('classifies invoice quantities using status, not jenis_transaksi', async () => {
    prisma.settlementProduk.findUnique.mockResolvedValue(null);
    prisma.rencanaKanvas.findUnique.mockResolvedValue({
      id_rencana: 12,
      kasbonProduk: {
        id_kasbon_produk: 5,
        detailKasbonProduk: [
          {
            id_produk: 3,
            qty: 10,
            produk: {
              id_produk: 3,
              nama_produk: 'Produk',
              satuan: 'pcs',
            },
          },
        ],
      },
      invoiceOutlet: [
        {
          id_invoice: 1,
          status: 'TUNAI',
          jenis_transaksi: 'KREDIT',
          detailInvoice: [{ id_produk: 3, qty: 2 }],
        },
        {
          id_invoice: 2,
          status: 'KREDIT',
          jenis_transaksi: 'TUNAI',
          detailInvoice: [{ id_produk: 3, qty: 3 }],
        },
      ],
    });

    await expect(service.findByPlan(12)).resolves.toMatchObject({
      detail: [
        {
          qty_tunai: 2,
          qty_kredit: 3,
          qty_sample: 0,
          qty_sisa_teoritis: 5,
        },
      ],
    });
  });

  it('rejects legacy invoice statuses that are not valid classifications', async () => {
    prisma.settlementProduk.findUnique.mockResolvedValue(null);
    prisma.rencanaKanvas.findUnique.mockResolvedValue({
      id_rencana: 12,
      kasbonProduk: {
        id_kasbon_produk: 5,
        detailKasbonProduk: [],
      },
      invoiceOutlet: [
        {
          id_invoice: 1,
          status: 'DRAFT',
          jenis_transaksi: 'KREDIT',
          detailInvoice: [],
        },
      ],
    });

    await expect(service.findByPlan(12)).rejects.toThrow(
      'Status Invoice #1 belum valid atau belum diisi',
    );
  });
});
