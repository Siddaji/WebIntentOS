import cors from "cors";
import express from "express";
import { env } from "./config/env";
import { errorMiddleware } from "./middleware/error.middleware";
import { notFoundMiddleware } from "./middleware/not-found.middleware";
import { apiRouter } from "./routes";

const app = express();

const allowedClientOrigins = new Set([env.CLIENT_ORIGIN]);
const configuredClientOrigin = new URL(env.CLIENT_ORIGIN);
if (
  env.NODE_ENV !== "production" &&
  ["localhost", "127.0.0.1"].includes(configuredClientOrigin.hostname)
) {
  configuredClientOrigin.hostname =
    configuredClientOrigin.hostname === "localhost" ? "127.0.0.1" : "localhost";
  allowedClientOrigins.add(configuredClientOrigin.origin);
}

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedClientOrigins.has(origin)) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
  }),
);
app.use(express.json({ limit: "64kb" }));
app.use("/api/v1", apiRouter);
app.use(notFoundMiddleware);
app.use(errorMiddleware);

export default app;
