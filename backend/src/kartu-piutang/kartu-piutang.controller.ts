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
import { KartuPiutangOutletService } from './kartu-piutang.service';
import {
  CreateKartuPiutangOutletDto,
  UpdateKartuPiutangOutletDto,
} from './dto/create-kartu-piutang.dto';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permission.guard';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { ResponseMessage } from '../common/decorators/response-message.decorator';

@ApiTags('Kartu Piutang')
@ApiBearerAuth()
@Controller('kartu-piutang')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class KartuPiutangOutletController {
  constructor(
    private readonly kartuPiutangOutletService: KartuPiutangOutletService,
  ) { }

  @Get('summary')
  @ApiOperation({ summary: 'Mengambil ringkasan Kartu Piutang per Invoice KREDIT' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil ringkasan Kartu Piutang' })
  @ApiResponse({ status: 401, description: 'Tidak terautentikasi' })
  @ApiResponse({ status: 403, description: 'Tidak memiliki izin' })
  @RequirePermission('kartu-piutang:read')
  @ResponseMessage('Summary Kartu Piutang')
  getSummary() {
    return this.kartuPiutangOutletService.getSummary();
  }

  @Post()
  @ApiOperation({ summary: 'Membuat Kartu Piutang' })
  @ApiResponse({ status: 201, description: 'Kartu Piutang berhasil dibuat' })
  @ApiResponse({ status: 400, description: 'Data tidak valid' })
  @ApiResponse({ status: 401, description: 'Tidak terautentikasi' })
  @ApiResponse({ status: 403, description: 'Tidak memiliki izin' })
  @RequirePermission('kartu-piutang:write')
  @ResponseMessage('Kartu piutang created successfully')
  create(@Body() dto: CreateKartuPiutangOutletDto) {
    return this.kartuPiutangOutletService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Mengambil daftar Kartu Piutang' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil daftar Kartu Piutang' })
  @ApiResponse({ status: 401, description: 'Tidak terautentikasi' })
  @ApiResponse({ status: 403, description: 'Tidak memiliki izin' })
  @RequirePermission('kartu-piutang:read')
  @ResponseMessage('List Kartu Piutang')
  findAll() {
    return this.kartuPiutangOutletService.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Mengambil detail Kartu Piutang berdasarkan ID' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Kartu Piutang' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil detail Kartu Piutang' })
  @ApiResponse({ status: 401, description: 'Tidak terautentikasi' })
  @ApiResponse({ status: 403, description: 'Tidak memiliki izin' })
  @ApiResponse({ status: 404, description: 'Kartu Piutang tidak ditemukan' })
  @RequirePermission('kartu-piutang:read')
  @ResponseMessage('Detail Kartu Piutang')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.kartuPiutangOutletService.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Memperbarui Kartu Piutang' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Kartu Piutang' })
  @ApiResponse({ status: 200, description: 'Kartu Piutang berhasil diperbarui' })
  @ApiResponse({ status: 400, description: 'Data tidak valid' })
  @ApiResponse({ status: 401, description: 'Tidak terautentikasi' })
  @ApiResponse({ status: 403, description: 'Tidak memiliki izin' })
  @ApiResponse({ status: 404, description: 'Kartu Piutang tidak ditemukan' })
  @RequirePermission('kartu-piutang:write')
  @ResponseMessage('Kartu piutang updated successfully')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateKartuPiutangOutletDto,
  ) {
    return this.kartuPiutangOutletService.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Menghapus Kartu Piutang' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Kartu Piutang' })
  @ApiResponse({ status: 200, description: 'Kartu Piutang berhasil dihapus' })
  @ApiResponse({ status: 401, description: 'Tidak terautentikasi' })
  @ApiResponse({ status: 403, description: 'Tidak memiliki izin' })
  @ApiResponse({ status: 404, description: 'Kartu Piutang tidak ditemukan' })
  @RequirePermission('kartu-piutang:write')
  @ResponseMessage('Kartu piutang deleted successfully')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.kartuPiutangOutletService.remove(id);
  }
}
