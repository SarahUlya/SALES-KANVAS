import { PartialType } from '@nestjs/swagger';
import { CreateSettlementProdukDto } from './create-settlement-produk.dto';

export class UpdateSettlementProdukDto extends PartialType(CreateSettlementProdukDto) {}
