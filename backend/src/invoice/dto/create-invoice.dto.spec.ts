import { CreateInvoiceDto } from './create-invoice.dto';

describe('CreateInvoiceDto', () => {
  const validInvoice = {
    id_outlet: 8,
    id_rencana: 12,
    tanggal: '2026-11-09',
    status: 'TUNAI',
    detailInvoice: [{ id_produk: 3, id_batch: 31, qty: 2 }],
  };

  it.each(['TUNAI', 'KREDIT'])(
    'accepts %s as the invoice status',
    (status) => {
      expect(
        CreateInvoiceDto.schema.safeParse({
          ...validInvoice,
          status,
        }).success,
      ).toBe(true);
    },
  );

  it.each(['DRAFT', 'SAMPLE', 'LUNAS', 'OTHER'])(
    'rejects %s as the invoice status',
    (status) => {
      expect(
        CreateInvoiceDto.schema.safeParse({
          ...validInvoice,
          status,
        }).success,
      ).toBe(false);
    },
  );

  it('accepts a legacy jenis_transaksi field without using it as status', () => {
    expect(
      CreateInvoiceDto.schema.safeParse({
        ...validInvoice,
        status: 'KREDIT',
        jenis_transaksi: 'SAMPLE',
      }).success,
    ).toBe(true);
  });
});
