
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const UpdateKasbonProdukSchema = z.object({
  tanggal: z.iso.date().optional(),
  keterangan: z.string().max(255).optional(),
  detailKasbonProduk: z.array(
    z.object({
      id_produk: z.number().int().positive(),
      qty: z.number().int().positive(),
    }),
  ).min(1).optional(),
}).strict();

export class UpdateKasbonProdukDto extends createZodDto(
  UpdateKasbonProdukSchema,
) {}
