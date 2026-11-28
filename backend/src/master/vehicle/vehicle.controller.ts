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
import { CreateVehicleDto, UpdateVehicleDto } from './vehicle.dto';
import { VehicleService } from './vehicle.service';

@ApiTags('Master Vehicle')
@ApiBearerAuth()
@Controller('master/vehicle')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class VehicleController {
  constructor(private readonly vehicleService: VehicleService) {}

  @Get()
  @ApiOperation({ summary: 'Mengambil daftar Vehicle' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil daftar Vehicle' })
  @RequirePermission('vehicle:read')
  findAll() {
    return this.vehicleService.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Mengambil detail Vehicle' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Vehicle' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil detail Vehicle' })
  @RequirePermission('vehicle:read')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.vehicleService.findOne(id);
  }

  @Post()
  @ApiOperation({ summary: 'Membuat Vehicle Baru' })
  @ApiResponse({ status: 201, description: 'Vehicle berhasil dibuat' })
  @RequirePermission('vehicle:write')
  create(
    @Body() dto: CreateVehicleDto,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.vehicleService.create(dto, user.id_user, ip);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Memperbarui Vehicle' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Vehicle' })
  @ApiResponse({ status: 200, description: 'Vehicle berhasil diperbarui' })
  @RequirePermission('vehicle:write')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateVehicleDto,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.vehicleService.update(id, dto, user.id_user, ip);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Menghapus Vehicle' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Vehicle' })
  @ApiResponse({ status: 200, description: 'Vehicle berhasil dihapus' })
  @RequirePermission('vehicle:write')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.vehicleService.remove(id);
  }
}
