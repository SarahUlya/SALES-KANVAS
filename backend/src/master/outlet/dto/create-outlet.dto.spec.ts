import {
  CreateOutletSchema,
  UpdateOutletSchema,
} from './create-outlet.dto';

describe('Outlet DTO schemas', () => {
  const validOutlet = {
    id_wilayah: 1,
    id_tipe_harga: 1,
    nama_outlet: 'Outlet',
  };

  it('requires a price type when creating an outlet', () => {
    const { id_tipe_harga: _idTipeHarga, ...withoutPriceType } = validOutlet;

    expect(CreateOutletSchema.safeParse(withoutPriceType).success).toBe(false);
    expect(CreateOutletSchema.safeParse(validOutlet).success).toBe(true);
  });

  it.each([null, '', 0, -1, 1.5])(
    'rejects invalid price type update value %p',
    (id_tipe_harga) => {
      expect(
        UpdateOutletSchema.safeParse({ id_tipe_harga }).success,
      ).toBe(false);
    },
  );

  it('allows omitting the price type in a partial update', () => {
    expect(UpdateOutletSchema.safeParse({ nama_outlet: 'Outlet Baru' }).success)
      .toBe(true);
  });
});
