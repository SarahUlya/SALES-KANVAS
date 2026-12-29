import { Test, TestingModule } from '@nestjs/testing';
import { ProdukHargaController } from './produk-harga.controller';
import { ProdukHargaService } from './produk-harga.service';
import { MethodNotAllowedException } from '@nestjs/common';

describe('ProdukHargaController', () => {
  let controller: ProdukHargaController;
  const service = {
    create: jest.fn(),
    findAll: jest.fn(),
    findOne: jest.fn(),
    updateForProduct: jest.fn(),
    rejectSingleRowUpdate: jest.fn(),
    remove: jest.fn(),
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ProdukHargaController],
      providers: [{ provide: ProdukHargaService, useValue: service }],
    }).compile();

    controller = module.get<ProdukHargaController>(ProdukHargaController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('routes aggregate creation to the service', () => {
    const dto = { id_produk: 3, daftar_harga: [] };
    controller.create(dto);

    expect(service.create).toHaveBeenCalledWith(dto);
  });

  it('routes aggregate updates by product ID', () => {
    const dto = { daftar_harga: [] };
    controller.updateForProduct(3, dto);

    expect(service.updateForProduct).toHaveBeenCalledWith(3, dto);
  });

  it('rejects legacy one-row update and delete endpoints', () => {
    service.rejectSingleRowUpdate.mockImplementation(() => {
      throw new MethodNotAllowedException();
    });
    service.remove.mockImplementation(() => {
      throw new MethodNotAllowedException();
    });

    expect(() => controller.update(1)).toThrow(MethodNotAllowedException);
    expect(() => controller.remove(1)).toThrow(MethodNotAllowedException);
    expect(service.rejectSingleRowUpdate).toHaveBeenCalledWith(1);
    expect(service.remove).toHaveBeenCalledWith(1);
  });
});
