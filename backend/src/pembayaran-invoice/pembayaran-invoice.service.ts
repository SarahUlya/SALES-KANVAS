
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreatePembayaranInvoiceDto,
  UpdatePembayaranInvoiceDto,
} from './dto/create-pembayaran-invoice.dto';
import { Prisma } from '@prisma/client';

@Injectable()
export class PembayaranInvoiceService {
  constructor(private readonly prisma: PrismaService) { }

  async create(dto: CreatePembayaranInvoiceDto) {
    return this.prisma.$transaction(
      async (tx) => {
        const invoice = await tx.invoiceOutlet.findUnique({
          where: { id_invoice: dto.id_invoice },
        });

        if (!invoice) {
          throw new NotFoundException('Invoice tidak ditemukan');
        }

        if (invoice.status !== 'KREDIT') {
          throw new BadRequestException(
            'Pembayaran piutang hanya berlaku untuk Invoice KREDIT',
          );
        }

        const pembayaranSebelumnya =
          await tx.pembayaranInvoice.aggregate({
            where: { id_invoice: dto.id_invoice },
            _sum: { jumlah: true },
          });

        const totalDibayar = new Prisma.Decimal(
          pembayaranSebelumnya._sum.jumlah ?? 0,
        );

        const totalInvoice = new Prisma.Decimal(invoice.total);
        const jumlahPembayaran = new Prisma.Decimal(dto.jumlah);
        const sisaTagihan = totalInvoice.minus(totalDibayar);

        if (jumlahPembayaran.greaterThan(sisaTagihan)) {
          throw new BadRequestException(
            `Pembayaran melebihi sisa tagihan. Sisa tagihan: ${sisaTagihan.toString()}`,
          );
        }

        const pembayaran = await tx.pembayaranInvoice.create({
          data: {
            id_invoice: dto.id_invoice,
            tanggal: new Date(dto.tanggal),
            jumlah: jumlahPembayaran,
            metode: dto.metode,
          },
          include: {
            invoice: true,
          },
        });

        await tx.kartuPiutangOutlet.create({
          data: {
            id_outlet: invoice.id_outlet,
            id_invoice: invoice.id_invoice,
            id_pembayaran: pembayaran.id_pembayaran,
            tanggal: pembayaran.tanggal,
            debit: 0,
            kredit: pembayaran.jumlah,
            keterangan: `Pembayaran Invoice Outlet #${invoice.id_invoice}`,
          },
        });

        return pembayaran;
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      },
    );
  }

  async findAll() {
    return this.prisma.pembayaranInvoice.findMany({
      include: {
        invoice: true,
      },
      orderBy: {
        id_pembayaran: 'desc',
      },
    });
  }

  async findOne(id: number) {
    const pembayaran = await this.prisma.pembayaranInvoice.findUnique({
      where: { id_pembayaran: id },
      include: {
        invoice: true,
      },
    });

    if (!pembayaran) {
      throw new NotFoundException('Pembayaran invoice tidak ditemukan');
    }

    return pembayaran;
  }


  async update(
    id: number,
    dto: UpdatePembayaranInvoiceDto,
  ) {
    return this.prisma.$transaction(
      async (tx) => {
        const existing = await tx.pembayaranInvoice.findUnique({
          where: { id_pembayaran: id },
          include: {
            invoice: true,
            kartuPiutang: true,
          },
        });

        if (!existing) {
          throw new NotFoundException(
            'Pembayaran invoice tidak ditemukan',
          );
        }

        const invoiceId = dto.id_invoice ?? existing.id_invoice;

        const invoice = await tx.invoiceOutlet.findUnique({
          where: { id_invoice: invoiceId },
        });

        if (!invoice) {
          throw new NotFoundException('Invoice tidak ditemukan');
        }

        if (invoice.status !== 'KREDIT') {
          throw new BadRequestException(
            'Pembayaran piutang hanya berlaku untuk Invoice KREDIT',
          );
        }

        const pembayaranLain =
          await tx.pembayaranInvoice.aggregate({
            where: {
              id_invoice: invoiceId,
              id_pembayaran: { not: id },
            },
            _sum: { jumlah: true },
          });

        const totalDibayarLain = new Prisma.Decimal(
          pembayaranLain._sum.jumlah ?? 0,
        );

        const totalInvoice = new Prisma.Decimal(invoice.total);
        const jumlahPembayaran = new Prisma.Decimal(
          dto.jumlah ?? existing.jumlah,
        );

        const sisaTagihan = totalInvoice.minus(totalDibayarLain);

        if (jumlahPembayaran.greaterThan(sisaTagihan)) {
          throw new BadRequestException(
            `Pembayaran melebihi sisa tagihan. Sisa tagihan: ${sisaTagihan.toString()}`,
          );
        }

        const tanggalPembayaran =
          dto.tanggal !== undefined
            ? new Date(dto.tanggal)
            : existing.tanggal;

        const pembayaran = await tx.pembayaranInvoice.update({
          where: { id_pembayaran: id },
          data: {
            ...(dto.id_invoice !== undefined && {
              id_invoice: invoiceId,
            }),
            ...(dto.tanggal !== undefined && {
              tanggal: tanggalPembayaran,
            }),
            ...(dto.jumlah !== undefined && {
              jumlah: jumlahPembayaran,
            }),
            ...(dto.metode !== undefined && {
              metode: dto.metode,
            }),
          },
          include: {
            invoice: true,
          },
        });

        const dataPiutang = {
          id_outlet: invoice.id_outlet,
          id_invoice: invoice.id_invoice,
          tanggal: tanggalPembayaran,
          debit: 0,
          kredit: jumlahPembayaran,
          keterangan: `Pembayaran Invoice Outlet #${invoice.id_invoice}`,
        };

        if (existing.kartuPiutang) {
          await tx.kartuPiutangOutlet.update({
            where: {
              id_piutang: existing.kartuPiutang.id_piutang,
            },
            data: dataPiutang,
          });
        } else {
          await tx.kartuPiutangOutlet.create({
            data: {
              ...dataPiutang,
              id_pembayaran: id,
            },
          });
        }

        return pembayaran;
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      },
    );
  }


  async remove(id: number) {
    return this.prisma.$transaction(
      async (tx) => {
        const pembayaran = await tx.pembayaranInvoice.findUnique({
          where: { id_pembayaran: id },
        });

        if (!pembayaran) {
          throw new NotFoundException(
            'Pembayaran invoice tidak ditemukan',
          );
        }

        await tx.kartuPiutangOutlet.deleteMany({
          where: { id_pembayaran: id },
        });

        return tx.pembayaranInvoice.delete({
          where: { id_pembayaran: id },
        });
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      },
    );
  }

}
