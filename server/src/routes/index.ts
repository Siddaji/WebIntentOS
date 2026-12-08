import { Router } from "express";
import { authRouter } from "../modules/auth/auth.routes";
import { dashboardRouter } from "../modules/dashboard/dashboard.routes";
import { healthRouter } from "../modules/health/health.routes";
import { intentRouter } from "../modules/intent/intent.routes";
import { reportRouter } from "../modules/reports/report.routes";
import { transactionRouter } from "../modules/transactions/transaction.routes";
import { workflowRouter } from "../modules/workflows/workflow.routes";

export const apiRouter = Router();

apiRouter.use("/health", healthRouter);
apiRouter.use("/auth", authRouter);
apiRouter.use("/transactions", transactionRouter);
apiRouter.use("/reports", reportRouter);
apiRouter.use("/dashboard", dashboardRouter);
apiRouter.use("/intents", intentRouter);
apiRouter.use("/workflows", workflowRouter);
