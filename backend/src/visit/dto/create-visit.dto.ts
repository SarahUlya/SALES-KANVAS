
import { z } from 'zod';
import { createZodDto } from 'nestjs-zod';

const createVisitSchema = z.object({
  id_outlet: z.number().int().positive(),
  tanggal: z.iso.date(),
  catatan: z.string().max(255).optional().nullable(),
}).strict();

export class CreateVisitDto extends createZodDto(createVisitSchema) {}
