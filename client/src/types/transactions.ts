export type TransactionStatus = "SUCCESS" | "FAILED" | "PENDING";

export interface TransactionSummary {
  id: string;
  transactionReference: string;
  amount: string;
  currency: string;
  status: TransactionStatus;
  gateway: string;
  failureReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TransactionPagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface TransactionListData {
  transactions: TransactionSummary[];
  pagination: TransactionPagination;
}

export interface GatewayStat {
  gateway: string;
  transactionCount: number;
  failureRate: number;
}

export interface DashboardSummary {
  totalTransactions: number;
  successfulTransactions: number;
  failedTransactions: number;
  pendingTransactions: number;
  successRate: number;
  failureRate: number;
  totalSuccessfulValue: string;
  gateways: GatewayStat[];
  recentTransactions: TransactionSummary[];
}
