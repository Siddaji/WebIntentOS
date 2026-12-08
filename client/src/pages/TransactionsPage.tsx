import { useEffect, useState, type FormEvent } from "react";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { Link } from "react-router-dom";
import { getTransactions } from "../api/transactions";
import type {
  TransactionListData,
  TransactionSummary,
} from "../types/transactions";

function formatAmount(transaction: TransactionSummary) {
  const value = Number(transaction.amount);
  if (!Number.isFinite(value)) return `${transaction.currency} 0`;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: transaction.currency,
    maximumFractionDigits: 2,
  }).format(value);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

export function TransactionsPage() {
  const [data, setData] = useState<TransactionListData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchDraft, setSearchDraft] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [statusDraft, setStatusDraft] = useState("");
  const [gateway, setGateway] = useState("");
  const [gatewayDraft, setGatewayDraft] = useState("");
  const [page, setPage] = useState(1);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    getTransactions({
      page,
      pageSize: 20,
      search: search || undefined,
      status: status || undefined,
      gateway: gateway || undefined,
    })
      .then((result) => {
        if (active) setData(result);
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : "Unable to load transactions",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page, search, status, gateway, retryCount]);

  function submitSearch(event: FormEvent) {
    event.preventDefault();
    setPage(1);
    setSearch(searchDraft.trim());
    setStatus(statusDraft);
    setGateway(gatewayDraft);
  }

  function clearFilters() {
    setSearchDraft("");
    setSearch("");
    setStatus("");
    setStatusDraft("");
    setGateway("");
    setGatewayDraft("");
    setPage(1);
  }

  return (
    <div className="transactions-page">
      <header className="page-heading">
        <div>
          <span className="eyebrow">Transactions</span>
          <h1>Transaction records</h1>
          <p>Search and filter payment transactions by reference, status, and gateway.</p>
        </div>
      </header>

      <form className="transaction-filters" onSubmit={submitSearch}>
        <label className="search-field">
          <span>Search</span>
          <div>
            <Search size={16} aria-hidden="true" />
            <input
              value={searchDraft}
              onChange={(event) => setSearchDraft(event.target.value)}
              placeholder="Transaction reference"
            />
          </div>
        </label>
        <label>
          <span>Status</span>
          <select
            value={statusDraft}
            onChange={(event) => setStatusDraft(event.target.value)}
          >
            <option value="">All statuses</option>
            <option value="SUCCESS">Success</option>
            <option value="FAILED">Failed</option>
            <option value="PENDING">Pending</option>
          </select>
        </label>
        <label>
          <span>Gateway</span>
          <select
            value={gatewayDraft}
            onChange={(event) => setGatewayDraft(event.target.value)}
          >
            <option value="">All gateways</option>
            <option value="Razorpay">Razorpay</option>
            <option value="Stripe">Stripe</option>
            <option value="PayU">PayU</option>
            <option value="Cashfree">Cashfree</option>
          </select>
        </label>
        <button className="filter-button" type="submit" disabled={loading}>
          {loading ? "Loading..." : "Apply filters"}
        </button>
      </form>

      {loading && (
        <div className="data-state" role="status">
          <span className="button-spinner dark-spinner" aria-hidden="true" />
          Loading transactions
        </div>
      )}
      {!loading && error && (
        <div className="data-state data-state--error" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="secondary-button"
            onClick={() => setRetryCount((count) => count + 1)}
          >
            Try again
          </button>
        </div>
      )}
      {!loading && !error && data && (
        <section className="content-panel transaction-table-panel">
          {data.transactions.length === 0 ? (
            <div className="empty-state">
              <h3>
                {data.pagination.total === 0 && !search && !status && !gateway
                  ? "No transaction records"
                  : "No matching transactions"}
              </h3>
              <p>
                {data.pagination.total === 0 && !search && !status && !gateway
                  ? "Transaction records will appear here when available."
                  : "Try changing the search or filters."}
              </p>
              {(search || status || gateway) && (
                <button
                  type="button"
                  className="secondary-button"
                  onClick={clearFilters}
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            <div
              className="table-scroll"
              role="region"
              aria-label="Transactions; scroll horizontally for more columns"
              tabIndex={0}
            >
              <table className="transaction-table transaction-table--full">
                <thead>
                  <tr>
                    <th>Reference</th>
                    <th>Gateway</th>
                    <th>Amount</th>
                    <th>Status</th>
                    <th>Failure reason</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {data.transactions.map((transaction) => (
                    <tr key={transaction.id}>
                      <td>
                        <Link to={`/transactions/${transaction.id}`}>
                          {transaction.transactionReference}
                        </Link>
                      </td>
                      <td>{transaction.gateway}</td>
                      <td className="numeric">{formatAmount(transaction)}</td>
                      <td>
                        <span className={`status-badge status-badge--${transaction.status.toLowerCase()}`}>
                          {transaction.status}
                        </span>
                      </td>
                      <td>{transaction.failureReason ?? "—"}</td>
                      <td>{formatDate(transaction.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {data.pagination.totalPages > 0 && (
            <footer className="table-pagination">
              <span>
                Page {data.pagination.page} of {data.pagination.totalPages}
                {" · "}
                {data.pagination.total} records
              </span>
              <div>
                <button
                  type="button"
                  aria-label="Previous page"
                  disabled={page <= 1}
                  onClick={() => setPage((current) => current - 1)}
                >
                  <ChevronLeft size={16} />
                </button>
                <button
                  type="button"
                  aria-label="Next page"
                  disabled={page >= data.pagination.totalPages}
                  onClick={() => setPage((current) => current + 1)}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </footer>
          )}
        </section>
      )}
    </div>
  );
}
