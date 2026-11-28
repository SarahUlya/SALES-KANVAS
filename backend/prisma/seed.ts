
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import * as bcrypt from "bcrypt";
import * as pg from "pg";

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
});

const prisma = new PrismaClient({
  adapter: new PrismaPg(pool),
});

const permissionNames = [
  "plan:read",
  "plan:write",
  "plan:approve",
  "plan:cancel",
  "produk:read",
  "produk:write",
  "settlement-produk:read",
  "settlement-produk:write",
  "vehicle:read",
  "vehicle:write",
  "produk-harga:read",
  "produk-harga:write",
  "tipe-harga:read",
  "tipe-harga:write",
  "outlet:read",
  "outlet:write",
  "market-area:read",
  "market-area:write",
  "gudang:read",
  "gudang:write",
  "employee:read",
  "employee:write",
  "kasbon-produk:read",
  "kasbon-produk:write",
  "kasbon-produk:approve",
  "kasbon-produk:onloading",
  "kasbon-operasional:read",
  "kasbon-operasional:write",
  "kasbon:read",
  "kasbon:write",
  "kasbon:terpadu:create",
  "role:manage",
  "produk-in:read",
  "produk-in:write",
  "produk-out:read",
  "produk-out:write",
  "produk-out:cancel",
  "batch-produk:read",
  "batch-produk:write",
  "stok-sales:read",
  "mutasi-batch:read",
  "mutasi-batch:write",
  "invoice:read",
  "invoice:write",
  "retur:read",
  "retur:write",
  "kartu-piutang:read",
  "kartu-piutang:write",
  "pembayaran-invoice:read",
  "pembayaran-invoice:write",
  "kasbon-material-type:write",
  "report:read",
];

const rolePermissions: Record<string, string[]> = {
  "Super Admin": permissionNames,

  Admin: [
    "plan:read",
    "plan:write",
    "produk:read",
    "produk:write",
    "employee:read",
    "employee:write",
    "gudang:read",
    "gudang:write",
    "market-area:read",
    "market-area:write",
    "outlet:read",
    "outlet:write",
    "produk-harga:read",
    "produk-harga:write",
    "tipe-harga:read",
    "tipe-harga:write",
    "vehicle:read",
    "vehicle:write",
  ],

  Sales: [
    "plan:read",
    "plan:write",
    "produk:read",
    "market-area:read",
    "outlet:read",
    "produk-harga:read",
    "tipe-harga:read",
    "vehicle:read",
    "kasbon-produk:write",
    "kasbon-produk:read",
    "stok-sales:read",
  ],

  Supervisor: [
    "produk:read",
    "employee:read",
    "gudang:read",
    "market-area:read",
    "outlet:read",
    "plan:read",
    "produk-harga:read",
    "tipe-harga:read",
    "vehicle:read",
    "kasbon-produk:approve",
    "kasbon-produk:write",
    "kasbon-produk:read",
    "plan:write",
    "retur:write",
    "plan:approve",
    "plan:cancel",
    "kasbon-operasional:read",
    "kasbon:terpadu:create",
    "report:read",
  ],

  "Admin Gudang Barang Jadi/Distribusi": [
    "kasbon-produk:read",
    "kasbon-produk:onloading",
    "gudang:read",
    "gudang:write",
    "produk-out:read",
    "produk-out:write",
    "produk-out:cancel",
    "produk-in:read",
    "produk-in:write",
    "batch-produk:read",
    "batch-produk:write",
    "stok-sales:read",
    "mutasi-batch:read",
    "kasbon-produk:write",
  ],

  "Admin Gudang Retur": [
    "retur:read",
    "retur:write",
  ],

  "Keuangan/Kasir": [
    "kasbon-operasional:read",
    "kasbon-operasional:write",
  ],
};

async function main() {
  if (!process.env.SUPER_ADMIN_PASSWORD) {
    throw new Error("SUPER_ADMIN_PASSWORD harus diisi di file .env");
  }

  await prisma.$transaction(async (tx) => {
    const permissions = new Map<string, number>();

    for (const name of permissionNames) {
      const permission = await tx.permission.upsert({
        where: { name },
        update: {},
        create: { name },
      });

      permissions.set(name, permission.id);
    }

    const superAdmin = await tx.role.upsert({
      where: { name: "Super Admin" },
      update: {},
      create: { name: "Super Admin" },
    });

    const admin = await tx.role.upsert({
      where: { name: "Admin" },
      update: {},
      create: { name: "Admin" },
    });

    const sales = await tx.role.upsert({
      where: { name: "Sales" },
      update: {},
      create: { name: "Sales" },
    });

    const oldSupervisor = await tx.role.findUnique({
      where: { name: "supervisor" },
      include: { users: true },
    });

    const duplicateSupervisor = await tx.role.findUnique({
      where: { name: "Supervisor" },
      include: { users: true },
    });

    let supervisorId: number;

    if (oldSupervisor && duplicateSupervisor && oldSupervisor.id !== duplicateSupervisor.id) {
      if (duplicateSupervisor.users.length > 0) {
        throw new Error(
          "Supervisor duplikat memiliki pengguna. Penggabungan dibatalkan.",
        );
      }

      await tx.user.updateMany({
        where: { role_id: oldSupervisor.id },
        data: { role: "Supervisor" },
      });

      await tx.permissionRole.deleteMany({
        where: { role_id: duplicateSupervisor.id },
      });

      await tx.role.delete({
        where: { id: duplicateSupervisor.id },
      });

      const renamed = await tx.role.update({
        where: { id: oldSupervisor.id },
        data: { name: "Supervisor" },
      });

      supervisorId = renamed.id;
    } else if (oldSupervisor) {
      const renamed = await tx.role.update({
        where: { id: oldSupervisor.id },
        data: { name: "Supervisor" },
      });

      await tx.user.updateMany({
        where: { role_id: renamed.id },
        data: { role: "Supervisor" },
      });

      supervisorId = renamed.id;
    } else {
      const role = await tx.role.upsert({
        where: { name: "Supervisor" },
        update: {},
        create: { name: "Supervisor" },
      });

      supervisorId = role.id;
    }

    const oldGudang = await tx.role.findUnique({
      where: { name: "Gudang" },
    });

    const gudangName = "Admin Gudang Barang Jadi/Distribusi";

    const existingGudangName = await tx.role.findUnique({
      where: { name: gudangName },
    });

    if (oldGudang && existingGudangName && oldGudang.id !== existingGudangName.id) {
      throw new Error(
        "Role Gudang lama dan role tujuan sama-sama ada. Perlu pemeriksaan manual.",
      );
    }

    const gudang = oldGudang
      ? await tx.role.update({
        where: { id: oldGudang.id },
        data: { name: gudangName },
      })
      : await tx.role.upsert({
        where: { name: gudangName },
        update: {},
        create: { name: gudangName },
      });

    await tx.user.updateMany({
      where: { role_id: gudang.id },
      data: { role: gudangName },
    });

    const oldKasir = await tx.role.findUnique({
      where: { name: "kasir" },
      include: { users: true },
    });

    const existingKeuangan = await tx.role.findUnique({
      where: { name: "Keuangan" },
      include: { users: true },
    });

    const keuanganName = "Keuangan/Kasir";

    const existingCombined = await tx.role.findUnique({
      where: { name: keuanganName },
    });

    if (oldKasir && existingKeuangan && existingKeuangan.users.length > 0) {
      throw new Error(
        "Role Keuangan memiliki akun. Penggabungan dengan Kasir dibatalkan.",
      );
    }

    if (oldKasir && existingCombined && oldKasir.id !== existingCombined.id) {
      throw new Error(
        "Role Keuangan/Kasir sudah ada dengan ID berbeda. Perlu pemeriksaan manual.",
      );
    }

    let keuanganId: number;

    if (oldKasir) {
      if (existingKeuangan) {
        await tx.permissionRole.deleteMany({
          where: { role_id: existingKeuangan.id },
        });

        await tx.role.delete({
          where: { id: existingKeuangan.id },
        });
      }

      const renamed = await tx.role.update({
        where: { id: oldKasir.id },
        data: { name: keuanganName },
      });

      await tx.user.updateMany({
        where: { role_id: renamed.id },
        data: { role: keuanganName },
      });

      keuanganId = renamed.id;
    } else {
      const role = await tx.role.upsert({
        where: { name: keuanganName },
        update: {},
        create: { name: keuanganName },
      });

      keuanganId = role.id;
    }

    const gudangRetur = await tx.role.upsert({
      where: { name: "Admin Gudang Retur" },
      update: {},
      create: { name: "Admin Gudang Retur" },
    });

    const roleIds: Record<string, number> = {
      "Super Admin": superAdmin.id,
      Admin: admin.id,
      Sales: sales.id,
      Supervisor: supervisorId,
      "Admin Gudang Barang Jadi/Distribusi": gudang.id,
      "Admin Gudang Retur": gudangRetur.id,
      "Keuangan/Kasir": keuanganId,
    };

    for (const [roleName, allowedPermissions] of Object.entries(rolePermissions)) {
      const roleId = roleIds[roleName];

      if (!roleId) {
        throw new Error(`Role tidak ditemukan: ${roleName}`);
      }

      const permissionIds = allowedPermissions.map((name) => {
        const id = permissions.get(name);

        if (!id) {
          throw new Error(`Permission tidak ditemukan: ${name}`);
        }

        return id;
      });

      await tx.permissionRole.deleteMany({
        where: { role_id: roleId },
      });

      if (permissionIds.length > 0) {
        await tx.permissionRole.createMany({
          data: permissionIds.map((permission_id) => ({
            role_id: roleId,
            permission_id,
          })),
          skipDuplicates: true,
        });
      }
    }

    const users = [
      {
        username: process.env.SUPER_ADMIN_USERNAME ?? "superadmin",
        password: process.env.SUPER_ADMIN_PASSWORD,
        roleName: "Super Admin",
        roleId: superAdmin.id,
      },
      {
        username: process.env.SEED_USERNAME ?? "sales",
        password: process.env.SEED_PASSWORD ?? "password",
        roleName: "Sales",
        roleId: sales.id,
      },
      {
        username: process.env.ADMIN_USERNAME ?? "admin",
        password: process.env.ADMIN_PASSWORD ?? "admin123",
        roleName: "Admin",
        roleId: admin.id,
      },
    ];

    for (const item of users) {
      const existingUser = await tx.user.findUnique({
        where: { username: item.username },
      });

      if (existingUser) {
        console.log(`Skipped existing user: ${existingUser.username}`);
        continue;
      }

      if (!item.password) {
        throw new Error(`Password seed tidak tersedia untuk ${item.username}`);
      }

      const hashedPassword = await bcrypt.hash(item.password, 10);

      await tx.user.create({
        data: {
          username: item.username,
          password: hashedPassword,
          role: item.roleName,
          role_id: item.roleId,
        },
      });

      console.log(`Created user: ${item.username} (${item.roleName})`);
    }
  });

  console.log("Role and permission seeding completed.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });