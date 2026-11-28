
import { z } from 'zod';
import { createZodDto } from 'nestjs-zod';

export class FindStokSalesDto extends createZodDto(
  z.object({
    id_rencana: z.coerce.number().int().positive().optional(),
    id_batch: z.coerce.number().int().positive().optional(),
    kondisi: z.enum(['NORMAL', 'RETUR']).optional(),
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(100).default(10),
  }),
) {}
