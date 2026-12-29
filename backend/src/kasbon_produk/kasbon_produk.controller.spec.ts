import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { ProdukOutService } from '../produk-out/produk-out.service';
import { PERMISSIONS_KEY } from '../common/decorators/require-permission.decorator';
import { KasbonProdukController } from './kasbon_produk.controller';
import { KasbonProdukService } from './kasbon_produk.service';

describe('KasbonProdukController', () => {
  let controller: KasbonProdukController;
  let kasbonProdukService: KasbonProdukService;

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
    kasbonProdukService = module.get<KasbonProdukService>(KasbonProdukService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('requires Gudang-specific permission for Kasbon Produk updates', () => {
    expect(
      Reflect.getMetadata(PERMISSIONS_KEY, KasbonProdukController.prototype.update),
    ).toEqual(['kasbon-produk:write']);
  });

  it('requires kasbon-produk:approve for the approval endpoint', () => {
    expect(
      Reflect.getMetadata(
        PERMISSIONS_KEY,
        KasbonProdukController.prototype.approve,
      ),
    ).toEqual(['kasbon-produk:approve']);
  });

  it('delegates approval to the Kasbon Produk service', async () => {
    const approvedBon = { id_kasbon_produk: 1, status: 'DISETUJUI' };
    jest.spyOn(kasbonProdukService, 'approve').mockResolvedValue(approvedBon as never);

    await expect(controller.approve(1)).resolves.toEqual(approvedBon);
    expect(kasbonProdukService.approve).toHaveBeenCalledWith(1);
  });
});
