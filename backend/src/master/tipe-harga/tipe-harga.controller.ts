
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

import { TipeHargaService } from './tipe-harga.service';
import {
  CreateTipeHargaDto,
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
  @RequirePermission('tipe-harga:read')
  findAll() {
    return this.tipeHargaService.findAll();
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

  @Delete(':id')
  @ApiOperation({ summary: 'Menghapus Tipe Harga' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Tipe Harga' })
  @ApiResponse({ status: 200, description: 'Tipe Harga berhasil dihapus' })
  @RequirePermission('tipe-harga:write')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.tipeHargaService.remove(id);
  }
}
