
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateVisitDto } from './dto/create-visit.dto';
import { UpdateStatusVisitDto, VISIT_STATUS } from './dto/update-visit.dto';
import { FindAllVisitDto } from './dto/find-all-visit.dto';

@Injectable()
export class VisitService {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    dto: CreateVisitDto,
    userId: number,
    ip: string,
    idempotencyKey?: string,
  ) {
    // Jika request dengan key yang sama pernah diproses,
    // kembalikan data yang sudah ada.
    if (idempotencyKey) {
      const existing = await this.prisma.salesKanvasVisit.findUnique({
        where: { idempotency_key: idempotencyKey },
        include: {
          outlet: {
            include: { wilayahKanvas: true },
          },
        },
      });

      if (existing) return existing;
    }

    try {
      return await this.prisma.salesKanvasVisit.create({
        data: {
          id_outlet: dto.id_outlet,
          tanggal: new Date(dto.tanggal),
          catatan: dto.catatan,
          status: VISIT_STATUS.DIRENCANAKAN,
          idempotency_key: idempotencyKey,
          id_user: userId,
          ip,
        },
        include: {
          outlet: {
            include: { wilayahKanvas: true },
          },
        },
      });
    } catch (error) {
      // Menangani dua request bersamaan dengan key yang sama.
      if (
        idempotencyKey &&
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const existing = await this.prisma.salesKanvasVisit.findUnique({
          where: { idempotency_key: idempotencyKey },
          include: {
            outlet: {
              include: { wilayahKanvas: true },
            },
          },
        });

        if (existing) return existing;
      }

      throw error;
    }
  }

  async findAll(query: FindAllVisitDto) {
    const { page, limit, search } = query;

    const where: Prisma.SalesKanvasVisitWhereInput = {
      ...(search && {
        outlet: {
          nama_outlet: {
            contains: search,
            mode: 'insensitive',
          },
        },
      }),
    };

    const [items, total] = await Promise.all([
      this.prisma.salesKanvasVisit.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        include: {
          outlet: {
            include: { wilayahKanvas: true },
          },
        },
        orderBy: {
          id_visit: 'desc',
        },
      }),
      this.prisma.salesKanvasVisit.count({ where }),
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

  async findOne(id: number) {
    const visit = await this.prisma.salesKanvasVisit.findUnique({
      where: { id_visit: id },
      include: {
        outlet: {
          include: { wilayahKanvas: true },
        },
      },
    });

    if (!visit) {
      throw new NotFoundException('Visit not found');
    }

    return visit;
  }

  async updateStatus(id: number, dto: UpdateStatusVisitDto) {
    const visit = await this.prisma.salesKanvasVisit.findUnique({
      where: { id_visit: id },
    });

    if (!visit) {
      throw new NotFoundException('Visit not found');
    }

    // Retry dengan status yang sama tidak mengubah data lagi.
    if (visit.status === dto.status) {
      return this.findOne(id);
    }

    // Visit yang sudah dibatalkan tidak boleh diubah lagi.
    if (visit.status === VISIT_STATUS.BATAL) {
      throw new BadRequestException(
        'Cancelled visit status cannot be changed',
      );
    }

    return this.prisma.salesKanvasVisit.update({
      where: { id_visit: id },
      data: {
        status: dto.status,
      },
      include: {
        outlet: {
          include: { wilayahKanvas: true },
        },
      },
    });
  }
}
