import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { ProdukOutService } from '../produk-out/produk-out.service';
import { PERMISSIONS_KEY } from '../common/decorators/require-permission.decorator';
import { KasbonProdukController } from './kasbon_produk.controller';
import { KasbonProdukService } from './kasbon_produk.service';

describe('KasbonProdukController', () => {
  let controller: KasbonProdukController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [KasbonProdukController],
      providers: [
        KasbonProdukService,
        { provide: PrismaService, useValue: {} },
        { provide: ProdukOutService, useValue: {} },
      ],
    }).compile();

    controller = module.get<KasbonProdukController>(KasbonProdukController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('requires Gudang-specific permission for Kasbon Produk updates', () => {
    expect(
      Reflect.getMetadata(PERMISSIONS_KEY, KasbonProdukController.prototype.update),
    ).toEqual(['kasbon-produk:write']);
  });

  it('does not expose the legacy Kasbon Produk approval endpoint', () => {
    expect(
      Object.getOwnPropertyNames(KasbonProdukController.prototype),
    ).not.toContain('approve');
  });
});
