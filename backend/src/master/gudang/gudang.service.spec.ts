import { Test, TestingModule } from '@nestjs/testing';
import { GudangService } from './gudang.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('GudangService', () => {
  let service: GudangService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GudangService,
        {
          provide: PrismaService,
          useValue: {},
        },
      ],
    }).compile();

    service = module.get<GudangService>(GudangService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
