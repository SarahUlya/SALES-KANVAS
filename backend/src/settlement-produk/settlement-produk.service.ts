
import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateSettlementProdukDto } from './dto/create-settlement-produk.dto';
import { Prisma } from '@prisma/client';

@Injectable()
export class SettlementProdukService {
  constructor(private readonly prisma: PrismaService) { }

  private async getCalculation(idRencana: number, tx?: Prisma.TransactionClient,
  ) {
    const db = tx ?? this.prisma;

    const plan = await db.rencanaKanvas.findUnique({
      where: { id_rencana: idRencana },
      include: {
        kasbonProduk: {
          include: {
            detailKasbonProduk: {
              include: {
                produk: {
                  select: {
                    id_produk: true,
                    nama_produk: true,
                    satuan: true,
                  },
                },
              },
            },
          },
        },
        invoiceOutlet: {
          include: {
            detailInvoice: true,
          },
        },
      },
    });

    if (!plan) {
      throw new NotFoundException('Plan tidak ditemukan');
    }

    if (!plan.kasbonProduk) {
      throw new BadRequestException(
        'Plan belum memiliki Kasbon Produk',
      );
    }

    const usedByProduct = new Map<number, {
      tunai: number;
      kredit: number;
      sample: number;
    }>();

    for (const invoice of plan.invoiceOutlet) {
      if (
        !['TUNAI', 'KREDIT', 'SAMPLE'].includes(
          invoice.jenis_transaksi ?? '',
        )
      ) {
        throw new BadRequestException(
          `Jenis transaksi Invoice #${invoice.id_invoice} belum valid atau belum diisi`,
        );
      }

      for (const detail of invoice.detailInvoice) {
        const current = usedByProduct.get(detail.id_produk) ?? {
          tunai: 0,
          kredit: 0,
          sample: 0,
        };

        if (invoice.jenis_transaksi === 'TUNAI') {
          current.tunai += detail.qty;
        } else if (invoice.jenis_transaksi === 'KREDIT') {
          current.kredit += detail.qty;
        } else if (invoice.jenis_transaksi === 'SAMPLE') {
          current.sample += detail.qty;
        }

        usedByProduct.set(detail.id_produk, current);
      }
    }

    const kasbonDetails = plan.kasbonProduk.detailKasbonProduk;

    const kasbonProductIds = new Set(
      kasbonDetails.map((detail) => detail.id_produk),
    );

    for (const invoice of plan.invoiceOutlet) {
      for (const detail of invoice.detailInvoice) {
        if (!kasbonProductIds.has(detail.id_produk)) {
          throw new BadRequestException(
            `Produk ID ${detail.id_produk} terdapat pada Invoice tetapi tidak ada dalam Kasbon Produk`,
          );
        }
      }
    }

    const details = kasbonDetails.map((detail) => {
      const used = usedByProduct.get(detail.id_produk) ?? {
        tunai: 0,
        kredit: 0,
        sample: 0,
      };

      const totalTerpakai =
        used.tunai + used.kredit + used.sample;

      const sisaTeoritis = detail.qty - totalTerpakai;

      return {
        id_produk: detail.id_produk,
        nama_produk: detail.produk.nama_produk,
        satuan: detail.produk.satuan,
        qty_kasbon: detail.qty,
        qty_tunai: used.tunai,
        qty_kredit: used.kredit,
        qty_sample: used.sample,
        qty_sisa_teoritis: sisaTeoritis,
      };
    });

    return {
      id_rencana: plan.id_rencana,
      id_kasbon_produk: plan.kasbonProduk.id_kasbon_produk,
      detail: details,
    };
  }

  async findByPlan(idRencana: number) {
    const settlement = await this.prisma.settlementProduk.findUnique({
      where: { id_rencana: idRencana },
      include: {
        detail: {
          include: {
            produk: true,
          },
        },
      },
    });

    if (settlement) {
      return settlement;
    }

    return this.getCalculation(idRencana);
  }

  async create(dto: CreateSettlementProdukDto) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.settlementProduk.findUnique({
        where: {
          id_rencana: dto.id_rencana,
        },
      });

      if (existing) {
        throw new ConflictException(
          'Settlement Produk untuk Plan ini sudah ada',
        );
      }

      const calculation = await this.getCalculation(dto.id_rencana, tx);

      const inputMap = new Map(
        dto.detail.map((item) => [item.id_produk, item]),
      );

      if (inputMap.size !== dto.detail.length) {
        throw new BadRequestException(
          'Produk dalam detail Settlement tidak boleh duplikat',
        );
      }

      if (inputMap.size !== calculation.detail.length) {
        throw new BadRequestException(
          'Jumlah detail Settlement harus sesuai dengan detail Kasbon Produk',
        );
      }

      const detailData = calculation.detail.map((item) => {
        const input = inputMap.get(item.id_produk);

        if (!input) {
          throw new BadRequestException(
            `Sisa aktual produk ${item.nama_produk} belum diinput`,
          );
        }

        return {
          id_produk: item.id_produk,
          qty_kasbon: item.qty_kasbon,
          qty_tunai: item.qty_tunai,
          qty_kredit: item.qty_kredit,
          qty_sample: item.qty_sample,
          qty_sisa_teoritis: item.qty_sisa_teoritis,
          qty_sisa_aktual: input.qty_sisa_aktual,
          selisih:
            input.qty_sisa_aktual - item.qty_sisa_teoritis,
          catatan: input.catatan ?? null,
        };
      });

      return tx.settlementProduk.create({
        data: {
          id_rencana: dto.id_rencana,
          tanggal: new Date(`${dto.tanggal}T00:00:00.000Z`),
          catatan: dto.catatan ?? null,
          detail: {
            create: detailData,
          },
        },
        include: {
          detail: {
            include: {
              produk: true,
            },
          },
        },
      });
    });
  }
}
