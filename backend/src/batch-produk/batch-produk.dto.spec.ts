import {
  CreateBatchProdukDto,
  UpdateBatchProdukDto,
} from './dto/create-batch-produk.dto';

const validBatch = {
  id_produk: 1,
  expired_date: '2027-01-31',
  stok: 0,
};

describe('Batch Produk expiration date validation', () => {
  it('requires an expiration date when creating a batch', () => {
    expect(CreateBatchProdukDto.schema.safeParse(validBatch).success).toBe(true);
    expect(
      CreateBatchProdukDto.schema.safeParse({
        id_produk: 1,
        stok: 0,
      }).success,
    ).toBe(false);
    expect(
      CreateBatchProdukDto.schema.safeParse({
        ...validBatch,
        expired_date: null,
      }).success,
    ).toBe(false);
  });

  it('does not allow clearing an expiration date when updating a batch', () => {
    expect(UpdateBatchProdukDto.schema.safeParse({}).success).toBe(true);
    expect(
      UpdateBatchProdukDto.schema.safeParse({
        expired_date: '2027-01-31',
      }).success,
    ).toBe(true);
    expect(
      UpdateBatchProdukDto.schema.safeParse({
        expired_date: null,
      }).success,
    ).toBe(false);
  });
});
