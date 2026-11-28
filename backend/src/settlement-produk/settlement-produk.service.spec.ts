import { Test, TestingModule } from '@nestjs/testing';
import { SettlementProdukService } from './settlement-produk.service';
import { PrismaService } from '../prisma/prisma.service';

describe('SettlementProdukService', () => {
  let service: SettlementProdukService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SettlementProdukService,
        {
          provide: PrismaService,
          useValue: {},
        },
      ],
    }).compile();

    service = module.get<SettlementProdukService>(SettlementProdukService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});