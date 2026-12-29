
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Ip,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { PermissionsGuard } from '../../common/guards/permission.guard';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';

import { TipeHargaService } from './tipe-harga.service';
import {
  CreateTipeHargaDto,
  SetTipeHargaStatusDto,
  UpdateTipeHargaDto,
} from './dto/create-tipe-harga.dto';

@ApiTags('Master Tipe Harga')
@ApiBearerAuth()
@Controller('master/tipe-harga')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class TipeHargaController {
  constructor(private readonly tipeHargaService: TipeHargaService) {}

  @Get()
  @ApiOperation({ summary: 'Mengambil daftar Tipe Harga' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil daftar Tipe Harga' })
  @ApiQuery({
    name: 'is_active',
    required: false,
    type: Boolean,
    description: 'Filter berdasarkan status aktif',
  })
  @RequirePermission('tipe-harga:read')
  findAll(@Query('is_active') isActive?: string) {
    if (isActive !== undefined && isActive !== 'true' && isActive !== 'false') {
      throw new BadRequestException('is_active harus bernilai true atau false');
    }

    return this.tipeHargaService.findAll(
      isActive === undefined ? undefined : isActive === 'true',
    );
  }

  @Get(':id')
  @ApiOperation({ summary: 'Mengambil detail Tipe Harga' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Tipe Harga' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil detail Tipe Harga' })
  @RequirePermission('tipe-harga:read')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.tipeHargaService.findOne(id);
  }

  @Post()
  @ApiOperation({ summary: 'Membuat Tipe Harga Baru' })
  @ApiResponse({ status: 201, description: 'Tipe Harga berhasil dibuat' })
  @RequirePermission('tipe-harga:write')
  create(
    @Body() dto: CreateTipeHargaDto,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.tipeHargaService.create(dto, user.id_user, ip);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Memperbarui Tipe Harga' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Tipe Harga' })
  @ApiResponse({ status: 200, description: 'Tipe Harga berhasil diperbarui' })
  @RequirePermission('tipe-harga:write')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateTipeHargaDto,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.tipeHargaService.update(id, dto, user.id_user, ip);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Mengaktifkan atau menonaktifkan Tipe Harga' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Tipe Harga' })
  @ApiResponse({ status: 200, description: 'Status Tipe Harga berhasil diperbarui' })
  @ApiResponse({ status: 409, description: 'Tipe Harga masih digunakan oleh Outlet' })
  @RequirePermission('tipe-harga:write')
  setStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SetTipeHargaStatusDto,
  ) {
    return this.tipeHargaService.setActive(id, dto.is_active);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Penghapusan Tipe Harga tidak diizinkan' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Tipe Harga' })
  @ApiResponse({ status: 405, description: 'Tipe Harga tidak dapat dihapus permanen' })
  @RequirePermission('tipe-harga:write')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.tipeHargaService.remove(id);
  }
}
