import "dotenv/config";
import { UserRole } from "@prisma/client";
import bcrypt from "bcrypt";
import { z } from "zod";
import prisma from "../lib/prisma";

const BCRYPT_ROUNDS = 12;
const MIN_PASSWORD_CHARACTERS = 16;
const MAX_BCRYPT_BYTES = 72;

type UserCredential = {
  role: UserRole;
  email: string;
  password: string;
  emailVariable: string;
  passwordVariable: string;
};

class ProvisioningInputError extends Error {}

const emailSchema = z.string().trim().email().max(254);

function requiredEnvironmentValue(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new ProvisioningInputError(`${name} is required.`);
  }
  return value;
}

function validatePassword(password: string, variableName: string): void {
  const characterClasses = [
    /[a-z]/.test(password),
    /[A-Z]/.test(password),
    /[0-9]/.test(password),
    /[^a-zA-Z0-9]/u.test(password),
  ];

  if (
    [...password].length < MIN_PASSWORD_CHARACTERS ||
    Buffer.byteLength(password, "utf8") > MAX_BCRYPT_BYTES ||
    characterClasses.filter(Boolean).length < 3
  ) {
    throw new ProvisioningInputError(
      `${variableName} must be at least ${MIN_PASSWORD_CHARACTERS} characters, no more than ${MAX_BCRYPT_BYTES} UTF-8 bytes, and use at least three character classes (lowercase, uppercase, number, symbol).`,
    );
  }
}

function readCredentials(): UserCredential[] {
  if (process.env.NODE_ENV !== "production") {
    throw new ProvisioningInputError(
      "This command can run only when NODE_ENV=production.",
    );
  }

  const definitions = [
    {
      role: UserRole.ADMIN,
      emailVariable: "PROVISION_ADMIN_EMAIL",
      passwordVariable: "PROVISION_ADMIN_PASSWORD",
    },
    {
      role: UserRole.ANALYST,
      emailVariable: "PROVISION_ANALYST_EMAIL",
      passwordVariable: "PROVISION_ANALYST_PASSWORD",
    },
    {
      role: UserRole.VIEWER,
      emailVariable: "PROVISION_VIEWER_EMAIL",
      passwordVariable: "PROVISION_VIEWER_PASSWORD",
    },
  ] as const;

  const credentials = definitions.map((definition) => {
    const rawEmail = requiredEnvironmentValue(definition.emailVariable);
    const email = emailSchema.safeParse(rawEmail);
    if (!email.success) {
      throw new ProvisioningInputError(
        `${definition.emailVariable} must be a valid email address.`,
      );
    }

    const password = requiredEnvironmentValue(definition.passwordVariable);
    validatePassword(password, definition.passwordVariable);

    return {
      role: definition.role,
      email: email.data.toLowerCase(),
      password,
      emailVariable: definition.emailVariable,
      passwordVariable: definition.passwordVariable,
    };
  });

  if (new Set(credentials.map(({ email }) => email)).size !== credentials.length) {
    throw new ProvisioningInputError(
      "Each role must use a distinct existing account email.",
    );
  }

  if (
    new Set(credentials.map(({ password }) => password)).size !==
    credentials.length
  ) {
    throw new ProvisioningInputError(
      "Each role must use a distinct password.",
    );
  }

  return credentials;
}

async function provisionCredentials(): Promise<void> {
  const credentials = readCredentials();
  const passwordHashes = await Promise.all(
    credentials.map(({ password }) => bcrypt.hash(password, BCRYPT_ROUNDS)),
  );

  await prisma.$transaction(async (transaction) => {
    const existingUsers = [];

    for (const credential of credentials) {
      const user = await transaction.user.findUnique({
        where: { email: credential.email },
        select: { id: true, role: true },
      });

      if (!user) {
        throw new ProvisioningInputError(
          `No existing account matches ${credential.emailVariable}.`,
        );
      }

      if (user.role !== credential.role) {
        throw new ProvisioningInputError(
          `${credential.emailVariable} does not identify an existing ${credential.role} account.`,
        );
      }

      existingUsers.push({ id: user.id, role: user.role });
    }

    for (const [index, user] of existingUsers.entries()) {
      const result = await transaction.user.updateMany({
        where: { id: user.id, role: user.role },
        data: { passwordHash: passwordHashes[index] },
      });

      if (result.count !== 1) {
        throw new ProvisioningInputError(
          "An account changed during provisioning; the transaction was rolled back.",
        );
      }
    }
  });
}

async function main(): Promise<void> {
  try {
    await provisionCredentials();
    console.info(
      "Production credentials updated for the existing ADMIN, ANALYST, and VIEWER accounts. Roles, transactions, and workflows were not changed.",
    );
  } catch (error) {
    process.exitCode = 1;
    if (error instanceof ProvisioningInputError) {
      console.error(`Credential provisioning failed: ${error.message}`);
    } else {
      const errorName = error instanceof Error ? error.name : "UnknownError";
      console.error(
        `Credential provisioning failed (${errorName}); any active database transaction was rolled back.`,
      );
    }
  } finally {
    try {
      await prisma.$disconnect();
    } catch {
      process.exitCode = 1;
      console.error("Credential provisioning could not close its database connection.");
    }
  }
}

void main();
