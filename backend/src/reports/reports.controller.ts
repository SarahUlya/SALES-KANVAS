import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permission.guard';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { ReportsService } from './reports.service';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

@ApiTags('Reports')
@ApiBearerAuth()
@Controller('reports')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ReportsController {
    constructor(private readonly reportsService: ReportsService) { }

    @Get('summary-sale')
    @ApiOperation({ summary: 'Mengambil ringkasan penjualan' })
    @ApiResponse({ status: 200, description: 'Berhasil mengambil ringkasan penjualan' })
    @RequirePermission('report:read')
    getSummarySale(@Query() query: any) {
        return this.reportsService.getSummarySale(query);
    }

    @Get('summary-sale-zona')
    @ApiOperation({ summary: 'Mengambil ringkasan penjualan berdasarkan zona' })
    @ApiResponse({ status: 200, description: 'Berhasil mengambil ringkasan penjualan berdasarkan zona' })
    @RequirePermission('report:read')
    getSummarySaleZona(@Query() query: any) {
        return this.reportsService.getSummarySaleZona(query);
    }

    @Get('summary-rekonsiliasi-range')
    @ApiOperation({ summary: 'Mengambil ringkasan rekonsiliasi berdasarkan range' })
    @ApiResponse({ status: 200, description: 'Berhasil mengambil ringkasan rekonsiliasi berdasarkan range' })
    @RequirePermission('report:read')
    getSummaryRekonsiliasiRange(@Query() query: any) {
        return this.reportsService.getSummaryRekonsiliasiRange(query);
    }
}