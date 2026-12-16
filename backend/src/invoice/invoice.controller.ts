
import {
  Controller,
  Get,
  Post,
  Body,
  BadRequestException,
  Headers,
  Param,
  ParseIntPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
  ApiHeader,
} from '@nestjs/swagger';
import { InvoiceService } from './invoice.service';
import { CreateInvoiceDto } from './dto/create-invoice.dto';
import { FindAllInvoiceDto } from './dto/find-all-invoice.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permission.guard';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { ResponseMessage } from '../common/decorators/response-message.decorator';

@ApiTags('Invoice')
@ApiBearerAuth()
@Controller('invoice')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class InvoiceController {
  constructor(
    private readonly invoiceService: InvoiceService,
  ) { }

  @Post()
  @ApiOperation({ summary: 'Membuat Invoice' })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    description: 'Key untuk mencegah pembuatan Invoice duplikat',
  })
  @ApiResponse({ status: 201, description: 'Invoice berhasil dibuat' })
  @ApiResponse({ status: 400, description: 'Data tidak valid' })
  @ApiResponse({
    status: 409,
    description: 'Idempotency-Key sudah digunakan dengan payload berbeda',
  })
  @ApiResponse({ status: 401, description: 'Tidak terautentikasi' })
  @ApiResponse({ status: 403, description: 'Tidak memiliki izin' })
  @RequirePermission('invoice:write')
  @ResponseMessage('Invoice created successfully')
  create(
    @Body() dto: CreateInvoiceDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    if (!idempotencyKey) {
      throw new BadRequestException('Idempotency-Key is required');
    }

    if (!/^[\w-]{1,100}$/.test(idempotencyKey)) {
      throw new BadRequestException('Invalid Idempotency-Key');
    }

    return this.invoiceService.create(dto, idempotencyKey);
  }

  @Get()
  @ApiOperation({ summary: 'Mengambil daftar Invoice' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil daftar Invoice' })
  @ApiResponse({ status: 401, description: 'Tidak terautentikasi' })
  @ApiResponse({ status: 403, description: 'Tidak memiliki izin' })
  @RequirePermission('invoice:read')
  @ResponseMessage('List Invoice')
  findAll(@Query() query: FindAllInvoiceDto) {
    return this.invoiceService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Mengambil detail Invoice berdasarkan ID' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Invoice' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil detail Invoice' })
  @ApiResponse({ status: 401, description: 'Tidak terautentikasi' })
  @ApiResponse({ status: 403, description: 'Tidak memiliki izin' })
  @ApiResponse({ status: 404, description: 'Invoice tidak ditemukan' })
  @RequirePermission('invoice:read')
  @ResponseMessage('Detail Invoice')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.invoiceService.findOne(id);
  }

}
