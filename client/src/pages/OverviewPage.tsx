import { useEffect, useState } from "react";
import { Inbox } from "lucide-react";
import { Link } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { getDashboardSummary } from "../api/transactions";
import type { DashboardSummary } from "../types/transactions";

function formatAmount(amount: string, currency = "INR") {
  const value = Number(amount);
  if (!Number.isFinite(value)) return `${currency} 0`;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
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

export function OverviewPage() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState("all");
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");

    const now = new Date();
    const from =
      range === "30"
        ? new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString()
        : range === "7"
          ? new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString()
          : undefined;

    getDashboardSummary(from)
      .then((data) => {
        if (active) setSummary(data);
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : "Unable to load dashboard data",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [range, retryCount]);

  const metricCards = summary
    ? [
        { label: "Total transactions", value: summary.totalTransactions, detail: "All recorded transactions" },
        { label: "Successful", value: summary.successfulTransactions, detail: `${summary.successRate}% success rate` },
        { label: "Failed", value: summary.failedTransactions, detail: `${summary.failureRate}% failure rate` },
        { label: "Pending", value: summary.pendingTransactions, detail: "Awaiting a final result" },
      ]
    : [];

  return (
    <div className="overview-page">
      <header className="page-heading dashboard-heading">
        <div>
          <span className="eyebrow">Dashboard</span>
          <h1>Financial operations overview</h1>
          <p>Transaction volume, payment outcomes, and gateway failure rates.</p>
        </div>
        <label className="range-select">
          <span>Date range</span>
          <select value={range} onChange={(event) => setRange(event.target.value)}>
            <option value="all">All time</option>
            <option value="30">Last 30 days</option>
            <option value="7">Last 7 days</option>
          </select>
        </label>
      </header>

      {loading && (
        <div className="data-state" role="status">
          <span className="button-spinner dark-spinner" aria-hidden="true" />
          Loading dashboard data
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

      {!loading && !error && summary && (
        <>
          {summary.totalTransactions === 0 ? (
            <div className="data-state">No transaction records are available for this date range.</div>
          ) : (
            <>
              <section className="metric-grid" aria-label="Transaction summary">
                {metricCards.map((metric) => (
                  <article className="metric-card" key={metric.label}>
                    <span>{metric.label}</span>
                    <strong>{metric.value.toLocaleString("en-IN")}</strong>
                    <small>{metric.detail}</small>
                  </article>
                ))}
              </section>

              <section className="dashboard-grid">
                <article className="content-panel gateway-panel">
                  <div className="panel-heading">
                    <div>
                      <span className="section-kicker">Gateway performance</span>
                      <h2>Failure rate by gateway</h2>
                      <p className="chart-description">
                        Failed transactions as a share of each gateway's total.
                      </p>
                    </div>
                  </div>
                  <div className="gateway-chart" aria-label="Gateway failure rate chart">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={summary.gateways} margin={{ top: 12, right: 8, bottom: 4, left: -18 }}>
                        <CartesianGrid stroke="#edf0f3" vertical={false} />
                        <XAxis dataKey="gateway" tick={{ fontSize: 12, fill: "#68707d" }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fontSize: 11, fill: "#68707d" }} axisLine={false} tickLine={false} unit="%" />
                        <Tooltip
                          formatter={(value) => [`${value ?? 0}%`, "Failure rate"]}
                          labelFormatter={(label) => `${label} gateway`}
                        />
                        <Bar dataKey="failureRate" fill="#7186b3" radius={[3, 3, 0, 0]} maxBarSize={54} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </article>

                <article className="content-panel value-panel">
                  <div className="panel-heading">
                    <span className="section-kicker">Successful value</span>
                  </div>
                  <strong>{formatAmount(summary.totalSuccessfulValue)}</strong>
                  <p>Across {summary.successfulTransactions.toLocaleString("en-IN")} successful transactions</p>
                </article>
              </section>

              <section className="content-panel activity-panel" aria-labelledby="recent-heading">
                <div className="panel-heading">
                  <div>
                    <span className="section-kicker">Operational record</span>
                    <h2 id="recent-heading">Recent transactions</h2>
                  </div>
                  <Link to="/transactions">View all transactions</Link>
                </div>
                {summary.recentTransactions.length === 0 ? (
                  <div className="empty-state">
                    <Inbox size={20} />
                    <h3>No recent transactions</h3>
                  </div>
                ) : (
                  <div
                    className="table-scroll"
                    role="region"
                    aria-label="Recent transactions; scroll horizontally for more columns"
                    tabIndex={0}
                  >
                    <table className="transaction-table">
                      <thead>
                        <tr>
                          <th>Reference</th>
                          <th>Gateway</th>
                          <th>Amount</th>
                          <th>Status</th>
                          <th>Date</th>
                        </tr>
                      </thead>
                      <tbody>
                        {summary.recentTransactions.map((transaction) => (
                          <tr key={transaction.id}>
                            <td><Link to={`/transactions/${transaction.id}`}>{transaction.transactionReference}</Link></td>
                            <td>{transaction.gateway}</td>
                            <td className="numeric">{formatAmount(transaction.amount, transaction.currency)}</td>
                            <td><span className={`status-badge status-badge--${transaction.status.toLowerCase()}`}>{transaction.status}</span></td>
                            <td>{formatDate(transaction.createdAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}
        </>
      )}
    </div>
  );
}
