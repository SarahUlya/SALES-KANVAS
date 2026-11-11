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

  it('accepts requests without source_type on create and update', () => {
    expect(CreateProdukInDto.schema.safeParse(validProdukInRequest).success).toBe(
      true,
    );
    expect(UpdateProdukInDto.schema.safeParse({}).success).toBe(true);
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

  it('omits source_type from update data when not provided', async () => {
    const update = jest.fn().mockResolvedValue({ id_produk_in: 1 });
    const prisma = {
      produkIn: {
        findUnique: jest.fn().mockResolvedValue({
          id_produk_in: 1,
          id_gudang: 1,
          detailProdukIn: [],
        }),
        update,
      },
      stokGudang: { findUnique: jest.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;
    const service = new ProdukInService(prisma);

    await service.update(1, {});

    const updateData = update.mock.calls[0][0].data;
    expect(updateData).not.toHaveProperty('source_type');
  });

  it('passes a new source_type to Prisma when updating', async () => {
    const update = jest.fn().mockResolvedValue({ id_produk_in: 1 });
    const prisma = {
      produkIn: {
        findUnique: jest.fn().mockResolvedValue({
          id_produk_in: 1,
          id_gudang: 1,
          detailProdukIn: [],
        }),
        update,
      },
      stokGudang: { findUnique: jest.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;
    const service = new ProdukInService(prisma);

    await service.update(1, { source_type: 'TOKO' });

    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ source_type: 'TOKO' }),
      }),
    );
  });
});
