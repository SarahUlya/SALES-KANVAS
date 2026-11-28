
import {
  Body,
  Controller,
  Get,
  Headers,
  Ip,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
  ApiHeader,
} from '@nestjs/swagger';
import { VisitService } from './visit.service';
import { CreateVisitDto } from './dto/create-visit.dto';
import { UpdateStatusVisitDto } from './dto/update-visit.dto';
import { FindAllVisitDto } from './dto/find-all-visit.dto';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { PermissionsGuard } from '../common/guards/permission.guard';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { ResponseMessage } from '../common/decorators/response-message.decorator';
import { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';

@ApiTags('Visit')
@ApiBearerAuth()
@Controller('visit')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class VisitController {
  constructor(private readonly visitService: VisitService) { }

  @Post()
  @ApiOperation({ summary: 'Membuat Visit Baru' })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: false,
    description: 'Key untuk mencegah pembuatan Visit duplikat',
  })
  @ApiResponse({ status: 201, description: 'Visit berhasil dibuat' })
  @ApiResponse({ status: 400, description: 'Idempotency-Key tidak valid' })
  @RequirePermission('visit:write')
  @ResponseMessage('Visit created successfully')
  create(
    @Body() dto: CreateVisitDto,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    if (
      idempotencyKey &&
      !/^[\w-]{1,100}$/.test(idempotencyKey)
    ) {
      throw new BadRequestException('Invalid Idempotency-Key');
    }

    return this.visitService.create(
      dto,
      user.id_user,
      ip,
      idempotencyKey,
    );
  }

  @Get()
  @ApiOperation({ summary: 'Mengambil daftar Visit' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil daftar Visit' })
  @RequirePermission('visit:read')
  @ResponseMessage('List Visit')
  findAll(@Query() query: FindAllVisitDto) {
    return this.visitService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Mengambil detail Visit' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Visit' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil detail Visit' })
  @RequirePermission('visit:read')
  @ResponseMessage('Visit found')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.visitService.findOne(id);
  }

  @Patch(':id/update-status')
  @ApiOperation({ summary: 'Memperbarui Status Visit' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Visit' })
  @ApiResponse({ status: 200, description: 'Status visit berhasil diperbarui' })
  @RequirePermission('visit:write')
  @ResponseMessage('Visit status updated successfully')
  updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateStatusVisitDto,
  ) {
    return this.visitService.updateStatus(id, dto);
  }
}
