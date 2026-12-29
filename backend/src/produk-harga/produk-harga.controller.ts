import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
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
  @ApiOperation({ summary: 'Membuat daftar harga untuk satu produk' })
  @ApiResponse({ status: 201, description: 'Daftar harga produk berhasil dibuat' })
  @RequirePermission('produk-harga:write')
  create(@Body() dto: CreateProdukHargaDto) {
    return this.produkHargaService.create(dto);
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

  @Put('produk/:id_produk')
  @ApiOperation({ summary: 'Memperbarui daftar harga lengkap satu produk' })
  @ApiParam({ name: 'id_produk', type: Number, description: 'ID Produk' })
  @ApiResponse({ status: 200, description: 'Daftar harga produk berhasil diperbarui' })
  @RequirePermission('produk-harga:write')
  updateForProduct(
    @Param('id_produk', ParseIntPipe) idProduk: number,
    @Body() dto: UpdateProdukHargaDto,
  ) {
    return this.produkHargaService.updateForProduct(idProduk, dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Pembaruan harga satuan tidak diizinkan' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Produk Harga lama' })
  @ApiResponse({ status: 405, description: 'Gunakan endpoint daftar harga produk' })
  @RequirePermission('produk-harga:write')
  update(@Param('id', ParseIntPipe) id: number) {
    return this.produkHargaService.rejectSingleRowUpdate(id);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Penghapusan harga satuan tidak diizinkan' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Produk Harga' })
  @ApiResponse({ status: 405, description: 'Gunakan endpoint daftar harga produk' })
  @RequirePermission('produk-harga:write')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.produkHargaService.remove(id);
  }
}
