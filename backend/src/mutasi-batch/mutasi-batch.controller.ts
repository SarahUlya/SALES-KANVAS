
import {
  Controller,
  Get,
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
import { MutasiBatchService } from './mutasi-batch.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permission.guard';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { ResponseMessage } from '../common/decorators/response-message.decorator';

@ApiTags('Mutasi Batch')
@ApiBearerAuth()
@Controller('mutasi-batch')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class MutasiBatchController {
  constructor(
    private readonly mutasiBatchService: MutasiBatchService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Mengambil daftar Mutasi Batch' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil daftar Mutasi Batch' })
  @ApiResponse({ status: 401, description: 'Tidak terautentikasi' })
  @ApiResponse({ status: 403, description: 'Tidak memiliki izin' })
  @RequirePermission('mutasi-batch:read')
  @ResponseMessage('List Mutasi Batch')
  findAll() {
    return this.mutasiBatchService.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Mengambil detail Mutasi Batch' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Mutasi Batch' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil detail Mutasi Batch' })
  @RequirePermission('mutasi-batch:read')
  @ResponseMessage('Detail Mutasi Batch')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.mutasiBatchService.findOne(id);
  }
}
