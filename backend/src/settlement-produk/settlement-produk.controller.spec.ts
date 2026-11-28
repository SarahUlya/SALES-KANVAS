
import { Test, TestingModule } from '@nestjs/testing';
import { Reflector } from '@nestjs/core';
import { SettlementProdukController } from './settlement-produk.controller';
import { SettlementProdukService } from './settlement-produk.service';

describe('SettlementProdukController', () => {
  let controller: SettlementProdukController;
  let service: {
    findByPlan: jest.Mock;
    create: jest.Mock;
  };

  beforeEach(async () => {
    service = {
      findByPlan: jest.fn(),
      create: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [SettlementProdukController],
      providers: [
        {
          provide: SettlementProdukService,
          useValue: service,
        },
      ],
    }).compile();

    controller = module.get<SettlementProdukController>(
      SettlementProdukController,
    );
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should require settlement-produk:read for findByPlan', () => {
    const permissions = Reflect.getMetadata(
      'permissions',
      SettlementProdukController.prototype.findByPlan,
    );
    expect(permissions).toContain('settlement-produk:read');
  });

  it('should require settlement-produk:write for create', () => {
    const permissions = Reflect.getMetadata(
      'permissions',
      SettlementProdukController.prototype.create,
    );
    expect(permissions).toContain('settlement-produk:write');
  });

  it('should delegate findByPlan to service', async () => {
    const result = [{ id: 1 }];
    service.findByPlan.mockResolvedValue(result);

    await expect(controller.findByPlan(1)).resolves.toBe(result);
    expect(service.findByPlan).toHaveBeenCalledWith(1);
  });

  it('should delegate create to service', async () => {
    const dto = {} as any;
    const result = { id: 1 };
    service.create.mockResolvedValue(result);

    await expect(controller.create(dto)).resolves.toBe(result);
    expect(service.create).toHaveBeenCalledWith(dto);
  });
});
