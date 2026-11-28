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
import { CreateMarketAreaDto, UpdateMarketAreaDto } from './market-area.dto';
import { MarketAreaService } from './market-area.service';

@ApiTags('Master Market Area')
@ApiBearerAuth()
@Controller('master/market-area')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class MarketAreaController {
  constructor(private readonly marketAreaService: MarketAreaService) { }

  @Get()
  @ApiOperation({ summary: 'Mengambil daftar Market Area' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil daftar Market Area' })
  @RequirePermission('market-area:read')
  findAll() {
    return this.marketAreaService.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Mengambil detail Market Area' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Wilayah Pasar' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil detail Wilayah Pasar' })
  @RequirePermission('market-area:read')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.marketAreaService.findOne(id);
  }

  @Post()
  @ApiOperation({ summary: 'Membuat Market Area Baru' })
  @ApiResponse({ status: 201, description: 'Market Area berhasil dibuat' })
  @RequirePermission('market-area:write')
  create(
    @Body() dto: CreateMarketAreaDto,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.marketAreaService.create(dto, user.id_user, ip);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Memperbarui Market Area' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Market Area' })
  @ApiResponse({ status: 200, description: 'Market Area berhasil diperbarui' })
  @RequirePermission('market-area:write')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateMarketAreaDto,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.marketAreaService.update(id, dto, user.id_user, ip);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Menghapus Market Area' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Market Area' })
  @ApiResponse({ status: 200, description: 'Market Area berhasil dihapus' })
  @RequirePermission('market-area:write')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.marketAreaService.remove(id);
  }
}
