import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { ProdukHargaItemSchema } from './create-produk-harga.dto';

export const UpdateProdukHargaSchema = z.object({
  daftar_harga: z.array(ProdukHargaItemSchema),
}).strict();

export class UpdateProdukHargaDto extends createZodDto(
  UpdateProdukHargaSchema,
) {}
