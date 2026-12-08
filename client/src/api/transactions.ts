import { apiRequest } from "./client";
import type {
  DashboardSummary,
  TransactionListData,
  TransactionSummary,
} from "../types/transactions";

export interface TransactionFilters {
  page: number;
  pageSize: number;
  search?: string;
  status?: string;
  gateway?: string;
  from?: string;
  to?: string;
  sort?: "asc" | "desc";
}

export function getDashboardSummary(from?: string, to?: string) {
  const params = new URLSearchParams();
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  const query = params.toString();
  return apiRequest<DashboardSummary>(
    `/v1/dashboard/summary${query ? `?${query}` : ""}`,
  );
}

export function getTransactions(filters: TransactionFilters) {
  const params = new URLSearchParams();
  params.set("page", String(filters.page));
  params.set("pageSize", String(filters.pageSize));
  params.set("sort", filters.sort ?? "desc");
  if (filters.search) params.set("search", filters.search);
  if (filters.status) params.set("status", filters.status);
  if (filters.gateway) params.set("gateway", filters.gateway);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  return apiRequest<TransactionListData>(
    `/v1/transactions?${params.toString()}`,
  );
}

export function getTransaction(id: string) {
  return apiRequest<{ transaction: TransactionSummary }>(
    `/v1/transactions/${encodeURIComponent(id)}`,
  );
}
