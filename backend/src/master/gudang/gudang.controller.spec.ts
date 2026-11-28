
import { Test, TestingModule } from '@nestjs/testing';
import { GudangController } from './gudang.controller';
import { GudangService } from './gudang.service';

describe('GudangController', () => {
  let controller: GudangController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [GudangController],
      providers: [
        {
          provide: GudangService,
          useValue: {},
        },
      ],
    }).compile();

    controller = module.get<GudangController>(GudangController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
