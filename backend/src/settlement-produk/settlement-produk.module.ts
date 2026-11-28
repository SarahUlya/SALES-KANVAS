import { Module } from '@nestjs/common';
import { SettlementProdukService } from './settlement-produk.service';
import { SettlementProdukController } from './settlement-produk.controller';

@Module({
  controllers: [SettlementProdukController],
  providers: [SettlementProdukService],
})
export class SettlementProdukModule {}
