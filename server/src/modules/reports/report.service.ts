import { Prisma } from "@prisma/client";
import prisma from "../../lib/prisma";
import { ApiError } from "../../utils/api-error";
import { AuditService } from "../audit/audit.service";
import {
  reportSnapshotSchema,
  type CreateReportInput,
  type ReportFilters,
  type ReportSnapshot,
} from "./report.types";

const REPORT_TYPE = "TRANSACTION_INVESTIGATION";

type ReportRecord = {
  id: string;
  title: string;
  reportType: string;
  createdAt: Date;
  snapshot: Prisma.JsonValue | null;
};

function parseSnapshot(value: Prisma.JsonValue | null): ReportSnapshot | null {
  if (value === null) return null;
  const parsed = reportSnapshotSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

function buildWhere(filters: ReportFilters): Prisma.TransactionWhereInput {
  const createdAt: Prisma.DateTimeFilter = {};
  if (filters.from) {
    createdAt.gte = new Date(`${filters.from}T00:00:00.000Z`);
  }
  if (filters.to) {
    createdAt.lte = new Date(`${filters.to}T23:59:59.999Z`);
  }

  return {
    ...(Object.keys(createdAt).length > 0 ? { createdAt } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.gateway ? { gateway: filters.gateway } : {}),
  };
}

function getDefaultTitle(filters: ReportFilters): string {
  const period =
    filters.from && filters.to
      ? `${filters.from} to ${filters.to}`
      : filters.from
        ? `from ${filters.from}`
        : filters.to
          ? `through ${filters.to}`
          : "all dates";
  return `Transaction investigation - ${period}`;
}

function buildSnapshot(
  filters: ReportFilters,
  generatedAt: Date,
  groups: Array<{
    gateway: string;
    status: string;
    _count: { _all: number };
  }>,
): ReportSnapshot {
  const statusCounts = { SUCCESS: 0, FAILED: 0, PENDING: 0, OTHER: 0 };
  const gatewayCounts = new Map<string, typeof statusCounts>();

  for (const group of groups) {
    const count = group._count._all;
    const gatewayCount = gatewayCounts.get(group.gateway) ?? {
      SUCCESS: 0,
      FAILED: 0,
      PENDING: 0,
      OTHER: 0,
    };
    const status = group.status;
    const key =
      status === "SUCCESS" || status === "FAILED" || status === "PENDING"
        ? status
        : "OTHER";
    statusCounts[key] += count;
    gatewayCount[key] += count;
    gatewayCounts.set(group.gateway, gatewayCount);
  }

  const gatewayBreakdown = [...gatewayCounts.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([gateway, counts]) => ({
      gateway,
      totalTransactions:
        counts.SUCCESS + counts.FAILED + counts.PENDING + counts.OTHER,
      successfulTransactions: counts.SUCCESS,
      failedTransactions: counts.FAILED,
      pendingTransactions: counts.PENDING,
      otherTransactions: counts.OTHER,
    }));

  return {
    filters,
    generatedAt: generatedAt.toISOString(),
    transactionCount:
      statusCounts.SUCCESS +
      statusCounts.FAILED +
      statusCounts.PENDING +
      statusCounts.OTHER,
    statusCounts,
    gatewayBreakdown,
  };
}

function escapeCsvCell(value: string | number): string {
  const text = String(value);
  const safeText = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safeText.replaceAll('"', '""')}"`;
}

function buildCsv(title: string, snapshot: ReportSnapshot): string {
  const columns = [
    "Report",
    "Generated at",
    "Date from",
    "Date to",
    "Status filter",
    "Gateway filter",
    "Row type",
    "Gateway",
    "Transactions",
    "Successful",
    "Failed",
    "Pending",
    "Other",
  ];
  const rows: Array<Array<string | number>> = [
    [
      title,
      snapshot.generatedAt,
      snapshot.filters.from ?? "",
      snapshot.filters.to ?? "",
      snapshot.filters.status ?? "",
      snapshot.filters.gateway ?? "",
      "Total",
      "",
      snapshot.transactionCount,
      snapshot.statusCounts.SUCCESS,
      snapshot.statusCounts.FAILED,
      snapshot.statusCounts.PENDING,
      snapshot.statusCounts.OTHER,
    ],
    ...snapshot.gatewayBreakdown.map((gateway) => [
      title,
      snapshot.generatedAt,
      snapshot.filters.from ?? "",
      snapshot.filters.to ?? "",
      snapshot.filters.status ?? "",
      snapshot.filters.gateway ?? "",
      "Gateway",
      gateway.gateway,
      gateway.totalTransactions,
      gateway.successfulTransactions,
      gateway.failedTransactions,
      gateway.pendingTransactions,
      gateway.otherTransactions,
    ]),
  ];

  return [columns, ...rows]
    .map((row) => row.map(escapeCsvCell).join(","))
    .join("\r\n");
}

export class ReportService {
  private readonly auditService = new AuditService();

  async listForUser(userId: string, page: number, pageSize: number) {
    const where = { userId };
    const [reports, total] = await prisma.$transaction([
      prisma.report.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          title: true,
          reportType: true,
          createdAt: true,
          snapshot: true,
        },
      }),
      prisma.report.count({ where }),
    ]);

    return {
      reports: reports.map((report) => ({
        ...report,
        snapshot: parseSnapshot(report.snapshot),
      })),
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }

  async create(userId: string, input: CreateReportInput) {
    const filters = input.filters;
    const generatedAt = new Date();
    const title = input.title ?? getDefaultTitle(filters);

    return prisma.$transaction(
      async (transaction) => {
        const groups = await transaction.transaction.groupBy({
          by: ["gateway", "status"],
          where: buildWhere(filters),
          orderBy: [{ gateway: "asc" }, { status: "asc" }],
          _count: { _all: true },
        });
        const snapshot = buildSnapshot(filters, generatedAt, groups);
        const report = await transaction.report.create({
          data: {
            userId,
            title,
            reportType: REPORT_TYPE,
            createdAt: generatedAt,
            snapshot,
          },
          select: {
            id: true,
            title: true,
            reportType: true,
            createdAt: true,
            snapshot: true,
          },
        });

        await this.auditService.recordEvent(transaction, {
          userId,
          action: "REPORT_GENERATED",
          details: {
            reportId: report.id,
            reportType: REPORT_TYPE,
            transactionCount: snapshot.transactionCount,
          },
        });

        return {
          ...report,
          snapshot: parseSnapshot(report.snapshot),
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async getForUser(reportId: string, userId: string) {
    const report = await prisma.report.findFirst({
      where: { id: reportId, userId },
      select: {
        id: true,
        title: true,
        reportType: true,
        createdAt: true,
        snapshot: true,
      },
    });
    if (!report) {
      throw new ApiError(404, "Report not found");
    }
    return { ...report, snapshot: parseSnapshot(report.snapshot) };
  }

  async exportCsv(reportId: string, userId: string) {
    return prisma.$transaction(async (transaction) => {
      const report = await transaction.report.findFirst({
        where: { id: reportId, userId },
        select: { id: true, title: true, snapshot: true },
      });
      if (!report) {
        throw new ApiError(404, "Report not found");
      }

      const snapshot = parseSnapshot(report.snapshot);
      if (!snapshot) {
        throw new ApiError(
          409,
          "This report has no valid saved data and cannot be exported",
        );
      }

      await this.auditService.recordEvent(transaction, {
        userId,
        action: "REPORT_EXPORTED",
        details: { reportId },
      });

      return {
        content: buildCsv(report.title, snapshot),
        filename: `transaction-report-${report.id}.csv`,
      };
    });
  }
}
