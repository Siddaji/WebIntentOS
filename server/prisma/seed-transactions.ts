import "dotenv/config";
import prisma from "../src/lib/prisma";

const gateways = ["Razorpay", "Stripe", "PayU", "Cashfree"] as const;
const currencies = ["INR", "USD", "EUR", "GBP"] as const;
const failureReasons = [
  "INSUFFICIENT_FUNDS",
  "BANK_DECLINED",
  "GATEWAY_TIMEOUT",
  "INVALID_CREDENTIALS",
  "NETWORK_ERROR",
  "LIMIT_EXCEEDED",
] as const;

function pseudoRandom(seed: number) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

async function seedTransactions() {
  const random = pseudoRandom(20261205);
  const anchor = new Date("2026-12-05T12:00:00.000Z");
  const records = [];

  for (let index = 0; index < 420; index += 1) {
    const statusRoll = random();
    const status =
      statusRoll < 0.68 ? "SUCCESS" : statusRoll < 0.88 ? "FAILED" : "PENDING";
    const gateway = gateways[Math.floor(random() * gateways.length)];
    const currency = currencies[Math.floor(random() * currencies.length)];
    const amount =
      status === "PENDING"
        ? 250 + Math.floor(random() * 15000)
        : 100 + Math.floor(random() * 85000);
    const ageHours = Math.floor(random() * 42 * 24);
    const ageMinutes = Math.floor(random() * 60);
    const createdAt = new Date(
      anchor.getTime() - (ageHours * 60 + ageMinutes) * 60 * 1000,
    );
    const transactionReference = `SYN-${String(index + 1).padStart(6, "0")}`;

    records.push({
      transactionReference,
      amount,
      currency,
      status,
      gateway,
      failureReason:
        status === "FAILED"
          ? failureReasons[Math.floor(random() * failureReasons.length)]
          : null,
      createdAt,
      updatedAt: createdAt,
    });
  }

  await prisma.transaction.createMany({
    data: records,
    skipDuplicates: true,
  });

  console.log("Ensured 420 synthetic transaction records exist");
}

seedTransactions()
  .catch((error: unknown) => {
    console.error(
      "Synthetic transaction seeding failed:",
      error instanceof Error ? error.name : "UnknownError",
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
