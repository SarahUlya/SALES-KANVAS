import {
  CreateProdukHargaSchema,
} from './create-produk-harga.dto';
import { UpdateProdukHargaSchema } from './update-produk-harga.dto';

describe('Produk Harga aggregate DTO schemas', () => {
  const fullPriceList = [
    { id_tipe_harga: 1, harga: 100 },
    { id_tipe_harga: 2, harga: 150 },
  ];

  it('accepts product creation and update with a list of prices', () => {
    expect(
      CreateProdukHargaSchema.safeParse({
        id_produk: 3,
        daftar_harga: fullPriceList,
      }).success,
    ).toBe(true);
    expect(
      UpdateProdukHargaSchema.safeParse({
        daftar_harga: fullPriceList,
      }).success,
    ).toBe(true);
  });

  it.each([0, -1])('rejects a price of %s', (harga) => {
    expect(
      CreateProdukHargaSchema.safeParse({
        id_produk: 3,
        daftar_harga: [
          { id_tipe_harga: 1, harga },
          fullPriceList[1],
        ],
      }).success,
    ).toBe(false);
  });

  it('rejects nonpositive product or price type IDs', () => {
    expect(
      CreateProdukHargaSchema.safeParse({
        id_produk: 0,
        daftar_harga: fullPriceList,
      }).success,
    ).toBe(false);
    expect(
      UpdateProdukHargaSchema.safeParse({
        daftar_harga: [{ id_tipe_harga: -1, harga: 100 }],
      }).success,
    ).toBe(false);
  });

  it('rejects the legacy one-price request shape', () => {
    expect(
      CreateProdukHargaSchema.safeParse({
        id_produk: 3,
        id_tipe_harga: 1,
        harga: 100,
      }).success,
    ).toBe(false);
  });
});
