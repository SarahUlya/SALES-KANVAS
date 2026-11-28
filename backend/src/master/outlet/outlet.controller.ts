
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
import { OutletService } from './outlet.service';
import {
  CreateOutletDto,
  UpdateOutletDto,
} from './dto/create-outlet.dto';

@ApiTags('Master Outlet')
@ApiBearerAuth()
@Controller('master/outlet')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class OutletController {
  constructor(private readonly outletService: OutletService) {}

  @Get()
  @ApiOperation({ summary: 'Mengambil daftar Outlet' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil daftar Outlet' })
  @RequirePermission('outlet:read')
  findAll() {
    return this.outletService.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Mengambil detail Outlet' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil detail Outlet' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Outlet' })
  @RequirePermission('outlet:read')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.outletService.findOne(id);
  }

  @Post()
  @ApiOperation({ summary: 'Membuat Outlet Baru' })
  @ApiResponse({ status: 201, description: 'Outlet berhasil dibuat' })
  @RequirePermission('outlet:write')
  create(
    @Body() dto: CreateOutletDto,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.outletService.create(dto, user.id_user, ip);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Memperbarui Outlet' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Outlet' })
  @ApiResponse({ status: 200, description: 'Outlet berhasil diperbarui' })
  @RequirePermission('outlet:write')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateOutletDto,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.outletService.update(id, dto, user.id_user, ip);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Menghapus Outlet' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Outlet' })
  @ApiResponse({ status: 200, description: 'Outlet berhasil dihapus' })
  @RequirePermission('outlet:write')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.outletService.remove(id);
  }
}
