import {
  Body,
  Controller,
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
  CreateUserDto,
  ResetUserPasswordDto,
  UpdateUserRoleDto,
  UpdateUsernameDto,
} from './user.dto';
import { UserService } from './user.service';

@ApiTags('User')
@ApiBearerAuth()
@Controller('users')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermission('role:manage')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Get()
  @ApiOperation({ summary: 'Mengambil daftar User' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil daftar User' })
  @RequirePermission('user:read')
  findAll() {
    return this.userService.findAll();
  }

  @Post()
  @ApiOperation({ summary: 'Membuat User Baru' })
  @ApiResponse({ status: 201, description: 'User berhasil dibuat' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @RequirePermission('user:write')
  create(@Body() dto: CreateUserDto) {
    return this.userService.create(dto);
  }

  @Patch(':id/role')
  @ApiOperation({ summary: 'Memperbarui Role User' })
  @ApiParam({ name: 'id', type: Number, description: 'ID User' })
  @ApiResponse({ status: 200, description: 'Role user berhasil diperbarui' })
  @ApiResponse({ status: 404, description: 'User tidak ditemukan' })
  @RequirePermission('user:write')
  updateRole(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateUserRoleDto,
  ) {
    return this.userService.updateRole(id, dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Memperbarui Username User' })
  @ApiParam({ name: 'id', type: Number, description: 'ID User' })
  @ApiResponse({ status: 200, description: 'Username user berhasil diperbarui' })
  @ApiResponse({ status: 404, description: 'User tidak ditemukan' })
  @RequirePermission('user:write')
  updateUsername(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateUsernameDto,
  ) {
    return this.userService.updateUsername(id, dto);
  }

  @Patch(':id/reset-password')
  @ApiOperation({ summary: 'Mereset Password User' })
  @ApiParam({ name: 'id', type: Number, description: 'ID User' })
  @ApiResponse({ status: 200, description: 'Password user berhasil direset' })
  @ApiResponse({ status: 404, description: 'User tidak ditemukan' })
  @RequirePermission('user:write')
  resetPassword(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ResetUserPasswordDto,
  ) {
    return this.userService.resetPassword(id, dto);
  }
}
