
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
import { PembayaranInvoiceService } from './pembayaran-invoice.service';
import {
  CreatePembayaranInvoiceDto,
  UpdatePembayaranInvoiceDto,
} from './dto/create-pembayaran-invoice.dto';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permission.guard';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { ResponseMessage } from '../common/decorators/response-message.decorator';

@ApiTags('Pembayaran Invoice')
@ApiBearerAuth()
@Controller('pembayaran-invoice')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class PembayaranInvoiceController {
  constructor(
    private readonly pembayaranInvoiceService: PembayaranInvoiceService,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Membuat Pembayaran Invoice Baru' })
  @ApiResponse({ status: 201, description: 'Pembayaran invoice berhasil dibuat' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @RequirePermission('pembayaran-invoice:write')
  @ResponseMessage('Pembayaran invoice created successfully')
  create(@Body() dto: CreatePembayaranInvoiceDto) {
    return this.pembayaranInvoiceService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Mengambil daftar Pembayaran Invoice' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil daftar Pembayaran Invoice' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @RequirePermission('pembayaran-invoice:read')
  @ResponseMessage('List Pembayaran Invoice')
  findAll() {
    return this.pembayaranInvoiceService.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Mengambil detail Pembayaran Invoice' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Pembayaran Invoice' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil detail Pembayaran Invoice' })
  @ApiResponse({ status: 404, description: 'Pembayaran Invoice tidak ditemukan' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @RequirePermission('pembayaran-invoice:read')
  @ResponseMessage('Detail Pembayaran Invoice')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.pembayaranInvoiceService.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Memperbarui Pembayaran Invoice' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Pembayaran Invoice' })
  @ApiResponse({ status: 200, description: 'Pembayaran invoice berhasil diperbarui' })
  @RequirePermission('pembayaran-invoice:write')
  @ResponseMessage('Pembayaran invoice updated successfully')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdatePembayaranInvoiceDto,
  ) {
    return this.pembayaranInvoiceService.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Menghapus Pembayaran Invoice' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Pembayaran Invoice' })
  @ApiResponse({ status: 200, description: 'Pembayaran invoice berhasil dihapus' })
  @RequirePermission('pembayaran-invoice:write')
  @ResponseMessage('Pembayaran invoice deleted successfully')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.pembayaranInvoiceService.remove(id);
  }
}
