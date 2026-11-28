import {
  Body,
  Controller,
  Delete,
  Get,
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
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { PermissionsGuard } from '../common/guards/permission.guard';
import {
  CreateRoleDto,
  UpdateRoleDto,
  UpdateRolePermissionsDto,
} from './role.dto';
import { RoleService } from './role.service';

@ApiTags('Role')
@ApiBearerAuth()
@Controller('roles')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermission('role:manage')
export class RoleController {
  constructor(private readonly roleService: RoleService) {}

  @Get()
  @ApiOperation({ summary: 'Mengambil daftar Role' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil daftar Role' })
  findAll() {
    return this.roleService.findAll();
  }

  @Get('permissions')
  @ApiOperation({ summary: 'Mengambil daftar Permissions' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil daftar Permissions' })
  findAllPermissions() {
    return this.roleService.findAllPermissions();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Mengambil detail Role' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Role' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil detail Role' })
  @ApiResponse({ status: 404, description: 'Role tidak ditemukan' })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.roleService.findOne(id);
  }

  @Post()
  @ApiOperation({ summary: 'Membuat Role Baru' })
  @ApiResponse({ status: 201, description: 'Role berhasil dibuat' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  create(@Body() dto: CreateRoleDto) {
    return this.roleService.create(dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Memperbarui Role' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Role' })
  @ApiResponse({ status: 200, description: 'Role berhasil diperbarui' })
  @ApiResponse({ status: 404, description: 'Role tidak ditemukan' })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateRoleDto,
  ) {
    return this.roleService.update(id, dto);
  }

  @Patch(':id/permissions')
  @ApiOperation({ summary: 'Memperbarui Permissions Role' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Role' })
  @ApiResponse({ status: 200, description: 'Permissions role berhasil diperbarui' })
  @ApiResponse({ status: 404, description: 'Role tidak ditemukan' })
  updatePermissions(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateRolePermissionsDto,
  ) {
    return this.roleService.updatePermissions(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Menghapus Role' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Role' })
  @ApiResponse({ status: 200, description: 'Role berhasil dihapus' })
  @ApiResponse({ status: 404, description: 'Role tidak ditemukan' })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.roleService.remove(id);
  }
}
