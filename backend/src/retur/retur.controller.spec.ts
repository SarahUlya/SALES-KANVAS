
import { Test, TestingModule } from '@nestjs/testing';
import { Reflector } from '@nestjs/core';
import { ReturController } from './retur.controller';
import { ReturService } from './retur.service';

describe('ReturController', () => {
  let controller: ReturController;
  let service: {
    create: jest.Mock;
    findAll: jest.Mock;
    findOne: jest.Mock;
    update: jest.Mock;
    remove: jest.Mock;
  };

  beforeEach(async () => {
    service = {
      create: jest.fn(),
      findAll: jest.fn(),
      findOne: jest.fn(),
      update: jest.fn(),
      remove: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ReturController],
      providers: [
        {
          provide: ReturService,
          useValue: service,
        },
      ],
    }).compile();

    controller = module.get<ReturController>(ReturController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should require retur:write for create', () => {
    const permissions = Reflect.getMetadata(
      'permissions',
      ReturController.prototype.create,
    );
    expect(permissions).toContain('retur:write');
  });

  it('should require retur:read for findAll', () => {
    const permissions = Reflect.getMetadata(
      'permissions',
      ReturController.prototype.findAll,
    );
    expect(permissions).toContain('retur:read');
  });

  it('should require retur:read for findOne', () => {
    const permissions = Reflect.getMetadata(
      'permissions',
      ReturController.prototype.findOne,
    );
    expect(permissions).toContain('retur:read');
  });

  it('should require retur:write for update', () => {
    const permissions = Reflect.getMetadata(
      'permissions',
      ReturController.prototype.update,
    );
    expect(permissions).toContain('retur:write');
  });

  it('should require retur:write for remove', () => {
    const permissions = Reflect.getMetadata(
      'permissions',
      ReturController.prototype.remove,
    );
    expect(permissions).toContain('retur:write');
  });

  it('should delegate create to service', () => {
    const dto = {} as any;
    const result = { id: 1 };
    service.create.mockReturnValue(result);

    expect(controller.create(dto)).toBe(result);
    expect(service.create).toHaveBeenCalledWith(dto);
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

  it('should delegate update to service', () => {
    const dto = {} as any;
    const result = { id: 1 };
    service.update.mockReturnValue(result);

    expect(controller.update(1, dto)).toBe(result);
    expect(service.update).toHaveBeenCalledWith(1, dto);
  });

  it('should delegate remove to service', () => {
    const result = { id: 1 };
    service.remove.mockReturnValue(result);

    expect(controller.remove(1)).toBe(result);
    expect(service.remove).toHaveBeenCalledWith(1);
  });
});
