
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreatePlanDto,
  FindAllPlanDto,
  PLAN_STATUS,
  UpdatePlanDto,
  UpdateStatusPlanDto,
} from './plan.dto';
import { AuthenticatedUser } from 'src/common/interfaces/authenticated-user.interface';

@Injectable()
export class PlanService {
  constructor(private readonly prisma: PrismaService) { }

  create(dto: CreatePlanDto, _userId: number, _ip: string) {
    return this.prisma.$transaction(async (tx) => {
      const { detailRencana = [], ...data } = dto;

      const plan = await tx.rencanaKanvas.create({
        data: {
          id_karyawan: data.id_karyawan,
          id_kendaraan: data.id_kendaraan,
          id_wilayah: data.id_wilayah,
          tanggal: new Date(data.tanggal),
          status: PLAN_STATUS.DRAFT,
          detailRencana: {
            create: detailRencana.map((detail) => ({
              id_outlet: detail.id_outlet,
              urutan: detail.urutan,
            })),
          },
        },
        include: {
          karyawan: true,
          kendaraan: true,
          wilayahKanvas: true,
          detailRencana: { include: { outlet: true } },
        },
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
              karyawan: {
                nama: { contains: search, mode: 'insensitive' as const },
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
        include: {
          karyawan: true,
          kendaraan: true,
          wilayahKanvas: true,
          detailRencana: { include: { outlet: true } },
        },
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
      include: {
        karyawan: true,
        kendaraan: true,
        wilayahKanvas: true,
        detailRencana: { include: { outlet: true } },
      },
    });
  }

  revise(_id: number, _dto: UpdatePlanDto, _userId: number, _ip: string) {
    throw new BadRequestException('Plan tidak dapat direvisi');
  }




  async updateStatus(
    id: number,
    dto: UpdateStatusPlanDto,
    user: AuthenticatedUser,
    _ip: string,
  ) {
    if (dto.status === PLAN_STATUS.BATAL) {
      const roleName = user.role?.name.trim().toLowerCase();
      if (
        roleName !== 'supervisor' ||
        !user.permissions.includes('plan:cancel')
      ) {
        throw new ForbiddenException(
          'Hanya Supervisor dengan permission plan:cancel yang dapat membatalkan Plan',
        );
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const plan = await tx.rencanaKanvas.findUniqueOrThrow({
        where: { id_rencana: id },
      });

      const nextStatus = dto.status;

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

        const isSupervisor =
          user.role?.name.toLowerCase() === 'supervisor';
        const canApprove = user.permissions.includes('plan:approve');

        if (!isSupervisor || !canApprove) {
          throw new BadRequestException(
            'Hanya Supervisor dengan permission plan:approve yang dapat menyetujui Plan',
          );
        }

        // Approval hanya mengubah status Plan.
        // Kasbon dibuat terpisah melalui Kasbon Terpadu.
        return tx.rencanaKanvas.update({
          where: { id_rencana: id },
          data: { status: PLAN_STATUS.DISETUJUI },
        });
      }

      // PEMBATALAN PLAN
      if (nextStatus === PLAN_STATUS.BATAL) {
        if (
          plan.status !== PLAN_STATUS.DRAFT &&
          plan.status !== PLAN_STATUS.DISETUJUI
        ) {
          throw new BadRequestException(
            'Status Plan ini tidak dapat dibatalkan',
          );
        }

        // Periksa Kasbon Produk yang terhubung.
        const kasbonProduk = await tx.kasbonProduk.findUnique({
          where: { id_rencana: id },
          select: {
            id_kasbon_produk: true,
            status: true,
          },
        });

        // Periksa Kasbon Operasional yang terhubung.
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
