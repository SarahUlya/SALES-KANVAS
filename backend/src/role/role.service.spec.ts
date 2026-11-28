
import { ConflictException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RoleService } from './role.service';

describe('RoleService', () => {
  it('updates the stored role name for users assigned to a renamed role', async () => {
    const roleUpdate = jest.fn().mockResolvedValue({
      id: 7,
      name: 'Kasir',
      permissionRoles: [],
    });
    const userUpdateMany = jest.fn().mockResolvedValue({ count: 2 });
    const transaction = {
      role: { update: roleUpdate },
      user: { updateMany: userUpdateMany },
    };
    const prisma = {
      role: {
        findUnique: jest
          .fn()
          .mockResolvedValueOnce({ id: 7, name: 'Kasir Lama' })
          .mockResolvedValueOnce({ id: 7 }),
      },
      $transaction: jest.fn((callback) => callback(transaction)),
    } as unknown as PrismaService;
    const service = new RoleService(prisma);

    await service.update(7, { name: 'Kasir' });

    expect(roleUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 7 },
        data: { name: 'Kasir' },
      }),
    );
    expect(userUpdateMany).toHaveBeenCalledWith({
      where: { role_id: 7 },
      data: { role: 'Kasir' },
    });
  });

  it('rejects permission updates for Super Admin', async () => {
    const permissionRoleDeleteMany = jest.fn();
    const transaction = {
      role: {
        findUnique: jest.fn().mockResolvedValue({
          id: 1,
          name: 'Super Admin',
        }),
      },
      permission: {
        findMany: jest.fn(),
      },
      permissionRole: {
        deleteMany: permissionRoleDeleteMany,
      },
    };
    const prisma = {
      $transaction: jest.fn((callback) => callback(transaction)),
    } as unknown as PrismaService;
    const service = new RoleService(prisma);

    await expect(
      service.updatePermissions(1, { permission_ids: [] }),
    ).rejects.toThrow(ConflictException);

    expect(permissionRoleDeleteMany).not.toHaveBeenCalled();
  });

  it('allows permission updates for regular roles', async () => {
    const permissionRoleDeleteMany = jest.fn().mockResolvedValue({ count: 0 });
    const permissionRoleCreateMany = jest.fn().mockResolvedValue({ count: 1 });
    const roleFindUniqueOrThrow = jest.fn().mockResolvedValue({
      id: 2,
      name: 'Sales',
      permissionRoles: [
        {
          permission: { id: 1, name: 'plan:read' },
        },
      ],
    });

    const transaction = {
      role: {
        findUnique: jest.fn().mockResolvedValue({
          id: 2,
          name: 'Sales',
        }),
        findUniqueOrThrow: roleFindUniqueOrThrow,
      },
      permission: {
        findMany: jest.fn().mockResolvedValue([{ id: 1 }]),
      },
      permissionRole: {
        deleteMany: permissionRoleDeleteMany,
        createMany: permissionRoleCreateMany,
      },
    };

    const prisma = {
      $transaction: jest.fn((callback) => callback(transaction)),
    } as unknown as PrismaService;
    const service = new RoleService(prisma);

    const result = await service.updatePermissions(2, {
      permission_ids: [1],
    });

    expect(permissionRoleDeleteMany).toHaveBeenCalledWith({
      where: { role_id: 2 },
    });
    expect(permissionRoleCreateMany).toHaveBeenCalledWith({
      data: [{ role_id: 2, permission_id: 1 }],
    });
    expect(result.permissions).toEqual([
      { id: 1, name: 'plan:read' },
    ]);
  });
});
