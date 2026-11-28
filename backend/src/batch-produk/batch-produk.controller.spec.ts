
import { Test, TestingModule } from '@nestjs/testing';
import { BatchProdukController } from './batch-produk.controller';
import { BatchProdukService } from './batch-produk.service';
import { PERMISSIONS_KEY } from '../common/decorators/require-permission.decorator';

describe('BatchProdukController', () => {
  let controller: BatchProdukController;

  const batchProdukService = {
    create: jest.fn(),
    findAll: jest.fn(),
    findStokGudang: jest.fn(),
    findOne: jest.fn(),
    update: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [BatchProdukController],
      providers: [
        {
          provide: BatchProdukService,
          useValue: batchProdukService,
        },
      ],
    }).compile();

    controller = module.get<BatchProdukController>(BatchProdukController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('requires batch-produk:write permission for create and update', () => {
    expect(
      Reflect.getMetadata(PERMISSIONS_KEY, BatchProdukController.prototype.create),
    ).toEqual(['batch-produk:write']);

    expect(
      Reflect.getMetadata(PERMISSIONS_KEY, BatchProdukController.prototype.update),
    ).toEqual(['batch-produk:write']);
  });

  it('requires batch-produk:read permission for read endpoints', () => {
    expect(
      Reflect.getMetadata(PERMISSIONS_KEY, BatchProdukController.prototype.findAll),
    ).toEqual(['batch-produk:read']);

    expect(
      Reflect.getMetadata(PERMISSIONS_KEY, BatchProdukController.prototype.findOne),
    ).toEqual(['batch-produk:read']);

    expect(
      Reflect.getMetadata(PERMISSIONS_KEY, BatchProdukController.prototype.findStokGudang),
    ).toEqual(['batch-produk:read']);
  });

  it('delegates create to service', () => {
    const dto = { nama_batch: 'Batch Test' } as any;

    controller.create(dto);

    expect(batchProdukService.create).toHaveBeenCalledWith(dto);
  });

  it('delegates findAll to service', () => {
    controller.findAll();

    expect(batchProdukService.findAll).toHaveBeenCalled();
  });

  it('delegates findStokGudang to service', () => {
    controller.findStokGudang(1);

    expect(batchProdukService.findStokGudang).toHaveBeenCalledWith(1);
  });

  it('delegates findOne to service', () => {
    controller.findOne(1);

    expect(batchProdukService.findOne).toHaveBeenCalledWith(1);
  });

  it('delegates update to service', () => {
    const dto = { nama_batch: 'Batch Updated' } as any;

    controller.update(1, dto);

    expect(batchProdukService.update).toHaveBeenCalledWith(1, dto);
  });
});
