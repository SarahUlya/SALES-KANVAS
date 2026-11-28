
import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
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
import { BatchProdukService } from './batch-produk.service';
import {
  CreateBatchProdukDto,
  UpdateBatchProdukDto,
} from './dto/create-batch-produk.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permission.guard';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { ResponseMessage } from '../common/decorators/response-message.decorator';


@ApiTags('Batch Produk')
@ApiBearerAuth()
@Controller('batch-produk')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class BatchProdukController {
  constructor(
    private readonly batchProdukService: BatchProdukService,
  ) { }

  @Post()
  @ApiOperation({ summary: 'Membuat Batch Produk' })
  @ApiResponse({ status: 201, description: 'Batch Produk berhasil dibuat' })
  @ApiResponse({ status: 400, description: 'Data tidak valid' })
  @ApiResponse({ status: 401, description: 'Tidak terautentikasi' })
  @ApiResponse({ status: 403, description: 'Tidak memiliki izin' })
  @RequirePermission('batch-produk:write')
  @ResponseMessage('Batch Produk created successfully')
  create(@Body() dto: CreateBatchProdukDto) {
    return this.batchProdukService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Mendapatkan semua Batch Produk' })
  @ApiResponse({ status: 200, description: 'Berhasil mendapatkan semua Batch Produk' })
  @ApiResponse({ status: 401, description: 'Tidak terautentikasi' })
  @ApiResponse({ status: 403, description: 'Tidak memiliki izin' })
  @RequirePermission('batch-produk:read')
  @ResponseMessage('List Batch Produk')
  findAll() {
    return this.batchProdukService.findAll();
  }

  @Get('stok-gudang/:id_gudang')
  @ApiOperation({ summary: 'Mendapatkan stok gudang per batch' })
  @ApiResponse({ status: 200, description: 'Berhasil mendapatkan stok gudang per batch' })
  @ApiResponse({ status: 401, description: 'Tidak terautentikasi' })
  @ApiResponse({ status: 403, description: 'Tidak memiliki izin' })
  @ApiParam({
    name: 'id_gudang',
    type: Number,
    description: 'ID Gudang',
  })
  @RequirePermission('batch-produk:read')
  @ResponseMessage('List Stok Gudang per Batch')
  findStokGudang(
    @Param('id_gudang', ParseIntPipe) id_gudang: number,
  ) {
    return this.batchProdukService.findStokGudang(id_gudang);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Mendapatkan detail Batch Produk' })
  @ApiResponse({ status: 200, description: 'Berhasil mendapatkan detail Batch Produk' })
  @ApiResponse({ status: 401, description: 'Tidak terautentikasi' })
  @ApiResponse({ status: 403, description: 'Tidak memiliki izin' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Batch Produk' })
  @RequirePermission('batch-produk:read')
  @ResponseMessage('Detail Batch Produk')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.batchProdukService.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Memperbarui Batch Produk' })
  @ApiResponse({ status: 200, description: 'Batch Produk berhasil diperbarui' })
  @ApiResponse({ status: 400, description: 'Data tidak valid' })
  @ApiResponse({ status: 401, description: 'Tidak terautentikasi' })
  @ApiResponse({ status: 403, description: 'Tidak memiliki izin' })
  @RequirePermission('batch-produk:write')
  @ResponseMessage('Batch Produk updated successfully')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateBatchProdukDto,
  ) {
    return this.batchProdukService.update(id, dto);
  }
}
