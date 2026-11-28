import { Controller, Get, Post, Body, Patch, Param, Delete, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { PermissionsGuard } from '../common/guards/permission.guard';
import { ProdukHargaService } from './produk-harga.service';
import { CreateProdukHargaDto } from './dto/create-produk-harga.dto';
import { UpdateProdukHargaDto } from './dto/update-produk-harga.dto';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

@ApiTags('Produk Harga')
@ApiBearerAuth()
@Controller('produk-harga')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ProdukHargaController {
  constructor(private readonly produkHargaService: ProdukHargaService) {}

  @Post()
  @ApiOperation({ summary: 'Membuat Produk Harga Baru' })
  @ApiResponse({ status: 201, description: 'Produk Harga berhasil dibuat' })
  @RequirePermission('produk-harga:write')
  create(@Body() createProdukHargaDto: CreateProdukHargaDto) {
    return this.produkHargaService.create(createProdukHargaDto);
  }

  @Get()
  @ApiOperation({ summary: 'Mengambil daftar Produk Harga' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil daftar Produk Harga' })
  @RequirePermission('produk-harga:read')
  findAll() {
    return this.produkHargaService.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Mengambil detail Produk Harga' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Produk Harga' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil detail Produk Harga' })
  @RequirePermission('produk-harga:read')
  findOne(@Param('id') id: string) {
    return this.produkHargaService.findOne(+id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Memperbarui Produk Harga' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Produk Harga' })
  @ApiResponse({ status: 200, description: 'Produk Harga berhasil diperbarui' })
  @RequirePermission('produk-harga:write')
  update(@Param('id') id: string, @Body() updateProdukHargaDto: UpdateProdukHargaDto) {
    return this.produkHargaService.update(+id, updateProdukHargaDto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Menghapus Produk Harga' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Produk Harga' })
  @ApiResponse({ status: 200, description: 'Produk Harga berhasil dihapus' })
  @RequirePermission('produk-harga:write')
  remove(@Param('id') id: string) {
    return this.produkHargaService.remove(+id);
  }
}
