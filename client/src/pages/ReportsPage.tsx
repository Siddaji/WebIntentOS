import { useEffect, useState, type FormEvent } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, FileDown } from "lucide-react";
import { Link } from "react-router-dom";
import { createReport, getReports, type ReportFilters, type ReportRecord } from "../api/reports";
import { useAuth } from "../auth/AuthContext";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function filterSummary(filters: ReportFilters) {
  const date =
    filters.from && filters.to
      ? `${filters.from} to ${filters.to}`
      : filters.from
        ? `From ${filters.from}`
        : filters.to
          ? `Through ${filters.to}`
          : "All dates";
  return [
    date,
    filters.status ? `Status: ${filters.status}` : null,
    filters.gateway ? `Gateway: ${filters.gateway}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

function reportStatus(value: string): NonNullable<ReportFilters["status"]> | "" {
  switch (value) {
    case "SUCCESS":
    case "FAILED":
    case "PENDING":
      return value;
    default:
      return "";
  }
}

function reportGateway(value: string): NonNullable<ReportFilters["gateway"]> | "" {
  switch (value) {
    case "Razorpay":
    case "Stripe":
    case "PayU":
    case "Cashfree":
      return value;
    default:
      return "";
  }
}

export function ReportsPage() {
  const { user } = useAuth();
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [pagination, setPagination] = useState<{
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  } | null>(null);
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [title, setTitle] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [status, setStatus] = useState<NonNullable<ReportFilters["status"]> | "">("");
  const [gateway, setGateway] = useState<NonNullable<ReportFilters["gateway"]> | "">("");
  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError("");
    getReports(page)
      .then((data) => {
        if (!active) return;
        setReports(data.reports);
        setPagination(data.pagination);
      })
      .catch((error: unknown) => {
        if (active) {
          setLoadError(
            error instanceof Error ? error.message : "Unable to load reports",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page, reload]);

  async function handleGenerate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setGenerating(true);
    setGenerateError("");
    setNotice("");

    const filters: ReportFilters = {
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
      ...(status ? { status } : {}),
      ...(gateway ? { gateway } : {}),
    };

    try {
      const { report } = await createReport({
        ...(title.trim() ? { title: title.trim() } : {}),
        filters,
      });
      setTitle("");
      setPage(1);
      setReload((count) => count + 1);
      setNotice(`Report "${report.title}" was generated.`);
    } catch (error: unknown) {
      setGenerateError(
        error instanceof Error ? error.message : "Unable to generate report",
      );
    } finally {
      setGenerating(false);
    }
  }

  const canGenerate = user?.role === "ADMIN" || user?.role === "ANALYST";

  return (
    <div className="reports-page">
      <header className="page-heading">
        <div>
          <span className="eyebrow">Reports</span>
          <h1>Transaction reports</h1>
          <p>Save an aggregate summary of transaction outcomes and gateway activity.</p>
        </div>
      </header>

      {canGenerate && (
        <section className="content-panel report-generator">
          <div className="panel-heading">
            <div>
              <span className="section-kicker">New report</span>
              <h2>Transaction investigation</h2>
              <p>Report totals are calculated from the matching database records.</p>
            </div>
          </div>
          <form className="report-filters" onSubmit={handleGenerate}>
            <label className="report-title-field">
              <span>Report name <small>Optional</small></span>
              <input
                value={title}
                maxLength={100}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Transaction investigation"
              />
            </label>
            <label>
              <span>From</span>
              <input type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
            </label>
            <label>
              <span>To</span>
              <input type="date" value={to} onChange={(event) => setTo(event.target.value)} />
            </label>
            <label>
              <span>Status</span>
              <select value={status} onChange={(event) => setStatus(reportStatus(event.target.value))}>
                <option value="">All statuses</option>
                <option value="SUCCESS">Success</option>
                <option value="FAILED">Failed</option>
                <option value="PENDING">Pending</option>
              </select>
            </label>
            <label>
              <span>Gateway</span>
              <select value={gateway} onChange={(event) => setGateway(reportGateway(event.target.value))}>
                <option value="">All gateways</option>
                <option value="Razorpay">Razorpay</option>
                <option value="Stripe">Stripe</option>
                <option value="PayU">PayU</option>
                <option value="Cashfree">Cashfree</option>
              </select>
            </label>
            <button className="filter-button report-generate-button" type="submit" disabled={generating}>
              {generating ? "Generating..." : "Generate report"}
              {!generating && <ArrowRight size={16} aria-hidden="true" />}
            </button>
          </form>
          {generateError && <p className="report-message report-message--error" role="alert">{generateError}</p>}
        </section>
      )}

      {notice && <p className="report-message report-message--success" role="status">{notice}</p>}

      <section className="report-list-section" aria-labelledby="saved-reports-heading">
        <div className="report-list-heading">
          <div>
            <span className="section-kicker">Saved reports</span>
            <h2 id="saved-reports-heading">Previous investigations</h2>
          </div>
          {pagination && <span>{pagination.total} reports</span>}
        </div>

        {loading && (
          <div className="data-state" role="status">
            <span className="button-spinner dark-spinner" aria-hidden="true" />
            Loading reports
          </div>
        )}

        {!loading && loadError && (
          <div className="data-state data-state--error" role="alert">
            <span>{loadError}</span>
            <button type="button" className="secondary-button" onClick={() => setReload((count) => count + 1)}>
              Try again
            </button>
          </div>
        )}

        {!loading && !loadError && reports.length === 0 && (
          <div className="content-panel empty-state report-empty-state">
            <FileDown size={20} aria-hidden="true" />
            <h3>No saved reports</h3>
            <p>{canGenerate ? "Generate a report to save transaction totals and gateway breakdowns." : "Reports generated for your account will appear here."}</p>
          </div>
        )}

        {!loading && !loadError && reports.length > 0 && (
          <>
            <div className="report-card-list">
              {reports.map((report) => (
                <article className="content-panel report-card" key={report.id}>
                  <div className="report-card-main">
                    <div>
                      <span className="section-kicker">{report.reportType.replaceAll("_", " ")}</span>
                      <h3><Link to={`/reports/${report.id}`}>{report.title}</Link></h3>
                      <p>{report.snapshot ? filterSummary(report.snapshot.filters) : "Saved data is unavailable for this report."}</p>
                    </div>
                    <span className="report-card-date">{formatDate(report.createdAt)}</span>
                  </div>
                  {report.snapshot && (
                    <div className="report-card-counts">
                      <span><strong>{report.snapshot.transactionCount.toLocaleString("en-IN")}</strong> analyzed</span>
                      <span><strong>{report.snapshot.statusCounts.SUCCESS.toLocaleString("en-IN")}</strong> successful</span>
                      <span><strong>{report.snapshot.statusCounts.FAILED.toLocaleString("en-IN")}</strong> failed</span>
                      <span><strong>{report.snapshot.statusCounts.PENDING.toLocaleString("en-IN")}</strong> pending</span>
                    </div>
                  )}
                  <Link className="report-card-link" to={`/reports/${report.id}`} aria-label={`Open report: ${report.title}`}>
                    View report <ArrowRight size={15} aria-hidden="true" />
                  </Link>
                </article>
              ))}
            </div>
            {pagination && pagination.totalPages > 1 && (
              <footer className="table-pagination">
                <span>Page {pagination.page} of {pagination.totalPages} · {pagination.total} reports</span>
                <div>
                  <button type="button" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}><ChevronLeft size={16} /></button>
                  <button type="button" aria-label="Next page" disabled={page >= pagination.totalPages} onClick={() => setPage((value) => value + 1)}><ChevronRight size={16} /></button>
                </div>
              </footer>
            )}
          </>
        )}
      </section>
    </div>
  );
}
