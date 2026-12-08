import { useEffect, useState } from "react";
import { ArrowLeft, Download } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { downloadReportCsv, getReport, type ReportRecord } from "../api/reports";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function filterLabel(report: ReportRecord) {
  const filters = report.snapshot?.filters;
  if (!filters) return "Saved data is unavailable";
  const period =
    filters.from && filters.to
      ? `${filters.from} to ${filters.to}`
      : filters.from
        ? `From ${filters.from}`
        : filters.to
          ? `Through ${filters.to}`
          : "All dates";
  return [
    period,
    filters.status ? `Status: ${filters.status}` : "All statuses",
    filters.gateway ? `Gateway: ${filters.gateway}` : "All gateways",
  ].join(" · ");
}

export function ReportDetailPage() {
  const { reportId } = useParams();
  const [report, setReport] = useState<ReportRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!reportId) return;
    let active = true;
    setLoading(true);
    setError("");
    getReport(reportId)
      .then(({ report: result }) => {
        if (active) setReport(result);
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : "Unable to load report",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reportId, retry]);

  async function exportCsv() {
    if (!reportId) return;
    setExporting(true);
    setExportError("");
    try {
      await downloadReportCsv(reportId);
    } catch (requestError: unknown) {
      setExportError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to export report",
      );
    } finally {
      setExporting(false);
    }
  }

  if (loading) {
    return <div className="data-state" role="status"><span className="button-spinner dark-spinner" aria-hidden="true" />Loading report</div>;
  }
  if (error || !report) {
    return (
      <div className="data-state data-state--error" role="alert">
        <span>{error || "Report not found"}</span>
        <button type="button" className="secondary-button" onClick={() => setRetry((value) => value + 1)}>Try again</button>
      </div>
    );
  }

  const snapshot = report.snapshot;

  return (
    <div className="report-detail-page">
      <Link className="back-link" to="/reports"><ArrowLeft size={16} aria-hidden="true" /> Back to reports</Link>
      <header className="page-heading report-detail-heading">
        <div>
          <span className="eyebrow">Transaction report</span>
          <h1>{report.title}</h1>
          <p>Generated {formatDate(report.createdAt)} · {filterLabel(report)}</p>
        </div>
        <button className="filter-button" type="button" onClick={exportCsv} disabled={!snapshot || exporting} aria-busy={exporting}>
          <Download size={16} aria-hidden="true" />
          {exporting ? "Preparing CSV..." : "Export CSV"}
        </button>
      </header>

      {exportError && <div className="report-message report-message--error" role="alert">{exportError}</div>}

      {!snapshot ? (
        <div className="data-state">This report predates saved report data and cannot be inspected or exported.</div>
      ) : (
        <>
          <section className="report-metric-grid" aria-label="Report totals">
            <article className="metric-card"><span>Transactions analyzed</span><strong>{snapshot.transactionCount.toLocaleString("en-IN")}</strong><small>Matching the selected filters</small></article>
            <article className="metric-card"><span>Successful</span><strong>{snapshot.statusCounts.SUCCESS.toLocaleString("en-IN")}</strong><small>Payment succeeded</small></article>
            <article className="metric-card"><span>Failed</span><strong>{snapshot.statusCounts.FAILED.toLocaleString("en-IN")}</strong><small>Payment failed</small></article>
            <article className="metric-card"><span>Pending</span><strong>{snapshot.statusCounts.PENDING.toLocaleString("en-IN")}</strong><small>Awaiting a final result</small></article>
          </section>

          <section className="content-panel report-breakdown" aria-labelledby="gateway-breakdown-heading">
            <div className="panel-heading">
              <div>
                <span className="section-kicker">Payment gateways</span>
                <h2 id="gateway-breakdown-heading">Transaction breakdown</h2>
              </div>
            </div>
            {snapshot.gatewayBreakdown.length === 0 ? (
              <div className="empty-state"><h3>No matching transactions</h3><p>Change the report filters to include records.</p></div>
            ) : (
              <div className="table-scroll" role="region" aria-label="Gateway report breakdown; scroll horizontally for more columns" tabIndex={0}>
                <table className="transaction-table transaction-table--full">
                  <thead><tr><th>Gateway</th><th>Transactions</th><th>Successful</th><th>Failed</th><th>Pending</th><th>Other</th></tr></thead>
                  <tbody>
                    {snapshot.gatewayBreakdown.map((gateway) => (
                      <tr key={gateway.gateway}>
                        <td>{gateway.gateway}</td>
                        <td className="numeric">{gateway.totalTransactions.toLocaleString("en-IN")}</td>
                        <td className="numeric">{gateway.successfulTransactions.toLocaleString("en-IN")}</td>
                        <td className="numeric">{gateway.failedTransactions.toLocaleString("en-IN")}</td>
                        <td className="numeric">{gateway.pendingTransactions.toLocaleString("en-IN")}</td>
                        <td className="numeric">{gateway.otherTransactions.toLocaleString("en-IN")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          <p className="report-snapshot-note">This report shows the saved aggregate results from generation time. It does not expose individual transaction details.</p>
        </>
      )}
    </div>
  );
}
