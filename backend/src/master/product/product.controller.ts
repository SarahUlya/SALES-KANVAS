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
import { CreateProductDto, UpdateProductDto } from './product.dto';
import { ProductService } from './product.service';

@ApiTags('Master Product')
@ApiBearerAuth()
@Controller('master/product')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ProductController {
  constructor(private readonly productService: ProductService) {}

  @Get()
  @ApiOperation({ summary: 'Mengambil daftar Product' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil daftar Product' })
  @RequirePermission('produk:read')
  findAll() {
    return this.productService.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Mengambil detail Product' })
  @ApiResponse({ status: 200, description: 'Berhasil mengambil detail Product' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Product' })
  @RequirePermission('produk:read')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.productService.findOne(id);
  }

  @Post()
  @ApiOperation({ summary: 'Membuat Product Baru' })
  @ApiResponse({ status: 201, description: 'Product berhasil dibuat' })
  @RequirePermission('produk:write')
  create(
    @Body() dto: CreateProductDto,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.productService.create(dto, user.id_user, ip);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Memperbarui Product' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Product' })
  @ApiResponse({ status: 200, description: 'Product berhasil diperbarui' })
  @RequirePermission('produk:write')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateProductDto,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.productService.update(id, dto, user.id_user, ip);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Menghapus Product' })
  @ApiParam({ name: 'id', type: Number, description: 'ID Product' })
  @ApiResponse({ status: 200, description: 'Product berhasil dihapus' })
  @RequirePermission('produk:write')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.productService.remove(id);
  }
}
