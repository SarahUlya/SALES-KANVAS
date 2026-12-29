
import { z } from 'zod';
import { createZodDto } from 'nestjs-zod';

export const CreateOutletSchema = z.object({
  id_wilayah: z.number().int().positive(),
  id_tipe_harga: z.number().int().positive(),
  nama_outlet: z.string().min(1),
  alamat: z.string().optional().nullable(),
  no_hp: z.string().optional().nullable(),
}).strict();

export const UpdateOutletSchema = CreateOutletSchema.partial();

export class CreateOutletDto extends createZodDto(CreateOutletSchema) {}

export class UpdateOutletDto extends createZodDto(
  UpdateOutletSchema,
) {}
