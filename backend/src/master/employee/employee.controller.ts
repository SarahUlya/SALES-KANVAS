import {
  Body,
  Controller,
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
import { CreateEmployeeDto, UpdateEmployeeDto } from './employee.dto';
import { EmployeeService } from './employee.service';

@ApiTags('Master Employee')
@ApiBearerAuth()
@Controller('master/employee')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class EmployeeController {
  constructor(private readonly employeeService: EmployeeService) {}

  @Get()
  @ApiOperation({ summary: 'Mengambil daftar Karyawan' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil daftar Karyawan' })
  @RequirePermission('employee:read')
  findAll() {
    return this.employeeService.findAll();
  }

  @Get('available-users')
  @ApiOperation({ summary: 'Mengambil daftar Pengguna yang Tersedia' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil daftar Pengguna yang Tersedia' })
  @RequirePermission('employee:write')
  findAvailableUsers() {
    return this.employeeService.findAvailableUsers();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Mengambil detail Karyawan' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Karyawan' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil detail Karyawan' })
  @RequirePermission('employee:read')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.employeeService.findOne(id);
  }

  @Post()
  @ApiOperation({ summary: 'Membuat Karyawan Baru' })
  @ApiResponse({ status: 201, description: 'Karyawan berhasil dibuat' })
  @RequirePermission('employee:write')
  create(
    @Body() dto: CreateEmployeeDto,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.employeeService.create(dto, user.id_user, ip);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Memperbarui Karyawan' })
  @ApiResponse({ status: 200, description: 'Karyawan berhasil diperbarui' })
  @ApiResponse({ status: 400, description: 'Data tidak valid' })
  @ApiResponse({ status: 401, description: 'Tidak terautentikasi' })
  @ApiResponse({ status: 403, description: 'Tidak memiliki izin' })
  @ApiResponse({ status: 404, description: 'Karyawan tidak ditemukan' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Karyawan' })
  @RequirePermission('employee:write')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateEmployeeDto,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.employeeService.update(id, dto, user.id_user, ip);
  }
}
