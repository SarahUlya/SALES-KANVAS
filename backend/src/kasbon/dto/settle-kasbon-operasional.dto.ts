
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const SettleKasbonOperasionalSchema = z.object({
  total_pengeluaran: z.number().nonnegative(),
}).strict();

export class SettleKasbonOperasionalDto extends createZodDto(
  SettleKasbonOperasionalSchema,
) {}
