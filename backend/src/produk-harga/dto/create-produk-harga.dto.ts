
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const ProdukHargaItemSchema = z.object({
  id_tipe_harga: z.number().int().positive(),
  harga: z.number().positive(),
}).strict();

export const CreateProdukHargaSchema = z.object({
  id_produk: z.number().int().positive(),
  daftar_harga: z.array(ProdukHargaItemSchema),
}).strict();

export class CreateProdukHargaDto extends createZodDto(
  CreateProdukHargaSchema,
) {}
