import {
  Body,
  Controller,
  Delete,
  Get,
  ParseIntPipe,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permission.guard';
import {
  RequirePermission,
} from '../common/decorators/require-permission.decorator';
import { ResponseMessage } from '../common/decorators/response-message.decorator';
import { KasbonService } from './kasbon.service';
import { CreateKasbonTerpaduDto } from './dto/create-kasbon-terpadu.dto';
import { UpdateKasbonDto } from './dto/update-kasbon.dto';
import { SettleKasbonOperasionalDto } from './dto/settle-kasbon-operasional.dto';
import { CreateKasbonOperasionalDto } from './dto/create-kasbon-operasional.dto';

@ApiTags('Kasbon')
@ApiBearerAuth()
@Controller('kasbon')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class KasbonController {
  constructor(private readonly kasbonService: KasbonService) { }

  @Post('terpadu')
  @ApiOperation({ summary: 'Membuat Kasbon Terpadu' })
  @ApiResponse({ status: 201, description: 'Kasbon terpadu berhasil dibuat' })
  @ApiResponse({ status: 400, description: 'Data atau status Plan tidak valid' })
  @ApiResponse({ status: 401, description: 'Tidak terautentikasi' })
  @ApiResponse({ status: 403, description: 'Tidak memiliki izin' })
  @ApiResponse({ status: 409, description: 'Kasbon sudah tersedia atau terjadi konflik' })
  @RequirePermission('kasbon:terpadu:create')
  @ResponseMessage('Kasbon terpadu created successfully')
  createTerpadu(
    @Body() dto: CreateKasbonTerpaduDto) {
    return this.kasbonService.createTerpadu(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Mengambil daftar Kasbon Operasional' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil daftar Kasbon' })
  @ApiResponse({ status: 401, description: 'Tidak terautentikasi' })
  @ApiResponse({ status: 403, description: 'Tidak memiliki izin' })
  @RequirePermission('kasbon-operasional:read')
  findAll() {
    return this.kasbonService.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Mengambil detail Kasbon Operasional' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Kasbon' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil detail Kasbon' })
  @ApiResponse({ status: 401, description: 'Tidak terautentikasi' })
  @ApiResponse({ status: 403, description: 'Tidak memiliki izin' })
  @ApiResponse({ status: 404, description: 'Kasbon tidak ditemukan' })
  @RequirePermission('kasbon-operasional:read')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.kasbonService.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Memperbarui Kasbon Operasional' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Kasbon' })
  @ApiResponse({ status: 200, description: 'Kasbon berhasil diperbarui' })
  @ApiResponse({ status: 400, description: 'Data tidak valid' })
  @ApiResponse({ status: 401, description: 'Tidak terautentikasi' })
  @ApiResponse({ status: 403, description: 'Tidak memiliki izin' })
  @ApiResponse({ status: 404, description: 'Kasbon tidak ditemukan' })
  @RequirePermission('kasbon-operasional:write')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateKasbonDto: UpdateKasbonDto,
  ) {
    return this.kasbonService.update(id, updateKasbonDto);
  }

  @Patch(':id/settlement')
  @ApiOperation({ summary: 'Melakukan Settlement Kasbon Operasional' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Kasbon' })
  @ApiResponse({ status: 200, description: 'Settlement Kasbon berhasil dilakukan' })
  @ApiResponse({ status: 400, description: 'Data settlement tidak valid' })
  @ApiResponse({ status: 401, description: 'Tidak terautentikasi' })
  @ApiResponse({ status: 403, description: 'Tidak memiliki izin' })
  @ApiResponse({ status: 404, description: 'Kasbon tidak ditemukan' })
  @RequirePermission('kasbon-operasional:write')
  @ResponseMessage('Kasbon operasional settled successfully')
  settle(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SettleKasbonOperasionalDto,
  ) {
    return this.kasbonService.settle(id, dto);
  }

  @Post('operasional')
  @ApiOperation({ summary: 'Membuat Kasbon Operasional Mandiri' })
  @ApiResponse({ status: 201, description: 'Kasbon Operasional berhasil dibuat' })
  @ApiResponse({ status: 400, description: 'Data tidak valid' })
  @ApiResponse({ status: 401, description: 'Tidak terautentikasi' })
  @ApiResponse({ status: 403, description: 'Tidak memiliki izin' })
  @RequirePermission('kasbon-operasional:write')
  createOperasional(
    @Body() dto: CreateKasbonOperasionalDto,
  ) {
    return this.kasbonService.createOperasional(dto);
  }

}
