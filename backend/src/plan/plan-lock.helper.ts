import { NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

export async function lockPlanForUpdate(
  tx: Prisma.TransactionClient,
  idRencana: number,
): Promise<void> {
  const rows = await tx.$queryRaw<Array<{ id_rencana: number }>>`
    SELECT "id_rencana"
    FROM "rencana_kanvas"
    WHERE "id_rencana" = ${idRencana}
    FOR UPDATE
  `;

  if (rows.length === 0) {
    throw new NotFoundException('Plan tidak ditemukan');
  }
}
