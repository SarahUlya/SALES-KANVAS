
import { Test, TestingModule } from '@nestjs/testing';
import { Reflector } from '@nestjs/core';
import { TipeHargaController } from './tipe-harga.controller';
import { TipeHargaService } from './tipe-harga.service';

describe('TipeHargaController', () => {
  let controller: TipeHargaController;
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
      controllers: [TipeHargaController],
      providers: [{ provide: TipeHargaService, useValue: service }],
    }).compile();

    controller = module.get<TipeHargaController>(TipeHargaController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
