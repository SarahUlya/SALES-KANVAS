
import { z } from 'zod';
import { createZodDto } from 'nestjs-zod';

const findAllVisitSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(10),
  search: z.string().optional(),
}).strict();

export class FindAllVisitDto extends createZodDto(
  findAllVisitSchema,
) {}
