import app from "./app";
import { env } from "./config/env";
import prisma from "./lib/prisma";

async function startServer() {
  await prisma.$connect();

  const server = app.listen(env.PORT, "0.0.0.0", () => {
    console.log(`WebIntentOS API listening on port ${env.PORT}`);
  });

  let isShuttingDown = false;
  const shutdown = (signal: NodeJS.Signals) => {
    if (isShuttingDown) {
      return;
    }
    isShuttingDown = true;
    console.log(`${signal} received; shutting down`);

    server.close((error) => {
      if (error) {
        console.error("HTTP server shutdown failed:", error.name);
        process.exitCode = 1;
      }

      void prisma
        .$disconnect()
        .then(() => console.log("Prisma disconnected"))
        .catch((disconnectError: unknown) => {
          console.error(
            "Prisma shutdown failed:",
            disconnectError instanceof Error
              ? disconnectError.name
              : "UnknownError",
          );
          process.exitCode = 1;
        });
    });
  };

  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}

void startServer().catch(async (error: unknown) => {
  console.error(
    "API server startup failed:",
    error instanceof Error ? error.name : "UnknownError",
  );
  process.exitCode = 1;
  await prisma.$disconnect();
});
