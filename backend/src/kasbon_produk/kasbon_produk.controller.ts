
import {
  Controller,
  Get,
  Body,
  Patch,
  Param,
  ParseIntPipe,
  UseGuards,
  BadRequestException,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permission.guard';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { ResponseMessage } from '../common/decorators/response-message.decorator';
import { KasbonProdukService } from './kasbon_produk.service';
import { UpdateKasbonProdukDto } from './dto/update-kasbon_produk.dto';
import { OnloadingKasbonProdukDto } from './dto/onloading-kasbon-produk.dto';

@ApiTags('Kasbon Produk')
@ApiBearerAuth()
@Controller('kasbon-produk')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class KasbonProdukController {
  constructor(
    private readonly kasbonProdukService: KasbonProdukService,
  ) { }

  @Get()
  @ApiOperation({ summary: 'Mengambil daftar Kasbon Produk' })
  @ApiQuery({
    name: 'id_rencana',
    required: false,
    type: Number,
    description: 'Filter berdasarkan ID Rencana Kanvas',
  })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil daftar Kasbon Produk' })
  @RequirePermission('kasbon-produk:read')
  findAll(@Query('id_rencana') idRencana?: string) {
    if (idRencana === undefined) {
      return this.kasbonProdukService.findAll();
    }

    const parsedIdRencana = Number(idRencana);
    if (!Number.isSafeInteger(parsedIdRencana) || parsedIdRencana <= 0) {
      throw new BadRequestException('id_rencana harus berupa bilangan positif');
    }

    return this.kasbonProdukService.findAll(parsedIdRencana);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Mengambil detail Kasbon Produk' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Kasbon Produk' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil detail Kasbon Produk' })
  @ApiResponse({ status: 404, description: 'Kasbon Produk tidak ditemukan' })
  @RequirePermission('kasbon-produk:read')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.kasbonProdukService.findOne(id);
  }

  @Patch(':id/approve')
  @ApiOperation({ summary: 'Menyetujui Kasbon Produk' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Kasbon Produk' })
  @ApiResponse({ status: 200, description: 'Kasbon Produk berhasil disetujui' })
  @ApiResponse({ status: 400, description: 'Status Kasbon Produk tidak valid' })
  @ApiResponse({ status: 403, description: 'Tidak memiliki permission' })
  @ApiResponse({ status: 404, description: 'Kasbon Produk tidak ditemukan' })
  @RequirePermission('kasbon-produk:approve')
  @ResponseMessage('Kasbon Produk berhasil disetujui')
  approve(@Param('id', ParseIntPipe) id: number) {
    return this.kasbonProdukService.approve(id);
  }

  @Patch(':id/onloading')
  @ApiOperation({ summary: 'Melakukan Onloading Kasbon Produk' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Kasbon Produk' })
  @ApiResponse({ status: 200, description: 'Kasbon Produk berhasil di-onloading' })
  @ApiResponse({ status: 404, description: 'Kasbon Produk tidak ditemukan' })
  @RequirePermission('kasbon-produk:onloading')
  onloading(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: OnloadingKasbonProdukDto,
  ) {
    return this.kasbonProdukService.onloading(id, dto.id_gudang);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Memperbarui Kasbon Produk' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Kasbon Produk' })
  @ApiResponse({ status: 200, description: 'Kasbon Produk berhasil diperbarui' })
  @RequirePermission('kasbon-produk:write')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateKasbonProdukDto,
  ) {
    return this.kasbonProdukService.update(id, dto);
  }
}
