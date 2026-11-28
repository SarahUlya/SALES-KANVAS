
import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  ParseIntPipe,
  UseGuards,
  Delete,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ProdukInService } from './produk-in.service';
import {
  CreateProdukInDto,
  UpdateProdukInDto,
} from './dto/create-produk-in.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permission.guard';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { ResponseMessage } from '../common/decorators/response-message.decorator';

@ApiTags('Produk In')
@ApiBearerAuth()
@Controller('produk-in')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ProdukInController {
  constructor(
    private readonly produkInService: ProdukInService,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Membuat Produk In Baru' })
  @ApiResponse({ status: 201, description: 'Produk In berhasil dibuat' })
  @RequirePermission('produk-in:write')
  @ResponseMessage('Produk In created successfully')
  create(@Body() dto: CreateProdukInDto) {
    return this.produkInService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Mengambil daftar Produk In' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil daftar Produk In' })
  @RequirePermission('produk-in:read')
  @ResponseMessage('List Produk In')
  findAll() {
    return this.produkInService.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Mengambil detail Produk In' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Produk In' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil detail Produk In' })
  @RequirePermission('produk-in:read')
  @ResponseMessage('Detail Produk In')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.produkInService.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Memperbarui Produk In' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Produk In' })
  @ApiResponse({ status: 200, description: 'Produk In berhasil diperbarui' })
  @RequirePermission('produk-in:write')
  @ResponseMessage('Produk In updated successfully')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateProdukInDto,
  ) {
    return this.produkInService.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Menghapus Produk In' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Produk In' })
  @ApiResponse({ status: 200, description: 'Produk In berhasil dihapus' })
  @RequirePermission('produk-in:write')
  @ResponseMessage('Produk In deleted successfully')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.produkInService.remove(id);
  }
}
