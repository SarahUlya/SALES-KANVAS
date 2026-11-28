
import { Test, TestingModule } from '@nestjs/testing';
import { KartuPiutangOutletController } from './kartu-piutang.controller';
import { KartuPiutangOutletService } from './kartu-piutang.service';

describe('KartuPiutangOutletController', () => {
  let controller: KartuPiutangOutletController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [KartuPiutangOutletController],
      providers: [
        {
          provide: KartuPiutangOutletService,
          useValue: {},
        },
      ],
    }).compile();

    controller = module.get<KartuPiutangOutletController>(
      KartuPiutangOutletController,
    );
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
