import { Module } from '@nestjs/common';
import { PlanController } from './plan.controller';
import { PlanService } from './plan.service';
import { ProdukInModule } from '../produk-in/produk-in.module';
import { ReturModule } from '../retur/retur.module';
import { InvoiceModule } from '../invoice/invoice.module';
import { ProdukOutModule } from '../produk-out/produk-out.module';

@Module({
  imports: [
    ProdukInModule,
    ReturModule,
    InvoiceModule,
    ProdukOutModule,
  ],
  controllers: [PlanController],
  providers: [PlanService],
})
export class PlanModule {}
