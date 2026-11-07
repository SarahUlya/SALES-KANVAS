import {
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PLAN_STATUS } from './plan.dto';
import { PlanService } from './plan.service';

describe('PlanService', () => {
  let service: PlanService;
  let tx: {
    rencanaKanvas: {
      create: jest.Mock;
      findUniqueOrThrow: jest.Mock;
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
  };
  let transaction: jest.Mock;

  beforeEach(() => {
    tx = {
      rencanaKanvas: {
        create: jest.fn().mockResolvedValue({ id_rencana: 1 }),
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
    };

    transaction = jest.fn(
      (callback: (client: typeof tx) => Promise<unknown>) =>
        callback(tx),
    );

    service = new PlanService({
      $transaction: transaction,
    } as unknown as PrismaService);
  });

  it('creates a plan with DRAFT status', async () => {
    await service.create(
      {
        id_karyawan: 1,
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
        data: expect.objectContaining({ status: PLAN_STATUS.DRAFT }),
      }),
    );
  });

  it('rejects plan revision without accessing Prisma', () => {
    expect(() =>
      service.revise(
        1,
        { detailRencana: [{ id_outlet: 5, urutan: 1 }] },
        1,
        '127.0.0.1',
      ),
    ).toThrow(BadRequestException);

    expect(transaction).not.toHaveBeenCalled();
  });

  it('allows cancelling a plan through the status transaction', async () => {
    await service.updateStatus(
      1,
      { status: PLAN_STATUS.BATAL },
      {
        id_user: 1,
        username: 'supervisor',
        role: { id: 1, name: 'Supervisor' },
        permissions: ['plan:cancel'],
      },
      '127.0.0.1',
    );

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(tx.rencanaKanvas.findUniqueOrThrow).toHaveBeenCalledWith({
      where: { id_rencana: 1 },
    });
    expect(tx.rencanaKanvas.update).toHaveBeenCalledWith({
      where: { id_rencana: 1 },
      data: { status: PLAN_STATUS.BATAL },
    });
    expect(tx.kasbonProduk.updateMany).not.toHaveBeenCalled();
    expect(tx.kasbonOperasional.updateMany).not.toHaveBeenCalled();
  });

  it('cancels both DRAFT Kasbons when cancelling an approved plan', async () => {
    tx.rencanaKanvas.findUniqueOrThrow.mockResolvedValue({
      id_rencana: 1,
      status: PLAN_STATUS.DISETUJUI,
    });
    tx.kasbonProduk.findUnique.mockResolvedValue({
      id_kasbon_produk: 10,
      status: 'DRAFT',
    });
    tx.kasbonOperasional.findUnique.mockResolvedValue({
      id_kasbon_operasional: 11,
      status: 'DRAFT',
    });

    await service.updateStatus(
      1,
      { status: PLAN_STATUS.BATAL },
      {
        id_user: 1,
        username: 'supervisor',
        role: { id: 1, name: 'Supervisor' },
        permissions: ['plan:cancel'],
      },
      '127.0.0.1',
    );

    expect(tx.kasbonProduk.updateMany).toHaveBeenCalledWith({
      where: { id_kasbon_produk: 10, status: 'DRAFT' },
      data: { status: 'BATAL' },
    });
    expect(tx.kasbonOperasional.updateMany).toHaveBeenCalledWith({
      where: { id_kasbon_operasional: 11, status: 'DRAFT' },
      data: { status: 'BATAL' },
    });
    expect(tx.rencanaKanvas.update).toHaveBeenCalledWith({
      where: { id_rencana: 1 },
      data: { status: PLAN_STATUS.BATAL },
    });
    expect(transaction).toHaveBeenCalledTimes(1);
  });

  it('does not update a Kasbon that is already BATAL', async () => {
    tx.kasbonProduk.findUnique.mockResolvedValue({
      id_kasbon_produk: 10,
      status: 'BATAL',
    });
    tx.kasbonOperasional.findUnique.mockResolvedValue({
      id_kasbon_operasional: 11,
      status: 'DRAFT',
    });

    await service.updateStatus(
      1,
      { status: PLAN_STATUS.BATAL },
      {
        id_user: 1,
        username: 'supervisor',
        role: { id: 1, name: 'Supervisor' },
        permissions: ['plan:cancel'],
      },
      '127.0.0.1',
    );

    expect(tx.kasbonProduk.updateMany).not.toHaveBeenCalled();
    expect(tx.kasbonOperasional.updateMany).toHaveBeenCalledWith({
      where: { id_kasbon_operasional: 11, status: 'DRAFT' },
      data: { status: 'BATAL' },
    });
    expect(tx.rencanaKanvas.update).toHaveBeenCalledWith({
      where: { id_rencana: 1 },
      data: { status: PLAN_STATUS.BATAL },
    });
  });

  it('rejects cancelling a plan when its Kasbon Produk is ONLOADING', async () => {
    tx.kasbonProduk.findUnique.mockResolvedValue({
      id_kasbon_produk: 10,
      status: 'ONLOADING',
    });
    tx.kasbonOperasional.findUnique.mockResolvedValue({
      id_kasbon_operasional: 11,
      status: 'DRAFT',
    });

    await expect(
      service.updateStatus(
        1,
        { status: PLAN_STATUS.BATAL },
        {
          id_user: 1,
          username: 'supervisor',
          role: { id: 1, name: 'Supervisor' },
          permissions: ['plan:cancel'],
        },
        '127.0.0.1',
      ),
    ).rejects.toThrow(BadRequestException);

    expect(tx.kasbonProduk.updateMany).not.toHaveBeenCalled();
    expect(tx.kasbonOperasional.updateMany).not.toHaveBeenCalled();
    expect(tx.rencanaKanvas.update).not.toHaveBeenCalled();
  });

  it('rolls back Kasbon updates if cancelling the second Kasbon fails', async () => {
    const state: {
      planStatus: string;
      kasbonProdukStatus: string;
      kasbonOperasionalStatus: string;
    } = {
      planStatus: PLAN_STATUS.DISETUJUI,
      kasbonProdukStatus: 'DRAFT',
      kasbonOperasionalStatus: 'DRAFT',
    };
    tx.rencanaKanvas.findUniqueOrThrow.mockResolvedValue({
      id_rencana: 1,
      status: PLAN_STATUS.DISETUJUI,
    });
    tx.rencanaKanvas.update.mockImplementation(async () => {
      state.planStatus = PLAN_STATUS.BATAL;
      return { id_rencana: 1, status: PLAN_STATUS.BATAL };
    });
    tx.kasbonProduk.findUnique.mockResolvedValue({
      id_kasbon_produk: 10,
      status: 'DRAFT',
    });
    tx.kasbonOperasional.findUnique.mockResolvedValue({
      id_kasbon_operasional: 11,
      status: 'DRAFT',
    });
    tx.kasbonProduk.updateMany.mockImplementation(async () => {
      state.kasbonProdukStatus = 'BATAL';
      return { count: 1 };
    });
    tx.kasbonOperasional.updateMany.mockRejectedValue(
      new Error('Kasbon Operasional update failed'),
    );

    transaction.mockImplementationOnce(async (callback) => {
      const initialState = { ...state };
      try {
        return await callback(tx);
      } catch (error) {
        Object.assign(state, initialState);
        throw error;
      }
    });

    await expect(
      service.updateStatus(
        1,
        { status: PLAN_STATUS.BATAL },
        {
          id_user: 1,
          username: 'supervisor',
          role: { id: 1, name: 'Supervisor' },
          permissions: ['plan:cancel'],
        },
        '127.0.0.1',
      ),
    ).rejects.toThrow('Kasbon Operasional update failed');

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(state).toEqual({
      planStatus: PLAN_STATUS.DISETUJUI,
      kasbonProdukStatus: 'DRAFT',
      kasbonOperasionalStatus: 'DRAFT',
    });
    expect(tx.rencanaKanvas.update).not.toHaveBeenCalled();
  });

  it('rejects Sales from cancelling a plan even with plan:write', async () => {
    await expect(
      service.updateStatus(
        1,
        { status: PLAN_STATUS.BATAL },
        {
          id_user: 1,
          username: 'sales',
          role: { id: 1, name: 'Sales' },
          permissions: ['plan:write', 'plan:cancel'],
        },
        '127.0.0.1',
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(tx.rencanaKanvas.findUniqueOrThrow).not.toHaveBeenCalled();
    expect(tx.rencanaKanvas.update).not.toHaveBeenCalled();
  });

  it('rejects Super Admin from cancelling a plan despite the guard bypass', async () => {
    await expect(
      service.updateStatus(
        1,
        { status: PLAN_STATUS.BATAL },
        {
          id_user: 1,
          username: 'admin',
          role: { id: 1, name: 'Super Admin' },
          permissions: ['plan:cancel'],
        },
        '127.0.0.1',
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(tx.rencanaKanvas.findUniqueOrThrow).not.toHaveBeenCalled();
    expect(tx.rencanaKanvas.update).not.toHaveBeenCalled();
  });

  it('rejects Supervisor without plan:cancel permission', async () => {
    await expect(
      service.updateStatus(
        1,
        { status: PLAN_STATUS.BATAL },
        {
          id_user: 1,
          username: 'supervisor',
          role: { id: 1, name: 'Supervisor' },
          permissions: ['plan:approve'],
        },
        '127.0.0.1',
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(tx.rencanaKanvas.findUniqueOrThrow).not.toHaveBeenCalled();
    expect(tx.rencanaKanvas.update).not.toHaveBeenCalled();
  });

  it('rejects Sales from approving a plan', async () => {
    await expect(
      service.updateStatus(
        1,
        { status: PLAN_STATUS.DISETUJUI },
        {
          id_user: 1,
          username: 'sales',
          role: { id: 2, name: 'sales' },
          permissions: ['plan:read', 'plan:write'],
        },
        '127.0.0.1',
      ),
    ).rejects.toThrow(
      'Hanya Supervisor dengan permission plan:approve yang dapat menyetujui Plan',
    );

    expect(tx.rencanaKanvas.update).not.toHaveBeenCalled();
  });

it('allows Supervisor with plan:approve to approve a plan', async () => {
  tx.rencanaKanvas.update = jest.fn().mockResolvedValue({
    id_rencana: 1,
    status: PLAN_STATUS.DISETUJUI,
  });

  await service.updateStatus(
    1,
    { status: PLAN_STATUS.DISETUJUI },
    {
      id_user: 2,
      username: 'supervisor',
      role: { id: 3, name: 'Supervisor' },
      permissions: ['plan:read', 'plan:approve'],
    },
    '127.0.0.1',
  );

  expect(tx.rencanaKanvas.update).toHaveBeenCalledWith({
    where: { id_rencana: 1 },
    data: { status: PLAN_STATUS.DISETUJUI },
  });

  expect(tx.kasbonProduk.findUnique).not.toHaveBeenCalled();
  expect(tx.kasbonOperasional.findUnique).not.toHaveBeenCalled();
});

  it('rejects status changes for a cancelled plan', async () => {
    tx.rencanaKanvas.findUniqueOrThrow = jest.fn().mockResolvedValue({
      id_rencana: 1,
      status: PLAN_STATUS.BATAL,
    });

    await expect(
      service.updateStatus(
        1,
        { status: PLAN_STATUS.DISETUJUI },
        {
          id_user: 2,
          username: 'supervisor',
          role: { id: 3, name: 'Supervisor' },
          permissions: ['plan:read', 'plan:write', 'plan:approve'],
        },
        '127.0.0.1',
      ),
    ).rejects.toThrow(
      'Plan yang sudah dibatalkan tidak dapat diubah',
    );

    expect(tx.rencanaKanvas.update).not.toHaveBeenCalled();
  });


});
