import {
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PLAN_STATUS } from './plan.dto';
import { PlanService } from './plan.service';
import { ProdukInService } from '../produk-in/produk-in.service';
import { ReturService } from '../retur/retur.service';
import { InvoiceService } from '../invoice/invoice.service';
import { ProdukOutService } from '../produk-out/produk-out.service';

describe('PlanService', () => {
  let service: PlanService;
  let tx: {
    karyawan: {
      findMany: jest.Mock;
    };
    rencanaKanvas: {
      create: jest.Mock;
      findUniqueOrThrow: jest.Mock;
      findMany: jest.Mock;
      count: jest.Mock;
      update: jest.Mock;
    };
    kasbonProduk: {
      findUnique: jest.Mock;
      updateMany: jest.Mock;
    };
    kasbonOperasional: {
      findUnique: jest.Mock;
      updateMany: jest.Mock;
    };
    produkIn: {
      findMany: jest.Mock;
    };
    invoiceReturProduk: {
      findMany: jest.Mock;
    };
    invoiceOutlet: {
      findMany: jest.Mock;
    };
    produkOut: {
      findMany: jest.Mock;
    };
    pembayaranInvoice: {
      aggregate: jest.Mock;
    };
    kartuPiutangOutlet: {
      create: jest.Mock;
    };
    $queryRaw: jest.Mock;
  };
  let transaction: jest.Mock;
  let produkInService: ProdukInService;
  let returService: ReturService;
  let invoiceService: InvoiceService;
  let produkOutService: ProdukOutService;

  beforeEach(() => {
    tx = {
      karyawan: {
        findMany: jest.fn().mockResolvedValue([{ id_karyawan: 1 }]),
      },
      rencanaKanvas: {
        create: jest.fn().mockResolvedValue({ id_rencana: 1 }),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        findUniqueOrThrow: jest.fn().mockResolvedValue({
          id_rencana: 1,
          id_karyawan: 1,
          tanggal: new Date('2026-10-28'),
          status: PLAN_STATUS.DRAFT,
        }),
        update: jest.fn().mockResolvedValue({
          id_rencana: 1,
          status: PLAN_STATUS.BATAL,
        }),
      },
      kasbonProduk: {
        findUnique: jest.fn().mockResolvedValue(null),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      kasbonOperasional: {
        findUnique: jest.fn().mockResolvedValue(null),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      produkIn: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      invoiceReturProduk: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      invoiceOutlet: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      produkOut: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      pembayaranInvoice: {
        aggregate: jest.fn().mockResolvedValue({ _sum: { jumlah: 0 } }),
      },
      kartuPiutangOutlet: {
        create: jest.fn().mockResolvedValue({}),
      },
      $queryRaw: jest.fn().mockResolvedValue([{ id_rencana: 1 }]),
    };

    transaction = jest.fn(
      (callback: (client: typeof tx) => Promise<unknown>) =>
        callback(tx),
    );

    produkInService = {
      cancelByPlanInTransaction: jest.fn().mockResolvedValue({}),
    } as unknown as ProdukInService;

    returService = {
      cancelStockInTransaction: jest.fn().mockResolvedValue({}),
    } as unknown as ReturService;

    invoiceService = {
      cancelStockInTransaction: jest.fn().mockResolvedValue({}),
    } as unknown as InvoiceService;

    produkOutService = {
      cancelInTransaction: jest.fn().mockResolvedValue({}),
    } as unknown as ProdukOutService;

    service = new PlanService(
      {
        $transaction: transaction,
        rencanaKanvas: tx.rencanaKanvas,
      } as unknown as PrismaService,
      produkInService,
      returService,
      invoiceService,
      produkOutService,
    );
  });

  it('creates a plan with DRAFT status', async () => {
    tx.karyawan.findMany.mockResolvedValue([
      { id_karyawan: 1 },
      { id_karyawan: 2 },
    ]);

    await service.create(
      {
        anggota: [
          { id_karyawan: 1, role: 'SALES' },
          { id_karyawan: 2, role: 'HELPER' },
        ],
        id_kendaraan: 2,
        id_wilayah: 3,
        tanggal: '2026-10-27',
        status: 'DISETUJUI',
        detailRencana: [],
      },
      1,
      '127.0.0.1',
    );

    expect(tx.rencanaKanvas.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          id_karyawan: 1,
          status: PLAN_STATUS.DRAFT,
          anggota: {
            create: [
              { id_karyawan: 1, role: 'SALES', is_primary: true },
              { id_karyawan: 2, role: 'HELPER', is_primary: false },
            ],
          },
        }),
        include: expect.objectContaining({
          karyawan: true,
          anggota: {
            include: { karyawan: true },
            orderBy: { id_karyawan: 'asc' },
          },
        }),
      }),
    );
  });

  it('uses an explicitly selected primary even when another member has role SALES', async () => {
    tx.karyawan.findMany.mockResolvedValue([
      { id_karyawan: 1 },
      { id_karyawan: 2 },
    ]);

    await service.create(
      {
        anggota: [
          { id_karyawan: 1, role: 'SALES' },
          { id_karyawan: 2, role: 'DRIVER', is_primary: true },
        ],
        id_kendaraan: 2,
        id_wilayah: 3,
        tanggal: '2026-10-27',
        detailRencana: [],
      },
      1,
      '127.0.0.1',
    );

    expect(tx.rencanaKanvas.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          id_karyawan: 2,
          anggota: {
            create: [
              { id_karyawan: 1, role: 'SALES', is_primary: false },
              { id_karyawan: 2, role: 'DRIVER', is_primary: true },
            ],
          },
        }),
      }),
    );
  });

  it('cancels a plan and executes downstream reversals in sequence', async () => {
    tx.produkIn.findMany.mockResolvedValue([{ id_produk_in: 10 }]);
    tx.invoiceReturProduk.findMany.mockResolvedValue([{ id_retur: 20, jenis_transaksi: 'KREDIT', id_outlet: 8, detailRetur: [{ harga: 50, qty: 2 }] }]);
    tx.invoiceOutlet.findMany.mockResolvedValue([{ id_invoice: 30, status: 'KREDIT', total: 100, id_outlet: 8 }]);
    tx.produkOut.findMany.mockResolvedValue([{ id_produk_out: 40, status: 'DRAFT' }]);

    await service.updateStatus(1, { status: PLAN_STATUS.BATAL });

    expect(produkInService.cancelByPlanInTransaction).toHaveBeenCalledWith(tx, 10, 1);
    expect(returService.cancelStockInTransaction).toHaveBeenCalledWith(tx, 20);
    expect(invoiceService.cancelStockInTransaction).toHaveBeenCalledWith(tx, 30);
    expect(produkOutService.cancelInTransaction).toHaveBeenCalledWith(tx, 40, 1);
    expect(tx.rencanaKanvas.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id_rencana: 1 },
        data: { status: PLAN_STATUS.BATAL },
      }),
    );
  });

  it('rejects cancelling a plan that is already BATAL', async () => {
    tx.rencanaKanvas.findUniqueOrThrow.mockResolvedValue({
      id_rencana: 1,
      status: PLAN_STATUS.BATAL,
    });

    await expect(
      service.updateStatus(1, { status: PLAN_STATUS.BATAL }),
    ).rejects.toThrow('Plan yang sudah dibatalkan tidak dapat diubah');

    expect(tx.rencanaKanvas.update).not.toHaveBeenCalled();
  });
});
