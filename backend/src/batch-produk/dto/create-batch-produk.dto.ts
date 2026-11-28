
import { z } from 'zod';
import { createZodDto } from 'nestjs-zod';

const batchProdukSchema = z.object({
  id_produk: z.number().int().positive(),
  kode_batch: z.string().optional().nullable(),
  expired_date: z.iso.date(),
  stok: z.number().int().min(0),
}).strict();

const updateBatchProdukSchema = z.object({
  id_produk: z.number().int().positive().optional(),
  kode_batch: z.string().nullable().optional(),
  expired_date: z.iso.date().optional(),
}).strict();

export class CreateBatchProdukDto extends createZodDto(
  batchProdukSchema,
) { }

export class UpdateBatchProdukDto extends createZodDto(
  updateBatchProdukSchema,
) { }
