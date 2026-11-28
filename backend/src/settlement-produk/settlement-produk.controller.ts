import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { SettlementProdukService } from './settlement-produk.service';
import { CreateSettlementProdukDto } from './dto/create-settlement-produk.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permission.guard';
import { RequirePermission } from '../common/decorators/require-permission.decorator';

@ApiTags('Settlement Produk')
@ApiBearerAuth()
@Controller('settlement-produk')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class SettlementProdukController {
  constructor(
    private readonly settlementProdukService: SettlementProdukService,
  ) {}

  @Get('plan/:id_rencana')
  @ApiOperation({ summary: 'Mengambil daftar Settlement Produk berdasarkan ID Rencana' })
  @ApiParam({ name: 'id_rencana', type: Number, description: 'ID Rencana' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil daftar Settlement Produk' })
  @ApiResponse({ status: 404, description: 'Rencana tidak ditemukan' })
  @RequirePermission('settlement-produk:read')
  findByPlan(@Param('id_rencana', ParseIntPipe) idRencana: number) {
    return this.settlementProdukService.findByPlan(idRencana);
  }

  @Post()
  @ApiOperation({ summary: 'Membuat Settlement Produk Baru' })
  @ApiResponse({ status: 201, description: 'Settlement Produk berhasil dibuat' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @RequirePermission('settlement-produk:write')
  create(@Body() dto: CreateSettlementProdukDto) {
    return this.settlementProdukService.create(dto);
  }
}