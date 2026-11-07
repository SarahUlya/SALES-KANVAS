
import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  ParseIntPipe,
  Patch,
  UseGuards,
  Ip,
} from '@nestjs/common';
import { ProdukOutService } from './produk-out.service';
import { CreateProdukOutDto } from './dto/create-produk-out.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permission.guard';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import { ResponseMessage } from '../common/decorators/response-message.decorator';

@Controller('produk-out')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ProdukOutController {
  constructor(private readonly produkOutService: ProdukOutService) { }

  @Post()
  @RequirePermission('produk-out:write')
  @ResponseMessage('Produk Out created successfully')
  create(
    @Body() dto: CreateProdukOutDto,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.produkOutService.create(dto, user.id_user, ip);
  }

  @Patch(':id/cancel')
  @RequirePermission('produk-out:cancel')
  @ResponseMessage('Produk Out cancelled successfully')
  cancel(@Param('id', ParseIntPipe) id: number) {
    return this.produkOutService.cancel(id);
  }


  @Get()
  @RequirePermission('produk-out:read')
  @ResponseMessage('List Produk Out')
  findAll() {
    return this.produkOutService.findAll();
  }

  @Get(':id')
  @RequirePermission('produk-out:read')
  @ResponseMessage('Detail Produk Out')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.produkOutService.findOne(id);
  }
}
