import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { FindStokSalesDto } from './stok-sales.dto';

const saldoInclude = {
  rencanaKanvas: {
    select: {
      id_rencana: true,
      tanggal: true,
      status: true,
    },
  },
  batch: {
    select: {
      id_batch: true,
      kode_batch: true,
      expired_date: true,
      produk: {
        select: {
          id_produk: true,
          nama_produk: true,
          satuan: true,
        },
      },
    },
  },
} satisfies Prisma.StokSalesInclude;

const mutasiInclude = {
  stokSales: {
    select: {
      id_stok_sales: true,
      rencanaKanvas: {
        select: {
          id_rencana: true,
          tanggal: true,
          status: true,
        },
      },
      kondisi: true,
      batch: {
        select: {
          id_batch: true,
          kode_batch: true,
          expired_date: true,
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
  detailProdukOut: {
    select: {
      id_detail_out: true,
      qty: true,
      produkOut: {
        select: {
          id_produk_out: true,
          id_rencana: true,
          tanggal: true,
          source_type: true,
        },
      },
      produk: {
        select: {
          id_produk: true,
          nama_produk: true,
        },
      },
      batch: {
        select: {
          id_batch: true,
          kode_batch: true,
        },
      },
    },
  },
  detailInvoice: {
    select: {
      id_detail_invoice: true,
      qty: true,
      invoice: {
        select: {
          id_invoice: true,
          tanggal: true,
          status: true,
        },
      },
      produk: {
        select: {
          id_produk: true,
          nama_produk: true,
        },
      },
      batch: {
        select: {
          id_batch: true,
          kode_batch: true,
        },
      },
    },
  },
  detailRetur: {
    select: {
      id_detail_retur: true,
      qty: true,
      harga: true,
      retur: {
        select: {
          id_retur: true,
          tanggal: true,
          status: true,
          jenis_transaksi: true,
          id_rencana: true,
          id_outlet: true,
        },
      },
      produk: {
        select: {
          id_produk: true,
          nama_produk: true,
        },
      },
      batch: {
        select: {
          id_batch: true,
          kode_batch: true,
        },
      },
    },
  },
  reversalOf: {
    select: {
      id_mutasi_stok_sales: true,
      jenis: true,
      qty: true,
      created_at: true,
      reversal_of_id: true,
    },
  },
  reversals: {
    select: {
      id_mutasi_stok_sales: true,
      jenis: true,
      qty: true,
      created_at: true,
      reversal_of_id: true,
    },
    orderBy: [{ created_at: 'desc' }, { id_mutasi_stok_sales: 'desc' }],
  },
} satisfies Prisma.MutasiStokSalesInclude;

@Injectable()
export class StokSalesService {
  constructor(private readonly prisma: PrismaService) { }

  async findSaldo(query: FindStokSalesDto) {
    const { id_rencana, id_batch, kondisi, page, limit } = query;

    const where: Prisma.StokSalesWhereInput = {
      ...(id_rencana !== undefined && { id_rencana }),
      ...(id_batch !== undefined && { id_batch }),
      ...(kondisi !== undefined && { kondisi }),
    };

    const [items, total] = await Promise.all([
      this.prisma.stokSales.findMany({
        where,
        include: saldoInclude,
        orderBy: [
          { id_rencana: 'asc' },
          { id_batch: 'asc' },
        ],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.stokSales.count({ where }),
    ]);

    return {
      items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findMutasi(query: FindStokSalesDto) {
    const { id_rencana, id_batch, kondisi, page, limit } = query;

    const where: Prisma.MutasiStokSalesWhereInput = {
      ...(id_rencana !== undefined && { id_rencana }),
      ...(id_batch !== undefined && { id_batch }),
      ...(kondisi !== undefined && {
        stokSales: {
          is: { kondisi },
        },
      }),
    };

    const [items, total] = await Promise.all([
      this.prisma.mutasiStokSales.findMany({
        where,
        include: mutasiInclude,
        orderBy: [
          { created_at: 'desc' },
          { id_mutasi_stok_sales: 'desc' },
        ],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.mutasiStokSales.count({ where }),
    ]);

    return {
      items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }
}
