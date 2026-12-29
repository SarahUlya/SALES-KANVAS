import {
  CreateTipeHargaSchema,
  SetTipeHargaStatusSchema,
  UpdateTipeHargaSchema,
} from './create-tipe-harga.dto';

describe('TipeHarga DTO schemas', () => {
  it.each(['NORMAL', 'PROMO', 'MEMBER', 'SUMBANGAN', 'VIP Gold'])(
    'accepts a dynamic name %s',
    (nama_tipe) => {
      expect(CreateTipeHargaSchema.safeParse({ nama_tipe }).success).toBe(true);
      expect(UpdateTipeHargaSchema.safeParse({ nama_tipe }).success).toBe(true);
    },
  );

  it('normalizes leading, trailing, and repeated whitespace', () => {
    expect(
      CreateTipeHargaSchema.parse({ nama_tipe: '  VIP   Gold  ' }).nama_tipe,
    ).toBe('VIP Gold');
  });

  it.each(['', '   ', 'x'.repeat(51)])(
    'rejects invalid name %p',
    (nama_tipe) => {
      expect(CreateTipeHargaSchema.safeParse({ nama_tipe }).success).toBe(
        false,
      );
    },
  );

  it('rejects an empty update', () => {
    expect(UpdateTipeHargaSchema.safeParse({}).success).toBe(false);
  });

  it.each([true, false])('accepts an explicit active status %s', (is_active) => {
    expect(SetTipeHargaStatusSchema.safeParse({ is_active }).success).toBe(
      true,
    );
  });

  it('rejects a non-boolean active status', () => {
    expect(
      SetTipeHargaStatusSchema.safeParse({ is_active: 'false' }).success,
    ).toBe(false);
  });

  it('rejects extra fields in the status payload', () => {
    expect(
      SetTipeHargaStatusSchema.safeParse({
        is_active: true,
        nama_tipe: 'VIP',
      }).success,
    ).toBe(false);
  });
});
