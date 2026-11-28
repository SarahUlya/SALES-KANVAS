
import {
  Body,
  Controller,
  Delete,
  Get,
  Ip,
  Param,
  ParseIntPipe,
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
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { PermissionsGuard } from '../../common/guards/permission.guard';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';

import { GudangService } from './gudang.service';
import {
  CreateGudangDto,
  UpdateGudangDto,
} from './dto/create-gudang.dto';

@ApiTags('Master Gudang')
@ApiBearerAuth()
@Controller('master/gudang')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class GudangController {
  constructor(private readonly gudangService: GudangService) {}

  @Get()
  @ApiOperation({ summary: 'Mengambil daftar Gudang' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil daftar Gudang' })
  @RequirePermission('gudang:read')
  findAll() {
    return this.gudangService.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Mengambil detail Gudang' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Gudang' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil detail Gudang' })
  @RequirePermission('gudang:read')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.gudangService.findOne(id);
  }

  @Post()
  @ApiOperation({ summary: 'Membuat Gudang Baru' })
  @ApiResponse({ status: 201, description: 'Gudang berhasil dibuat' })
  @RequirePermission('gudang:write')
  create(
    @Body() dto: CreateGudangDto,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.gudangService.create(dto, user.id_user, ip);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Memperbarui Gudang' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Gudang' })
  @ApiResponse({ status: 200, description: 'Gudang berhasil diperbarui' })
  @ApiResponse({ status: 400, description: 'Data tidak valid' })
  @ApiResponse({ status: 401, description: 'Tidak terautentikasi' })
  @ApiResponse({ status: 403, description: 'Tidak memiliki izin' })
  @ApiResponse({ status: 404, description: 'Gudang tidak ditemukan' })
  @RequirePermission('gudang:write')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateGudangDto,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.gudangService.update(id, dto, user.id_user, ip);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Menghapus Gudang' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Gudang' })
  @ApiResponse({ status: 200, description: 'Gudang berhasil dihapus' })
  @RequirePermission('gudang:write')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.gudangService.remove(id);
  }
}
