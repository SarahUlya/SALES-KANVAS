
import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  ParseIntPipe,
  Patch,
  UseGuards,
  Ip,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ProdukOutService } from './produk-out.service';
import { CreateProdukOutDto } from './dto/create-produk-out.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permission.guard';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import { ResponseMessage } from '../common/decorators/response-message.decorator';

@ApiTags('Produk Out')
@ApiBearerAuth()
@Controller('produk-out')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ProdukOutController {
  constructor(private readonly produkOutService: ProdukOutService) { }

  @Post()
  @ApiOperation({ summary: 'Membuat Produk Out Baru' })
  @ApiResponse({ status: 201, description: 'Produk Out berhasil dibuat' })
  @RequirePermission('produk-out:write')
  @ResponseMessage('Produk Out created successfully')
  create(
    @Body() dto: CreateProdukOutDto,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.produkOutService.create(dto, user.id_user, ip);
  }

  @Patch(':id/cancel')
  @ApiOperation({ summary: 'Membatalkan Produk Out' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Produk Out' })
  @ApiResponse({ status: 200, description: 'Produk Out berhasil dibatalkan' })
  @RequirePermission('produk-out:cancel')
  @ResponseMessage('Produk Out cancelled successfully')
  cancel(@Param('id', ParseIntPipe) id: number) {
    return this.produkOutService.cancel(id);
  }

  @Get()
  @ApiOperation({ summary: 'Mengambil daftar Produk Out' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil daftar Produk Out' })
  @RequirePermission('produk-out:read')
  @ResponseMessage('List Produk Out')
  findAll() {
    return this.produkOutService.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Mengambil detail Produk Out' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Produk Out' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil detail Produk Out' })
  @RequirePermission('produk-out:read')
  @ResponseMessage('Detail Produk Out')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.produkOutService.findOne(id);
  }
}
