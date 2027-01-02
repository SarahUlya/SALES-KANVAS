import {
  BadRequestException,
  NotFoundException,
  Injectable,
} from '@nestjs/common';
import { Prisma, SumberPiutang } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { lockPlanForUpdate } from './plan-lock.helper';
import { ProdukInService } from '../produk-in/produk-in.service';
import { ReturService } from '../retur/retur.service';
import { InvoiceService } from '../invoice/invoice.service';
import { ProdukOutService } from '../produk-out/produk-out.service';
import {
  CreatePlanDto,
  FindAllPlanDto,
  PLAN_STATUS,
  UpdatePlanDto,
  UpdateStatusPlanDto,
} from './plan.dto';

@Injectable()
export class PlanService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly produkInService: ProdukInService,
    private readonly returService: ReturService,
    private readonly invoiceService: InvoiceService,
    private readonly produkOutService: ProdukOutService,
  ) { }

  private readonly includeRelations = {
    karyawan: true,
    anggota: {
      include: { karyawan: true },
      orderBy: { id_karyawan: 'asc' },
    },
    kendaraan: true,
    wilayahKanvas: true,
    detailRencana: { include: { outlet: true } },
    kasbonProduk: {
      include: {
        karyawan: true,
        detailKasbonProduk: {
          include: {
            produk: true,
          },
        },
      },
    },
    kasbonOperasional: {
      include: {
        karyawan: true,
      },
    },
  } satisfies Prisma.RencanaKanvasInclude;

  create(dto: CreatePlanDto, _userId: number, _ip: string) {
    return this.prisma.$transaction(async (tx) => {
      const { detailRencana = [], anggota } = dto;
      const primaryMember = this.selectPrimaryMember(anggota);
      const employeeIds = anggota.map((member) => member.id_karyawan);
      const employees = await tx.karyawan.findMany({
        where: { id_karyawan: { in: employeeIds } },
        select: { id_karyawan: true },
      });
      const existingEmployeeIds = new Set(
        employees.map((employee) => employee.id_karyawan),
      );
      const missingEmployeeIds = employeeIds.filter(
        (id) => !existingEmployeeIds.has(id),
      );

      if (missingEmployeeIds.length > 0) {
        throw new NotFoundException(
          `Karyawan tidak ditemukan: ${missingEmployeeIds.join(', ')}`,
        );
      }

      const plan = await tx.rencanaKanvas.create({
        data: {
          id_karyawan: primaryMember.id_karyawan,
          id_kendaraan: dto.id_kendaraan,
          id_wilayah: dto.id_wilayah,
          tanggal: new Date(dto.tanggal),
          status: PLAN_STATUS.DRAFT,
          anggota: {
            create: anggota.map((member) => ({
              id_karyawan: member.id_karyawan,
              role: member.role,
              is_primary: member.id_karyawan === primaryMember.id_karyawan,
            })),
          },
          detailRencana: {
            create: detailRencana.map((detail) => ({
              id_outlet: detail.id_outlet,
              urutan: detail.urutan,
            })),
          },
        },
        include: this.includeRelations,
      });

      return plan;
    });
  }

  async findAll(query: FindAllPlanDto) {
    const {
      page,
      limit,
      search,
      sortOrder,
      status,
      tanggalStart,
      tanggalEnd,
      id_wilayah,
    } = query;

    const where = {
      ...(status && { status }),
      ...(id_wilayah && { id_wilayah }),
      ...(tanggalStart || tanggalEnd
        ? {
          tanggal: {
            ...(tanggalStart && { gte: new Date(tanggalStart) }),
            ...(tanggalEnd && { lte: new Date(tanggalEnd) }),
          },
        }
        : {}),
      ...(search
        ? {
          OR: [
            {
              anggota: {
                some: {
                  karyawan: {
                    is: {
                      nama: { contains: search, mode: 'insensitive' as const },
                    },
                  },
                },
              },
            },
            {
              kendaraan: {
                nomor_plat: {
                  contains: search,
                  mode: 'insensitive' as const,
                },
              },
            },
            {
              wilayahKanvas: {
                nama_wilayah: {
                  contains: search,
                  mode: 'insensitive' as const,
                },
              },
            },
          ],
        }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.rencanaKanvas.findMany({
        where,
        include: this.includeRelations,
        orderBy: { id_rencana: sortOrder },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.rencanaKanvas.count({ where }),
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

  findOne(id: number) {
    return this.prisma.rencanaKanvas.findUniqueOrThrow({
      where: { id_rencana: id },
      include: this.includeRelations,
    });
  }

  private selectPrimaryMember(
    anggota: CreatePlanDto['anggota'],
  ): CreatePlanDto['anggota'][number] {
    if (anggota.length === 0) {
      throw new BadRequestException('Plan harus memiliki minimal satu anggota');
    }

    const employeeIds = anggota.map((member) => member.id_karyawan);
    if (new Set(employeeIds).size !== employeeIds.length) {
      throw new BadRequestException(
        'Satu karyawan tidak boleh terdaftar lebih dari satu kali dalam Plan',
      );
    }

    if (anggota.some((member) => !member.role.trim())) {
      throw new BadRequestException('Role setiap anggota Plan wajib diisi');
    }

    const explicitlyPrimary = anggota.filter(
      (member) => member.is_primary === true,
    );
    if (explicitlyPrimary.length > 1) {
      throw new BadRequestException(
        'Plan hanya boleh memiliki satu anggota primary',
      );
    }
    if (explicitlyPrimary.length === 1) {
      return explicitlyPrimary[0];
    }

    const salesMembers = anggota.filter(
      (member) => member.role.trim().toUpperCase() === 'SALES',
    );
    if (salesMembers.length !== 1) {
      throw new BadRequestException(
        'Tandai satu anggota sebagai primary atau sediakan tepat satu anggota dengan role SALES',
      );
    }

    return salesMembers[0];
  }

  revise(_id: number, _dto: UpdatePlanDto, _userId: number, _ip: string) {
    throw new BadRequestException('Plan tidak dapat direvisi');
  }




  async updateStatus(
    id: number,
    dto: UpdateStatusPlanDto,
  ) {
    {

      return this.prisma.$transaction(async (tx) => {
        // 1. Lock Plan menggunakan lockPlanForUpdate
        await lockPlanForUpdate(tx, id);

        const plan = await tx.rencanaKanvas.findUniqueOrThrow({
          where: { id_rencana: id },
        });

        const nextStatus = dto.status;

        // 2. Validasi Plan masih bisa dibatalkan
        if (plan.status === PLAN_STATUS.BATAL) {
          throw new BadRequestException(
            'Plan yang sudah dibatalkan tidak dapat diubah',
          );
        }

        // APPROVAL PLAN
        if (nextStatus === PLAN_STATUS.DISETUJUI) {
          if (plan.status !== PLAN_STATUS.DRAFT) {
            throw new BadRequestException(
              'Hanya Plan berstatus DRAFT yang dapat disetujui',
            );
          }

          return tx.rencanaKanvas.update({
            where: { id_rencana: id },
            data: { status: PLAN_STATUS.DISETUJUI },
          });
        }

        if (nextStatus === PLAN_STATUS.BATAL) {
          if (
            plan.status !== PLAN_STATUS.DRAFT &&
            plan.status !== PLAN_STATUS.DISETUJUI
          ) {
            throw new BadRequestException(
              'Status Plan ini tidak dapat dibatalkan',
            );
          }

          // 8. Validasi Kasbon
          const kasbonProduk = await tx.kasbonProduk.findUnique({
            where: { id_rencana: id },
            select: {
              id_kasbon_produk: true,
              status: true,
            },
          });

          const kasbonOperasional = await tx.kasbonOperasional.findUnique({
            where: { id_rencana: id },
            select: {
              id_kasbon_operasional: true,
              status: true,
            },
          });

          const kasbonProdukBelumDibatalkan =
            kasbonProduk &&
            kasbonProduk.status !== 'DRAFT' &&
            kasbonProduk.status !== 'BATAL';

          const kasbonOperasionalBelumDibatalkan =
            kasbonOperasional &&
            kasbonOperasional.status !== 'DRAFT' &&
            kasbonOperasional.status !== 'BATAL';

          if (
            kasbonProdukBelumDibatalkan ||
            kasbonOperasionalBelumDibatalkan
          ) {
            throw new BadRequestException(
              'Plan tidak dapat dibatalkan karena Kasbon terkait sudah diproses. Batalkan Kasbon melalui proses masing-masing terlebih dahulu.',
            );
          }

          // 3. Ambil seluruh transaksi turunan Plan
          const [produkIns, returs, invoices, produkOuts] = await Promise.all([
            tx.produkIn.findMany({
              where: {
                detailProdukIn: {
                  some: {
                    detailProdukOut: {
                      produkOut: {
                        id_rencana: id,
                      },
                    },
                  },
                },
                status: { not: 'BATAL' },
              },
              select: { id_produk_in: true },
            }),
            tx.invoiceReturProduk.findMany({
              where: { id_rencana: id },
              include: { detailRetur: true },
            }),
            tx.invoiceOutlet.findMany({
              where: { id_rencana: id },
              include: { detailInvoice: true },
            }),
            tx.produkOut.findMany({
              where: { id_rencana: id },
              select: { id_produk_out: true, status: true },
            }),
          ]);

          // 4. Batalkan ProdukIn terlebih dahulu (agar stok RETUR dilepaskan)
          for (const pIn of produkIns) {
            await this.produkInService.cancelByPlanInTransaction(tx, pIn.id_produk_in, id);
          }

          // 5. Reversal Retur Outlet (stok RETUR & piutang retur)
          for (const retur of returs) {
            await this.returService.cancelStockInTransaction(tx, retur.id_retur);
            if (retur.jenis_transaksi === 'KREDIT') {
              const totalRetur = retur.detailRetur.reduce(
                (sum, d) => sum.add(new Prisma.Decimal(d.harga).mul(d.qty)),
                new Prisma.Decimal(0),
              );
              if (totalRetur.greaterThan(0)) {
                await tx.kartuPiutangOutlet.create({
                  data: {
                    id_outlet: retur.id_outlet,
                    id_retur: retur.id_retur,
                    tanggal: new Date(),
                    debit: totalRetur,
                    kredit: new Prisma.Decimal(0),
                    sumber: SumberPiutang.MANUAL,
                    keterangan: `Pembatalan Retur Outlet #${retur.id_retur} karena Plan dibatalkan`,
                  },
                });
              }
            }
          }

          // 6. Reversal Invoice (pembayaran, kartu piutang, stok NORMAL, tandai batal)
          for (const invoice of invoices) {
            await this.invoiceService.cancelStockInTransaction(tx, invoice.id_invoice);

            if (invoice.status === 'KREDIT') {
              const pembayarans = await tx.pembayaranInvoice.aggregate({
                where: { id_invoice: invoice.id_invoice },
                _sum: { jumlah: true },
              });
              const totalDibayar = new Prisma.Decimal(pembayarans._sum.jumlah ?? 0);
              const sisaPiutang = new Prisma.Decimal(invoice.total).minus(totalDibayar);

              if (sisaPiutang.greaterThan(0)) {
                await tx.kartuPiutangOutlet.create({
                  data: {
                    id_outlet: invoice.id_outlet,
                    id_invoice: invoice.id_invoice,
                    tanggal: new Date(),
                    debit: new Prisma.Decimal(0),
                    kredit: sisaPiutang,
                    sumber: SumberPiutang.MANUAL,
                    keterangan: `Pembatalan sisa piutang Invoice Outlet #${invoice.id_invoice}`,
                  },
                });
              }

              if (totalDibayar.greaterThan(0)) {
                await tx.kartuPiutangOutlet.create({
                  data: {
                    id_outlet: invoice.id_outlet,
                    id_invoice: invoice.id_invoice,
                    tanggal: new Date(),
                    debit: totalDibayar,
                    kredit: new Prisma.Decimal(0),
                    sumber: SumberPiutang.MANUAL,
                    keterangan: `Pembatalan pembayaran/pelunasan Invoice Outlet #${invoice.id_invoice}`,
                  },
                });
              }
            } else if (invoice.status === 'TUNAI') {
              const pembayarans = await tx.pembayaranInvoice.aggregate({
                where: { id_invoice: invoice.id_invoice },
                _sum: { jumlah: true },
              });
              const totalBayar = new Prisma.Decimal(pembayarans._sum.jumlah ?? 0);
              if (totalBayar.greaterThan(0)) {
                await tx.kartuPiutangOutlet.create({
                  data: {
                    id_outlet: invoice.id_outlet,
                    id_invoice: invoice.id_invoice,
                    tanggal: new Date(),
                    debit: totalBayar,
                    kredit: new Prisma.Decimal(0),
                    sumber: SumberPiutang.MANUAL,
                    keterangan: `Pembatalan pembayaran tunai Invoice Outlet #${invoice.id_invoice}`,
                  },
                });
              }
            }
          }

          // 7. Batalkan ProdukOut
          for (const produkOut of produkOuts) {
            if (produkOut.status === 'DRAFT') {
              await this.produkOutService.cancelInTransaction(tx, produkOut.id_produk_out, id);
            }
          }

          // 8. Batalkan Kasbon DRAFT
          if (kasbonProduk?.status === 'DRAFT') {
            const kasbonProdukUpdate = await tx.kasbonProduk.updateMany({
              where: {
                id_kasbon_produk: kasbonProduk.id_kasbon_produk,
                status: 'DRAFT',
              },
              data: { status: 'BATAL' },
            });

            if (kasbonProdukUpdate.count !== 1) {
              throw new BadRequestException(
                'Status Kasbon Produk berubah. Muat ulang data dan coba lagi.',
              );
            }
          }

          if (kasbonOperasional?.status === 'DRAFT') {
            const kasbonOperasionalUpdate =
              await tx.kasbonOperasional.updateMany({
                where: {
                  id_kasbon_operasional:
                    kasbonOperasional.id_kasbon_operasional,
                  status: 'DRAFT',
                },
                data: { status: 'BATAL' },
              });

            if (kasbonOperasionalUpdate.count !== 1) {
              throw new BadRequestException(
                'Status Kasbon Operasional berubah. Muat ulang data dan coba lagi.',
              );
            }
          }

          // 9. Ubah Plan menjadi BATAL paling akhir
          return tx.rencanaKanvas.update({
            where: { id_rencana: id },
            data: { status: PLAN_STATUS.BATAL },
          });
        }

        throw new BadRequestException(
          'Transisi status Plan ini belum diizinkan',
        );
      });
    }
  }
}
