
import { z } from 'zod';
import { createZodDto } from 'nestjs-zod';

export const VISIT_STATUS = {
  DIRENCANAKAN: 'DIRENCANAKAN',
  SELESAI: 'SELESAI',
  BATAL: 'BATAL',
} as const;

const updateStatusVisitSchema = z.object({
  status: z.enum([
    VISIT_STATUS.DIRENCANAKAN,
    VISIT_STATUS.SELESAI,
    VISIT_STATUS.BATAL,
  ]),
}).strict();

export class UpdateStatusVisitDto extends createZodDto(
  updateStatusVisitSchema,
) {}
