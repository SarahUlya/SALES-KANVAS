
import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class MutasiBatchService {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.mutasiBatch.findMany({
      orderBy: { id_mutasi: 'desc' },
      include: {
        produk: true,
        gudang: true,
        batch: true,
      },
    });
  }

  async findOne(id: number) {
    const data = await this.prisma.mutasiBatch.findUnique({
      where: { id_mutasi: id },
      include: {
        produk: true,
        gudang: true,
        batch: true,
      },
    });

    if (!data) {
      throw new NotFoundException('Mutasi Batch tidak ditemukan');
    }

    return data;
  }
}
