
import {
  Controller,
  Get,
  Body,
  Patch,
  Param,
  ParseIntPipe,
  UseGuards,
  BadRequestException,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import type { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permission.guard';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { KasbonProdukService } from './kasbon_produk.service';
import { UpdateKasbonProdukDto } from './dto/update-kasbon_produk.dto';
import { OnloadingKasbonProdukDto } from './dto/onloading-kasbon-produk.dto';

@Controller('kasbon-produk')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class KasbonProdukController {
  constructor(
    private readonly kasbonProdukService: KasbonProdukService,
  ) { }

  @Get()
  @RequirePermission('kasbon-produk:read')
  findAll(@Query('id_rencana') idRencana?: string) {
    if (idRencana === undefined) {
      return this.kasbonProdukService.findAll();
    }

    const parsedIdRencana = Number(idRencana);
    if (!Number.isSafeInteger(parsedIdRencana) || parsedIdRencana <= 0) {
      throw new BadRequestException('id_rencana harus berupa bilangan positif');
    }

    return this.kasbonProdukService.findAll(parsedIdRencana);
  }

  @Get(':id')
  @RequirePermission('kasbon-produk:read')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.kasbonProdukService.findOne(id);
  }

  @Patch(':id/onloading')
  @RequirePermission('kasbon-produk:onloading')
  onloading(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: OnloadingKasbonProdukDto,
  ) {
    return this.kasbonProdukService.onloading(id, dto.id_gudang);
  }

  @Patch(':id')
  @RequirePermission('kasbon-produk:write')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateKasbonProdukDto,
    @Req() req: Request & { user: AuthenticatedUser },
  ) {
    return this.kasbonProdukService.update(id, dto, req.user);
  }
}
