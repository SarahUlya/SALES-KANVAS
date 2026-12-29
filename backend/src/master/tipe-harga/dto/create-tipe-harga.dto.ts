
import { z } from 'zod';
import { createZodDto } from 'nestjs-zod';

const TipeHargaNameSchema = z
  .string()
  .trim()
  .transform((value) => value.replace(/\s+/g, ' '))
  .pipe(z.string().min(1).max(50));

export const CreateTipeHargaSchema = z.object({
  nama_tipe: TipeHargaNameSchema,
}).strict();

export const UpdateTipeHargaSchema = z
  .object({
    nama_tipe: TipeHargaNameSchema.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Minimal satu field harus diisi',
  });

export const SetTipeHargaStatusSchema = z
  .object({
    is_active: z.boolean(),
  })
  .strict();

export class CreateTipeHargaDto extends createZodDto(CreateTipeHargaSchema) {}

export class UpdateTipeHargaDto extends createZodDto(
  UpdateTipeHargaSchema,
) {}

export class SetTipeHargaStatusDto extends createZodDto(
  SetTipeHargaStatusSchema,
) {}
