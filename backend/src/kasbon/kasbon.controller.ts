import {
  Body,
  Controller,
  Delete,
  Get,
  ParseIntPipe,
  Param,
  Patch,
  Post,
  UseGuards,
  Req,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permission.guard';
import {
  RequirePermission,
} from '../common/decorators/require-permission.decorator';
import { ResponseMessage } from '../common/decorators/response-message.decorator';
import { KasbonService } from './kasbon.service';
import { CreateKasbonTerpaduDto } from './dto/create-kasbon-terpadu.dto';
import { UpdateKasbonDto } from './dto/update-kasbon.dto';
import type { Request } from 'express';
import type { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';

@Controller('kasbon')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class KasbonController {
  constructor(private readonly kasbonService: KasbonService) { }

  @Post('terpadu')
  @RequirePermission('kasbon:terpadu:create')
  @ResponseMessage('Kasbon terpadu created successfully')
  createTerpadu(
    @Body() dto: CreateKasbonTerpaduDto,
    @Req() req: Request & { user: AuthenticatedUser },
  ) {
    return this.kasbonService.createTerpadu(dto, req.user);
  }

  @Get()
  @RequirePermission('kasbon-operasional:read')
  findAll() {
    return this.kasbonService.findAll();
  }

  @Get(':id')
  @RequirePermission('kasbon-operasional:read')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.kasbonService.findOne(id);
  }

  @Patch(':id')
  @RequirePermission('kasbon-operasional:write')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateKasbonDto: UpdateKasbonDto,
  ) {
    return this.kasbonService.update(id, updateKasbonDto);
  }

}
