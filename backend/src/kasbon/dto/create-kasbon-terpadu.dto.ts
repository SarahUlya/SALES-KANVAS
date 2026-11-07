import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

const kasbonProdukSchema = z.object({
  id_karyawan: z.number().int().positive(),
  tanggal: z.iso.date(),
  keterangan: z.string().max(255).optional(),
  detailKasbonProduk: z.array(
    z.object({
      id_produk: z.number().int().positive(),
      qty: z.number().int().positive(),
    }).strict(),
  ).min(1),
}).strict();

const kasbonOperasionalSchema = z.object({
  id_karyawan: z.number().int().positive(),
  tanggal: z.iso.date(),
  jumlah: z.number().nonnegative(),
  keterangan: z.string().max(255).optional(),
}).strict();

export const CreateKasbonTerpaduSchema = z.object({
  id_rencana: z.number().int().positive(),
  kasbonProduk: kasbonProdukSchema,
  kasbonOperasional: kasbonOperasionalSchema,
}).strict();

export class CreateKasbonTerpaduDto extends createZodDto(
  CreateKasbonTerpaduSchema,
) {}
