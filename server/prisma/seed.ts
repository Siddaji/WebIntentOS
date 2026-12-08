import "dotenv/config";
import { UserRole } from "@prisma/client";
import bcrypt from "bcrypt";
import prisma from "../src/lib/prisma";

const BCRYPT_ROUNDS = 12;
const demoPassword = process.env.DEMO_USER_PASSWORD;

if (!demoPassword || Buffer.byteLength(demoPassword, "utf8") > 72) {
  throw new Error(
    "Set DEMO_USER_PASSWORD locally to a non-empty password of at most 72 UTF-8 bytes before seeding.",
  );
}

const demoUsers = [
  { name: "Admin User", email: "admin@webintentos.dev", role: UserRole.ADMIN },
  {
    name: "Analyst User",
    email: "analyst@webintentos.dev",
    role: UserRole.ANALYST,
  },
  {
    name: "Viewer User",
    email: "viewer@webintentos.dev",
    role: UserRole.VIEWER,
  },
];

async function seedDemoUsers() {
  const passwordHash = await bcrypt.hash(demoPassword, BCRYPT_ROUNDS);

  for (const user of demoUsers) {
    await prisma.user.upsert({
      where: { email: user.email },
      create: { ...user, passwordHash },
      update: {},
    });
  }

  console.log(`Ensured ${demoUsers.length} demo users exist`);
}

seedDemoUsers()
  .catch((error: unknown) => {
    console.error(
      "Demo user seeding failed:",
      error instanceof Error ? error.name : "UnknownError",
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
