import { Module } from '@nestjs/common';
import { StokSalesController } from './stok-sales.controller';
import { StokSalesService } from './stok-sales.service';

@Module({
  controllers: [StokSalesController],
  providers: [StokSalesService],
})
export class StokSalesModule {}
