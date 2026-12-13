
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
  Headers,
  BadRequestException,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiHeader,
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
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    description: 'Key unik untuk mencegah pembayaran invoice duplikat',
  })
  @ApiResponse({ status: 201, description: 'Pembayaran invoice berhasil dibuat' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 409, description: 'Idempotency-Key sudah digunakan dengan payload berbeda' })
  @RequirePermission('pembayaran-invoice:write')
  @ResponseMessage('Pembayaran invoice created successfully')
  create(
    @Body() dto: CreatePembayaranInvoiceDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    if (!idempotencyKey || !/^[\w-]{1,100}$/.test(idempotencyKey)) {
      throw new BadRequestException('Invalid Idempotency-Key');
    }

    return this.pembayaranInvoiceService.create(dto, idempotencyKey);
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
