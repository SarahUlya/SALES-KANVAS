import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const UpdateKasbonSchema = z.object({
  tanggal: z.iso.date().optional(),
  jumlah: z.number().nonnegative().optional(),
  keterangan: z.string().max(255).optional(),
}).strict();

export class UpdateKasbonDto extends createZodDto(UpdateKasbonSchema) { }