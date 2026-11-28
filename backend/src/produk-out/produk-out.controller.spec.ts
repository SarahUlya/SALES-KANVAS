
import { Test, TestingModule } from '@nestjs/testing';
import { Reflector } from '@nestjs/core';
import { ProdukOutController } from './produk-out.controller';
import { ProdukOutService } from './produk-out.service';

describe('ProdukOutController', () => {
  let controller: ProdukOutController;
  let service: {
    create: jest.Mock;
    cancel: jest.Mock;
    findAll: jest.Mock;
    findOne: jest.Mock;
  };

  beforeEach(async () => {
    service = {
      create: jest.fn(),
      cancel: jest.fn(),
      findAll: jest.fn(),
      findOne: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ProdukOutController],
      providers: [
        { provide: ProdukOutService, useValue: service },
      ],
    }).compile();

    controller = module.get<ProdukOutController>(ProdukOutController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should require produk-out:write for create', () => {
    const permissions = Reflect.getMetadata(
      'permissions',
      ProdukOutController.prototype.create,
    );
    expect(permissions).toContain('produk-out:write');
  });

  it('should require produk-out:cancel for cancel', () => {
    const permissions = Reflect.getMetadata(
      'permissions',
      ProdukOutController.prototype.cancel,
    );
    expect(permissions).toContain('produk-out:cancel');
  });

  it('should require produk-out:read for findAll', () => {
    const permissions = Reflect.getMetadata(
      'permissions',
      ProdukOutController.prototype.findAll,
    );
    expect(permissions).toContain('produk-out:read');
  });

  it('should require produk-out:read for findOne', () => {
    const permissions = Reflect.getMetadata(
      'permissions',
      ProdukOutController.prototype.findOne,
    );
    expect(permissions).toContain('produk-out:read');
  });

  it('should delegate create to service', () => {
    const dto = {} as any;
    const user = { id_user: 7 } as any;
    const result = { id: 1 };
    service.create.mockReturnValue(result);

    expect(controller.create(dto, user, '127.0.0.1')).toBe(result);
    expect(service.create).toHaveBeenCalledWith(dto, 7, '127.0.0.1');
  });

  it('should delegate cancel to service', () => {
    const result = { id: 1 };
    service.cancel.mockReturnValue(result);

    expect(controller.cancel(1)).toBe(result);
    expect(service.cancel).toHaveBeenCalledWith(1);
  });

  it('should delegate findAll to service', () => {
    const result = [{ id: 1 }];
    service.findAll.mockReturnValue(result);

    expect(controller.findAll()).toBe(result);
    expect(service.findAll).toHaveBeenCalledTimes(1);
  });

  it('should delegate findOne to service', () => {
    const result = { id: 1 };
    service.findOne.mockReturnValue(result);

    expect(controller.findOne(1)).toBe(result);
    expect(service.findOne).toHaveBeenCalledWith(1);
  });
});
