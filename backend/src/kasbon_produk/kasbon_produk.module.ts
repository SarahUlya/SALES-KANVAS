
import { Module } from '@nestjs/common';
import { KasbonProdukService } from './kasbon_produk.service';
import { KasbonProdukController } from './kasbon_produk.controller';
import { ProdukOutModule } from '../produk-out/produk-out.module';

@Module({
  imports: [ProdukOutModule],
  controllers: [KasbonProdukController],
  providers: [KasbonProdukService],
})
export class KasbonProdukModule {}
