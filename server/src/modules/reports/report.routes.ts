import { UserRole } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import {
  authenticate,
  authorizeRoles,
} from "../../middleware/auth.middleware";
import { validateRequest } from "../../middleware/validate-request.middleware";
import { ApiError } from "../../utils/api-error";
import {
  createReportSchema,
  reportIdParamsSchema,
  reportListQuerySchema,
} from "./report.types";
import { ReportService } from "./report.service";

export const reportRouter = Router();
const reportService = new ReportService();

reportRouter.use(
  authenticate,
  authorizeRoles(UserRole.ADMIN, UserRole.ANALYST, UserRole.VIEWER),
);

reportRouter.get(
  "/",
  validateRequest({ query: reportListQuerySchema }),
  async (req, res) => {
    if (!req.user) {
      throw new ApiError(401, "Authentication required");
    }
    const query = res.locals.validated.query as z.infer<
      typeof reportListQuerySchema
    >;
    const data = await reportService.listForUser(
      req.user.id,
      query.page,
      query.pageSize,
    );
    res.status(200).json({
      success: true,
      message: "Reports retrieved",
      data,
    });
  },
);

reportRouter.post(
  "/",
  authorizeRoles(UserRole.ADMIN, UserRole.ANALYST),
  validateRequest({ body: createReportSchema }),
  async (req, res) => {
    if (!req.user) {
      throw new ApiError(401, "Authentication required");
    }
    const input = res.locals.validated.body as z.infer<
      typeof createReportSchema
    >;
    const report = await reportService.create(req.user.id, input);
    res.status(201).json({
      success: true,
      message: "Transaction report generated",
      data: { report },
    });
  },
);

reportRouter.get(
  "/:reportId/export.csv",
  validateRequest({ params: reportIdParamsSchema }),
  async (req, res) => {
    if (!req.user) {
      throw new ApiError(401, "Authentication required");
    }
    const { reportId } = res.locals.validated.params as z.infer<
      typeof reportIdParamsSchema
    >;
    const csv = await reportService.exportCsv(reportId, req.user.id);
    res
      .status(200)
      .type("text/csv")
      .set("Content-Disposition", `attachment; filename="${csv.filename}"`)
      .send(csv.content);
  },
);

reportRouter.get(
  "/:reportId",
  validateRequest({ params: reportIdParamsSchema }),
  async (req, res) => {
    if (!req.user) {
      throw new ApiError(401, "Authentication required");
    }
    const { reportId } = res.locals.validated.params as z.infer<
      typeof reportIdParamsSchema
    >;
    const report = await reportService.getForUser(reportId, req.user.id);
    res.status(200).json({
      success: true,
      message: "Report retrieved",
      data: { report },
    });
  },
);
