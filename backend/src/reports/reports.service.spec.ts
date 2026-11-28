
import { Test, TestingModule } from '@nestjs/testing';
import { ReportsService } from './reports.service';
import { PrismaService } from '../prisma/prisma.service';

describe('ReportsService', () => {
    let service: ReportsService;
    let prisma: {
        invoiceOutlet: { findMany: jest.Mock };
        settlementProduk: { findMany: jest.Mock };
    };

    beforeEach(async () => {
        prisma = {
            invoiceOutlet: {
                findMany: jest.fn(),
            },
            settlementProduk: {
                findMany: jest.fn(),
            },
        };

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                ReportsService,
                {
                    provide: PrismaService,
                    useValue: prisma,
                },
            ],
        }).compile();

        service = module.get<ReportsService>(ReportsService);
    });

    it('should be defined', () => {
        expect(service).toBeDefined();
    });

    it('should filter Summary Sale by Sales and date, excluding cancelled plans', async () => {
        prisma.invoiceOutlet.findMany.mockResolvedValue([]);

        await service.getSummarySale({
            id_karyawan: '1',
            tanggal_start: '2026-10-01',
            tanggal_end: '2026-10-31',
        });

        expect(prisma.invoiceOutlet.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    rencanaKanvas: {
                        is: {
                            id_karyawan: 1,
                            tanggal: {
                                gte: new Date('2026-10-01'),
                                lte: new Date('2026-10-31'),
                            },
                            status: { not: 'BATAL' },
                        },
                    },
                },
            }),
        );
    });

    it('should filter Summary Sale Zona by zone and date', async () => {
        prisma.invoiceOutlet.findMany.mockResolvedValue([]);

        await service.getSummarySaleZona({
            id_wilayah: '2',
            tanggal_start: '2026-10-01',
            tanggal_end: '2026-10-31',
        });

        expect(prisma.invoiceOutlet.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    rencanaKanvas: {
                        is: {
                            id_wilayah: 2,
                            tanggal: {
                                gte: new Date('2026-10-01'),
                                lte: new Date('2026-10-31'),
                            },
                            status: { not: 'BATAL' },
                        },
                    },
                },
            }),
        );
    });

    it('should calculate reconciliation sold quantity from all transaction types', async () => {
        prisma.settlementProduk.findMany.mockResolvedValue([
            {
                id_settlement: 1,
                rencanaKanvas: {
                    tanggal: new Date('2026-10-31'),
                    karyawan: { nama: 'Ali' },
                    wilayahKanvas: { nama_wilayah: 'Jepara' },
                },
                detail: [
                    {
                        id_produk: 2,
                        produk: { nama_produk: 'Brownies Jenang' },
                        qty_kasbon: 10,
                        qty_tunai: 2,
                        qty_kredit: 3,
                        qty_sample: 1,
                        qty_sisa_teoritis: 4,
                        qty_sisa_aktual: 4,
                        selisih: 0,
                    },
                ],
            },
        ]);

        const result = await service.getSummaryRekonsiliasiRange({
            tanggal_start: '2026-10-01',
            tanggal_end: '2026-10-31',
        });

        expect(prisma.settlementProduk.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    rencanaKanvas: {
                        is: {
                            tanggal: {
                                gte: new Date('2026-10-01'),
                                lte: new Date('2026-10-31'),
                            },
                        },
                    },
                },
            }),
        );

        expect(result[0].detail[0].qty_terjual).toBe(6);
    });
});
