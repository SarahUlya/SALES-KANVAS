
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const CreateKasbonSchema = z.object({
  id_karyawan: z.number().int().positive(),
  id_rencana: z.number().int().positive(),
  tanggal: z.iso.date(),
  jumlah: z.number().nonnegative(),
  keterangan: z.string().max(255).optional(),
}).strict();

export class CreateKasbonDto extends createZodDto(CreateKasbonSchema) {}
