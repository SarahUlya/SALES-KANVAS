import { Prisma } from '@prisma/client';

export function createPembayaranInvoice(
  tx: Prisma.TransactionClient,
  data: Prisma.PembayaranInvoiceUncheckedCreateInput,
) {
  return tx.pembayaranInvoice.create({
    data,
    include: {
      invoice: true,
    },
  });
}
