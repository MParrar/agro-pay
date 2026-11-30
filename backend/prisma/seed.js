import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/lib/password.js';

const prisma = new PrismaClient();

const DEFAULT_GARDEN = 'La dehesa';

async function main() {
  const garden = await prisma.garden.upsert({
    where: { name: DEFAULT_GARDEN },
    update: {},
    create: { name: DEFAULT_GARDEN },
  });
  console.log(`Seeded garden: ${garden.name} (id ${garden.id})`);

  // First admin from env; an existing user keeps its current password and role
  const { ADMIN_USERNAME, ADMIN_PASSWORD } = process.env;
  if (ADMIN_USERNAME && ADMIN_PASSWORD) {
    const admin = await prisma.user.upsert({
      where: { username: ADMIN_USERNAME },
      update: {},
      create: { username: ADMIN_USERNAME, passwordHash: await hashPassword(ADMIN_PASSWORD), role: 'ADMIN' },
    });
    console.log(`Seeded admin: ${admin.username} (id ${admin.id})`);
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
