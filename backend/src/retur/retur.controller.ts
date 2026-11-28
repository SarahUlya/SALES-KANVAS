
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
import { ReturService } from './retur.service';
import {
  CreateReturDto,
  UpdateReturDto,
} from './dto/create-retur.dto';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permission.guard';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { ResponseMessage } from '../common/decorators/response-message.decorator';

@ApiTags('Retur')
@ApiBearerAuth()
@Controller('retur')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ReturController {
  constructor(private readonly returService: ReturService) {}

  @Post()
  @ApiOperation({ summary: 'Membuat Retur Baru' })
  @ApiResponse({ status: 201, description: 'Retur berhasil dibuat' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @RequirePermission('retur:write')
  @ResponseMessage('Retur created successfully')
  create(@Body() dto: CreateReturDto) {
    return this.returService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Mengambil daftar Retur' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil daftar Retur' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @RequirePermission('retur:read')
  @ResponseMessage('List Retur')
  findAll() {
    return this.returService.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Mengambil detail Retur' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Retur' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil detail Retur' })
  @RequirePermission('retur:read')
  @ResponseMessage('Detail Retur')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.returService.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Memperbarui Retur' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Retur' })
  @ApiResponse({ status: 200, description: 'Retur berhasil diperbarui' })
  @RequirePermission('retur:write')
  @ResponseMessage('Retur updated successfully')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateReturDto,
  ) {
    return this.returService.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Menghapus Retur' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Retur' })
  @ApiResponse({ status: 200, description: 'Retur berhasil dihapus' })
  @RequirePermission('retur:write')
  @ResponseMessage('Retur deleted successfully')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.returService.remove(id);
  }
}
