
import { z } from 'zod';
import { createZodDto } from 'nestjs-zod';

const detailSettlementSchema = z.object({
    id_produk: z.number().int().positive(),
    qty_sisa_aktual: z.number().int().nonnegative(),
    catatan: z.string().max(255).optional().nullable(),
}).strict();

const createSettlementProdukSchema = z.object({
    id_rencana: z.number().int().positive(),
    tanggal: z.iso.date(),
    catatan: z.string().max(255).optional().nullable(),
    detail: z.array(detailSettlementSchema).min(1),
}).strict();

export class CreateSettlementProdukDto extends createZodDto(
    createSettlementProdukSchema,
) { }
