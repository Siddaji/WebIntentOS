import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { getTransaction } from "../api/transactions";
import type { TransactionSummary } from "../types/transactions";

export function TransactionDetailPage() {
  const { id } = useParams();
  const [transaction, setTransaction] = useState<TransactionSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    setError("");
    setTransaction(null);
    getTransaction(id)
      .then((data) => {
        if (active) setTransaction(data.transaction);
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : "Unable to load transaction",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, retryCount]);

  if (loading) {
    return (
      <div className="data-state" role="status">
        <span className="button-spinner dark-spinner" aria-hidden="true" />
        Loading transaction
      </div>
    );
  }

  if (error) {
    return (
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
    );
  }

  if (!transaction) return null;

  const amount = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: transaction.currency,
    maximumFractionDigits: 2,
  }).format(Number(transaction.amount));

  return (
    <div className="transaction-detail-page">
      <Link className="back-link" to="/transactions">
        <ArrowLeft size={16} /> Back to transactions
      </Link>
      <header className="page-heading">
        <div>
          <span className="eyebrow">Transaction detail</span>
          <h1>{transaction.transactionReference}</h1>
        </div>
        <span className={`status-badge status-badge--${transaction.status.toLowerCase()}`}>
          {transaction.status}
        </span>
      </header>
      <section className="content-panel detail-panel">
        <dl>
          <div><dt>Gateway</dt><dd>{transaction.gateway}</dd></div>
          <div><dt>Amount</dt><dd className="numeric">{amount}</dd></div>
          <div><dt>Currency</dt><dd>{transaction.currency}</dd></div>
          <div><dt>Created</dt><dd>{new Date(transaction.createdAt).toLocaleString("en-IN")}</dd></div>
          <div><dt>Failure reason</dt><dd>{transaction.failureReason ?? "Not recorded"}</dd></div>
        </dl>
      </section>
    </div>
  );
}
