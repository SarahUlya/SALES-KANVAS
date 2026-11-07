import { z } from 'zod';
import { createZodDto } from 'nestjs-zod';

const onloadingKasbonProdukSchema = z.object({
  id_gudang: z.number().int().positive(),
}).strict();

export class OnloadingKasbonProdukDto extends createZodDto(
  onloadingKasbonProdukSchema,
) {}