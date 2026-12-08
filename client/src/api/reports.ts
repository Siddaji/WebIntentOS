import { API_BASE_URL } from "../config/api";
import { ApiRequestError, apiRequest } from "./client";

export interface ReportFilters {
  from?: string;
  to?: string;
  status?: "SUCCESS" | "FAILED" | "PENDING";
  gateway?: "Razorpay" | "Stripe" | "PayU" | "Cashfree";
}

export interface ReportSnapshot {
  filters: ReportFilters;
  generatedAt: string;
  transactionCount: number;
  statusCounts: {
    SUCCESS: number;
    FAILED: number;
    PENDING: number;
    OTHER: number;
  };
  gatewayBreakdown: {
    gateway: string;
    totalTransactions: number;
    successfulTransactions: number;
    failedTransactions: number;
    pendingTransactions: number;
    otherTransactions: number;
  }[];
}

export interface ReportRecord {
  id: string;
  title: string;
  reportType: string;
  createdAt: string;
  snapshot: ReportSnapshot | null;
}

export interface ReportsPageData {
  reports: ReportRecord[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export function getReports(page: number, pageSize = 10) {
  const params = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
  });
  return apiRequest<ReportsPageData>(`/v1/reports?${params.toString()}`);
}

export function createReport(input: {
  title?: string;
  filters: ReportFilters;
}) {
  return apiRequest<{ report: ReportRecord }>("/v1/reports", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function getReport(reportId: string) {
  return apiRequest<{ report: ReportRecord }>(
    `/v1/reports/${encodeURIComponent(reportId)}`,
  );
}

export async function downloadReportCsv(reportId: string): Promise<void> {
  const token = localStorage.getItem("webintentos.auth.token");
  const response = await fetch(
    `${API_BASE_URL}/v1/reports/${encodeURIComponent(reportId)}/export.csv`,
    {
      headers: {
        Accept: "text/csv",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    },
  );

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as
      | { message?: unknown; success?: unknown }
      | null;
    const message =
      payload?.success === false && typeof payload.message === "string"
        ? payload.message
        : "Unable to export this report";
    throw new ApiRequestError(message, response.status);
  }

  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = `transaction-report-${reportId}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}
