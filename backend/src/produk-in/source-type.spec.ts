import { PrismaService } from '../prisma/prisma.service';
import { CreateProdukInDto, UpdateProdukInDto } from './dto/create-produk-in.dto';
import { ProdukInService } from './produk-in.service';

const validProdukInRequest = {
  id_gudang: 1,
  tanggal: '2026-10-26',
  jenis_transaksi: 'PEMBELIAN',
  detailProdukIn: [{ id_produk: 1, id_batch: 1, qty: 1 }],
};

describe('ProdukIn source_type', () => {
  it.each(['PRODUKSI', 'SALES_KANVAS', 'TOKO'])(
    'accepts %s on create and update',
    (source_type) => {
      expect(
        CreateProdukInDto.schema.safeParse({
          ...validProdukInRequest,
          source_type,
        }).success,
      ).toBe(true);
      expect(UpdateProdukInDto.schema.safeParse({ source_type }).success).toBe(
        true,
      );
    },
  );

  it('rejects SALES_COUNTER on create and update', () => {
    expect(
      CreateProdukInDto.schema.safeParse({
        ...validProdukInRequest,
        source_type: 'SALES_COUNTER',
      }).success,
    ).toBe(false);
    expect(
      UpdateProdukInDto.schema.safeParse({ source_type: 'SALES_COUNTER' })
        .success,
    ).toBe(false);
  });

  it('requires source_type on create but allows it to be omitted on update', () => {
    expect(
      CreateProdukInDto.schema.safeParse(validProdukInRequest).success,
    ).toBe(false);

    expect(
      UpdateProdukInDto.schema.safeParse({}).success,
    ).toBe(true);
  });

  it('passes source_type to Prisma when creating', async () => {
    const create = jest.fn().mockResolvedValue({
      id_produk_in: 1,
      detailProdukIn: [
        {
          id_detail_in: 1,
          id_produk: 1,
          id_batch: 1,
          id_detail_out: null,
          qty: 1,
        },
      ],
    });
    const transaction = {
      batchProduk: {
        findUnique: jest.fn().mockResolvedValue({
          id_batch: 1,
          id_produk: 1,
          stok: 10,
        }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      produkIn: { create },
      stokGudang: { upsert: jest.fn().mockResolvedValue({}) },
      mutasiBatch: { create: jest.fn().mockResolvedValue({}) },
    };
    const prisma = {
      $transaction: jest.fn((callback) => callback(transaction)),
    } as unknown as PrismaService;
    const service = new ProdukInService(prisma);

    await service.create({
      ...validProdukInRequest,
      source_type: 'PRODUKSI',
    });

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ source_type: 'PRODUKSI' }),
      }),
    );
  });
});
