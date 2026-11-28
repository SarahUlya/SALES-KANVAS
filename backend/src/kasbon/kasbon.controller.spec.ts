import { Test, TestingModule } from '@nestjs/testing';
import { KasbonController } from './kasbon.controller';
import { KasbonService } from './kasbon.service';
import { PrismaService } from '../prisma/prisma.service';
import { PERMISSIONS_KEY } from '../common/decorators/require-permission.decorator';

describe('KasbonController', () => {
  let controller: KasbonController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [KasbonController],
      providers: [
        KasbonService,
        {
          provide: PrismaService,
          useValue: {},
        },
      ],
    }).compile();

    controller = module.get<KasbonController>(KasbonController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('requires the integrated Kasbon creation permission', () => {
    expect(
      Reflect.getMetadata(
        PERMISSIONS_KEY,
        KasbonController.prototype.createTerpadu,
      ),
    ).toEqual(['kasbon:terpadu:create']);
  });

  it('requires the operational Kasbon write permission for standalone creation', () => {
    expect(
      Reflect.getMetadata(
        PERMISSIONS_KEY,
        KasbonController.prototype.createOperasional,
      ),
    ).toEqual(['kasbon-operasional:write']);
  });

  it('requires the configured operational Kasbon write permission for updates', () => {
    expect(
      Reflect.getMetadata(PERMISSIONS_KEY, KasbonController.prototype.update),
    ).toEqual(['kasbon-operasional:write']);
  });
});
