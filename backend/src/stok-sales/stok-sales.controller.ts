import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { ResponseMessage } from '../common/decorators/response-message.decorator';
import { PermissionsGuard } from '../common/guards/permission.guard';
import { FindStokSalesDto } from './stok-sales.dto';
import { StokSalesService } from './stok-sales.service';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

@ApiTags('Stok Sales')
@ApiBearerAuth()
@Controller('stok-sales')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class StokSalesController {
  constructor(private readonly stokSalesService: StokSalesService) {}

  @Get()
  @ApiOperation({ summary: 'Mengambil daftar Stok Sales' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil daftar Stok Sales' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @RequirePermission('stok-sales:read')
  @ResponseMessage('List Stok Sales')
  findSaldo(@Query() query: FindStokSalesDto) {
    return this.stokSalesService.findSaldo(query);
  }

  @Get('mutasi')
  @ApiOperation({ summary: 'Mengambil daftar Mutasi Stok Sales' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil daftar Mutasi Stok Sales' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @RequirePermission('stok-sales:read')
  @ResponseMessage('List Mutasi Stok Sales')
  findMutasi(@Query() query: FindStokSalesDto) {
    return this.stokSalesService.findMutasi(query);
  }
}
