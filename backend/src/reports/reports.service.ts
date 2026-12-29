
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ReportsService {
    constructor(private readonly prisma: PrismaService) { }

    async getSummarySale(query: any) {
        const { id_karyawan, tanggal_start, tanggal_end } = query;

        return this.prisma.invoiceOutlet.findMany({
            where: {
                rencanaKanvas: {
                    is: {
                        ...(id_karyawan && {
                            OR: [
                                { id_karyawan: Number(id_karyawan) },
                                {
                                    anggota: {
                                        some: {
                                            id_karyawan: Number(id_karyawan),
                                        },
                                    },
                                },
                            ],
                        }),
                        ...(tanggal_start || tanggal_end
                            ? {
                                tanggal: {
                                    ...(tanggal_start && {
                                        gte: new Date(tanggal_start),
                                    }),
                                    ...(tanggal_end && {
                                        lte: new Date(tanggal_end),
                                    }),
                                },
                            }
                            : {}),
                        status: {
                            not: 'BATAL',
                        },
                    },
                },
            },
            include: {
                outlet: true,
                rencanaKanvas: {
                    include: {
                        karyawan: true,
                        wilayahKanvas: true,
                    },
                },
                detailInvoice: {
                    include: {
                        produk: true,
                    },
                },
            },
            orderBy: {
                tanggal: 'desc',
            },
        });
    }

    async getSummarySaleZona(query: any) {
        const { id_wilayah, tanggal_start, tanggal_end } = query;

        return this.prisma.invoiceOutlet.findMany({
            where: {
                rencanaKanvas: {
                    is: {
                        ...(id_wilayah && {
                            id_wilayah: Number(id_wilayah),
                        }),
                        ...(tanggal_start || tanggal_end
                            ? {
                                tanggal: {
                                    ...(tanggal_start && {
                                        gte: new Date(tanggal_start),
                                    }),
                                    ...(tanggal_end && {
                                        lte: new Date(tanggal_end),
                                    }),
                                },
                            }
                            : {}),
                        status: {
                            not: 'BATAL',
                        },
                    },
                },
            },
            include: {
                outlet: true,
                rencanaKanvas: {
                    include: {
                        karyawan: true,
                        wilayahKanvas: true,
                    },
                },
                detailInvoice: {
                    include: {
                        produk: true,
                    },
                },
            },
            orderBy: {
                tanggal: 'desc',
            },
        });
    }


    async getSummaryRekonsiliasiRange(query: any) {
        const { id_karyawan, tanggal_start, tanggal_end } = query;

        const settlements = await this.prisma.settlementProduk.findMany({
            where: {
                rencanaKanvas: {
                    is: {
                        ...(id_karyawan && {
                            OR: [
                                { id_karyawan: Number(id_karyawan) },
                                {
                                    anggota: {
                                        some: {
                                            id_karyawan: Number(id_karyawan),
                                        },
                                    },
                                },
                            ],
                        }),
                        ...(tanggal_start || tanggal_end
                            ? {
                                tanggal: {
                                    ...(tanggal_start && {
                                        gte: new Date(tanggal_start),
                                    }),
                                    ...(tanggal_end && {
                                        lte: new Date(tanggal_end),
                                    }),
                                },
                            }
                            : {}),
                    },
                },
            },
            include: {
                rencanaKanvas: {
                    include: {
                        karyawan: true,
                        anggota: {
                            where: { is_primary: true },
                            include: { karyawan: true },
                        },
                        wilayahKanvas: true,
                    },
                },
                detail: {
                    include: {
                        produk: true,
                    },
                },
            },
            orderBy: {
                tanggal: 'desc',
            },
        });

        return settlements.map((settlement) => {
            const primaryMember = settlement.rencanaKanvas.anggota.find(
                (anggota) => anggota.is_primary,
            );
            if (!primaryMember) {
                throw new Error(
                    `Plan ${settlement.rencanaKanvas.id_rencana} tidak memiliki anggota primary`,
                );
            }

            return {
                id_settlement: settlement.id_settlement,
                tanggal_kanvas: settlement.rencanaKanvas.tanggal,
                sales: primaryMember.karyawan.nama,
                wilayah: settlement.rencanaKanvas.wilayahKanvas.nama_wilayah,
                detail: settlement.detail.map((item) => ({
                    id_produk: item.id_produk,
                    nama_produk: item.produk.nama_produk,
                    qty_kasbon: item.qty_kasbon,
                    qty_terjual:
                        item.qty_tunai + item.qty_kredit + item.qty_sample,
                    qty_sisa_teoritis: item.qty_sisa_teoritis,
                    qty_sisa_aktual: item.qty_sisa_aktual,
                    selisih: item.selisih,
                })),
            };
        });
    }

}
