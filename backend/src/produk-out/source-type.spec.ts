import { PrismaService } from '../prisma/prisma.service';
import { CreateProdukOutDto } from './dto/create-produk-out.dto';
import { ProdukOutService } from './produk-out.service';

const validProdukOutRequest = {
  id_rencana: 1,
  id_gudang: 1,
  tanggal: '2026-10-26',
  detailProdukOut: [{ id_produk: 1, qty: 1 }],
};

describe('ProdukOut source_type', () => {
  it.each(['TOKO', 'SALES_COUNTER', 'SALES_KANVAS'])(
    'accepts %s on create',
    (source_type) => {
      expect(
        CreateProdukOutDto.schema.safeParse({
          ...validProdukOutRequest,
          source_type,
        }).success,
      ).toBe(true);
    },
  );

  it('rejects PRODUKSI on create', () => {
    expect(
      CreateProdukOutDto.schema.safeParse({
        ...validProdukOutRequest,
        source_type: 'PRODUKSI',
      }).success,
    ).toBe(false);
  });

  it('accepts requests without source_type on create', () => {
    expect(
      CreateProdukOutDto.schema.safeParse(validProdukOutRequest).success,
    ).toBe(true);
  });

  it('passes source_type to Prisma when creating', async () => {
    const create = jest.fn().mockResolvedValue({ id_produk_out: 1 });
    const transaction = {
      rencanaKanvas: {
        findUnique: jest.fn().mockResolvedValue({
          id_rencana: 1,
          status: 'DISETUJUI',
        }),
      },
      stokGudang: {
        findMany: jest.fn().mockResolvedValue([
          { id_batch: 1, stok: 10, batch: { id_produk: 1 } },
        ]),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      produkOut: { create },
      mutasiBatch: { create: jest.fn().mockResolvedValue({}) },
      $queryRaw: jest.fn().mockResolvedValue([{ id_rencana: 1 }]),
    };
    const prisma = {
      $transaction: jest.fn((callback) => callback(transaction)),
    } as unknown as PrismaService;
    const service = new ProdukOutService(prisma);

    await service.create(
      {
        ...validProdukOutRequest,
        source_type: 'SALES_COUNTER',
      },
      1,
      '127.0.0.1',
    );

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ source_type: 'SALES_COUNTER' }),
      }),
    );
  });
});
