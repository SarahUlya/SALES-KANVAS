
import { Test, TestingModule } from '@nestjs/testing';
import { Reflector } from '@nestjs/core';
import { MutasiBatchController } from './mutasi-batch.controller';
import { MutasiBatchService } from './mutasi-batch.service';

describe('MutasiBatchController', () => {
  let controller: MutasiBatchController;
  let service: jest.Mocked<Pick<MutasiBatchService, 'findAll' | 'findOne'>>;

  beforeEach(async () => {
    service = {
      findAll: jest.fn(),
      findOne: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [MutasiBatchController],
      providers: [
        {
          provide: MutasiBatchService,
          useValue: service,
        },
      ],
    }).compile();

    controller = module.get<MutasiBatchController>(MutasiBatchController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should require mutasi-batch:read for findAll', () => {
    const permissions = Reflect.getMetadata(
      'permissions',
      MutasiBatchController.prototype.findAll,
    );
    expect(permissions).toContain('mutasi-batch:read');
  });

  it('should require mutasi-batch:read for findOne', () => {
    const permissions = Reflect.getMetadata(
      'permissions',
      MutasiBatchController.prototype.findOne,
    );
    expect(permissions).toContain('mutasi-batch:read');
  });

  it('should delegate findAll to service', () => {
    const result = [{ id_mutasi_batch: 1 }];
    service.findAll.mockReturnValue(result as any);

    expect(controller.findAll()).toBe(result);
    expect(service.findAll).toHaveBeenCalledTimes(1);
  });

  it('should delegate findOne to service', () => {
    const result = { id_mutasi_batch: 1 };
    service.findOne.mockReturnValue(result as any);

    expect(controller.findOne(1)).toBe(result);
    expect(service.findOne).toHaveBeenCalledWith(1);
  });
});
