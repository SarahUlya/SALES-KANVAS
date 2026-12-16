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
import {
  CreateKasbonMaterialTypeDto,
  UpdateKasbonMaterialTypeDto,
} from './kasbon-material-type.dto';
import { KasbonMaterialTypeService } from './kasbon-material-type.service';

@ApiTags('Master Kasbon Material Type')
@ApiBearerAuth()
@Controller('master/kasbon-material-type')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class KasbonMaterialTypeController {
  constructor(
    private readonly kasbonMaterialTypeService: KasbonMaterialTypeService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Mengambil daftar Kasbon Material Type' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil daftar Kasbon Material Type' })
  @RequirePermission('kasbon-material-type:read')
  findAll() {
    return this.kasbonMaterialTypeService.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Mengambil detail Kasbon Material Type' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Kasbon Material Type' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil detail Kasbon Material Type' })
  @RequirePermission('kasbon-material-type:read')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.kasbonMaterialTypeService.findOne(id);
  }

  @Post()
  @ApiOperation({ summary: 'Membuat Kasbon Material Type Baru' })
  @ApiResponse({ status: 201, description: 'Kasbon Material Type berhasil dibuat' })
  @RequirePermission('kasbon-material-type:write')
  create(
    @Body() dto: CreateKasbonMaterialTypeDto,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.kasbonMaterialTypeService.create(dto, user.id_user, ip);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Memperbarui Kasbon Material Type' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Kasbon Material Type' })
  @ApiResponse({ status: 200, description: 'Kasbon Material Type berhasil diperbarui' })
  @RequirePermission('kasbon-material-type:write')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateKasbonMaterialTypeDto,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.kasbonMaterialTypeService.update(id, dto, user.id_user, ip);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Menghapus Kasbon Material Type' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Kasbon Material Type' })
  @ApiResponse({ status: 200, description: 'Kasbon Material Type berhasil dihapus' })
  @RequirePermission('kasbon-material-type:write')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.kasbonMaterialTypeService.remove(id);
  }
}
