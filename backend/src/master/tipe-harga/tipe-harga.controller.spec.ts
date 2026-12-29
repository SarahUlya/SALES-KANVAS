
import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  MethodNotAllowedException,
} from '@nestjs/common';
import { TipeHargaController } from './tipe-harga.controller';
import { TipeHargaService } from './tipe-harga.service';

describe('TipeHargaController', () => {
  let controller: TipeHargaController;
  let service: {
    create: jest.Mock;
    findAll: jest.Mock;
    findOne: jest.Mock;
    update: jest.Mock;
    setActive: jest.Mock;
    remove: jest.Mock;
  };

  beforeEach(async () => {
    service = {
      create: jest.fn(),
      findAll: jest.fn(),
      findOne: jest.fn(),
      update: jest.fn(),
      setActive: jest.fn(),
      remove: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [TipeHargaController],
      providers: [{ provide: TipeHargaService, useValue: service }],
    }).compile();

    controller = module.get<TipeHargaController>(TipeHargaController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('passes an active filter from the query string', () => {
    controller.findAll('false');

    expect(service.findAll).toHaveBeenCalledWith(false);
  });

  it('rejects an invalid active filter', () => {
    expect(() => controller.findAll('yes')).toThrow(BadRequestException);
    expect(service.findAll).not.toHaveBeenCalled();
  });

  it('delegates status activation and deactivation', () => {
    controller.setStatus(5, { is_active: false });

    expect(service.setActive).toHaveBeenCalledWith(5, false);
  });

  it('rejects DELETE instead of removing a type', () => {
    service.remove.mockImplementation(() => {
      throw new MethodNotAllowedException(
        'Tipe Harga tidak dapat dihapus permanen.',
      );
    });

    expect(() => controller.remove(5)).toThrow(MethodNotAllowedException);
    expect(service.remove).toHaveBeenCalledWith(5);
  });
});
