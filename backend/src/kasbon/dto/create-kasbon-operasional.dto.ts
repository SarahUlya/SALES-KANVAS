
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const CreateKasbonOperasionalSchema = z.object({
  id_karyawan: z.number().int().positive(),
  tanggal: z.iso.date(),
  jumlah: z.number().nonnegative(),
  keterangan: z.string().max(255).optional(),
}).strict();

export class CreateKasbonOperasionalDto extends createZodDto(
  CreateKasbonOperasionalSchema,
) {}
