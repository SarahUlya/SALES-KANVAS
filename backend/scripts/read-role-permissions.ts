import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import * as pg from "pg";

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
});

const prisma = new PrismaClient({
  adapter: new PrismaPg(pool),
});

async function main() {
  const roles = await prisma.role.findMany({
    orderBy: { id: "asc" },
    include: {
      users: { select: { username: true } },
      permissionRoles: {
        include: {
          permission: { select: { name: true } },
        },
      },
    },
  });

  for (const role of roles) {
    console.log("\n================================");
    console.log(`ROLE: ${role.name} (ID: ${role.id})`);
    console.log(
      `USERS: ${role.users.map((user) => user.username).join(", ") || "-"}`,
    );
    console.log("PERMISSIONS:");
    for (const item of role.permissionRoles) {
      console.log(`- ${item.permission.name}`);
    }
  }
}

main()
  .catch(console.error)
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
