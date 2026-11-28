
import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Ip,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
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
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { PermissionsGuard } from '../common/guards/permission.guard';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { ResponseMessage } from '../common/decorators/response-message.decorator';
import { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import {
  CreatePlanDto,
  FindAllPlanDto,
  UpdatePlanDto,
  UpdateStatusPlanDto,
  PLAN_STATUS
} from './plan.dto';
import { PlanService } from './plan.service';

@ApiTags('Plan')
@ApiBearerAuth()
@Controller('plan')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class PlanController {
  constructor(private readonly planService: PlanService) { }

  @Post()
  @RequirePermission('plan:write')
  @ApiOperation({ summary: 'Membuat Plan baru' })
  @ApiResponse({ status: 201, description: 'Plan berhasil dibuat' })
  @ApiResponse({ status: 400, description: 'Data Plan tidak valid' })
  @ApiResponse({ status: 401, description: 'Token tidak valid atau tidak tersedia' })
  @ApiResponse({ status: 403, description: 'Tidak memiliki permission plan:write' })
  @ApiResponse({ status: 409, description: 'Terjadi konflik data' })
  @ResponseMessage('Plan created successfully')
  create(
    @Body() dto: CreatePlanDto,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.planService.create(dto, user.id_user, ip);
  }

  @Get()
  @RequirePermission('plan:read')
  @ApiOperation({ summary: 'Mengambil daftar Plan' })
  @ApiResponse({ status: 200, description: 'Daftar Plan berhasil diambil' })
  @ApiResponse({ status: 401, description: 'Token tidak valid atau tidak tersedia' })
  @ApiResponse({ status: 403, description: 'Tidak memiliki permission plan:read' })
  @ResponseMessage('List Plan')
  findAll(@Query() query: FindAllPlanDto) {
    return this.planService.findAll(query);
  }

  @Get(':id')
  @RequirePermission('plan:read')
  @ApiOperation({ summary: 'Mengambil detail Plan berdasarkan ID' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Plan' })
  @ApiResponse({ status: 200, description: 'Detail Plan berhasil ditemukan' })
  @ApiResponse({ status: 400, description: 'ID Plan tidak valid' })
  @ApiResponse({ status: 401, description: 'Token tidak valid atau tidak tersedia' })
  @ApiResponse({ status: 403, description: 'Tidak memiliki permission plan:read' })
  @ApiResponse({ status: 404, description: 'Plan tidak ditemukan' })
  @ResponseMessage('Plan found')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.planService.findOne(id);
  }

  @Patch(':id/update-status')
  @RequirePermission('plan:approve', 'plan:cancel')
  @ApiOperation({ summary: 'Mengubah status Plan' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Plan' })
  @ApiResponse({ status: 200, description: 'Status Plan berhasil diubah' })
  @ApiResponse({ status: 400, description: 'Transisi status tidak valid' })
  @ApiResponse({ status: 403, description: 'Tidak memiliki permission' })
  @ResponseMessage('Plan status updated')
  updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateStatusPlanDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const roleName = user.role?.name.trim().toLowerCase();
    const isSuperAdmin =
      roleName === 'superadmin' || roleName === 'super admin';

    if (!isSuperAdmin) {
      const requiredPermission =
        dto.status === PLAN_STATUS.DISETUJUI
          ? 'plan:approve'
          : dto.status === PLAN_STATUS.BATAL
            ? 'plan:cancel'
            : null;

      if (
        requiredPermission &&
        !user.permissions.includes(requiredPermission)
      ) {
        throw new ForbiddenException(
          `Tidak memiliki permission ${requiredPermission}`,
        );
      }
    }

    return this.planService.updateStatus(id, dto);
  }

  @Patch(':id')
  @RequirePermission('plan:write')
  @ApiOperation({ summary: 'Melakukan revisi Plan' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Plan yang akan direvisi' })
  @ApiResponse({ status: 200, description: 'Plan berhasil direvisi' })
  @ApiResponse({ status: 400, description: 'Data revisi tidak valid' })
  @ApiResponse({ status: 401, description: 'Token tidak valid atau tidak tersedia' })
  @ApiResponse({ status: 403, description: 'Tidak memiliki permission plan:write' })
  @ApiResponse({ status: 404, description: 'Plan tidak ditemukan' })
  @ResponseMessage('Plan revised successfully')
  revise(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdatePlanDto,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.planService.revise(id, dto, user.id_user, ip);
  }
}