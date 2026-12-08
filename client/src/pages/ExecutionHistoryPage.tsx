import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import {
  getWorkflowHistory,
  type WorkflowHistoryItem,
  type WorkflowHistoryStatus,
} from "../api/workflows";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function formatDuration(durationMs: number | null) {
  if (durationMs === null) return "—";
  if (durationMs < 1000) return "Under 1 sec";
  const seconds = durationMs / 1000;
  return seconds < 60
    ? `${seconds.toFixed(1)} sec`
    : `${Math.floor(seconds / 60)} min ${Math.round(seconds % 60)} sec`;
}

function intentLabel(execution: WorkflowHistoryItem) {
  return execution.interpretedIntent?.intentType
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/\b\w/g, (letter) => letter.toUpperCase()) ?? "Interpretation unavailable";
}

export function ExecutionHistoryPage() {
  const [executions, setExecutions] = useState<WorkflowHistoryItem[]>([]);
  const [pagination, setPagination] = useState<{
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  } | null>(null);
  const [status, setStatus] = useState<Exclude<WorkflowHistoryStatus, "UNKNOWN"> | "">("");
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    getWorkflowHistory(page, 10, status || undefined)
      .then((data) => {
        if (!active) return;
        setExecutions(data.executions);
        setPagination(data.pagination);
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(requestError instanceof Error ? requestError.message : "Unable to load execution history");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page, status, retry]);

  function changeStatus(value: string) {
    setStatus(value as Exclude<WorkflowHistoryStatus, "UNKNOWN"> | "");
    setPage(1);
  }

  return (
    <div className="execution-history-page">
      <header className="page-heading">
        <div>
          <span className="eyebrow">Workflow records</span>
          <h1>Execution history</h1>
          <p>Review saved plans and completed or failed workflow runs for your account.</p>
        </div>
        <label className="range-select">
          <span>Status</span>
          <select value={status} onChange={(event) => changeStatus(event.target.value)}>
            <option value="">All statuses</option>
            <option value="PLANNED">Planned</option>
            <option value="RUNNING">Running</option>
            <option value="COMPLETED">Completed</option>
            <option value="FAILED">Failed</option>
          </select>
        </label>
      </header>

      {loading && <div className="data-state" role="status"><span className="button-spinner dark-spinner" aria-hidden="true" />Loading execution history</div>}
      {!loading && error && (
        <div className="data-state data-state--error" role="alert">
          <span>{error}</span>
          <button type="button" className="secondary-button" onClick={() => setRetry((value) => value + 1)}>Try again</button>
        </div>
      )}
      {!loading && !error && executions.length === 0 && (
        <div className="content-panel empty-state">
          <h2>{status ? "No matching workflow records" : "No workflow records yet"}</h2>
          <p>{status ? "Choose another status to see more records." : "Plans and executions you create will be saved here."}</p>
        </div>
      )}
      {!loading && !error && executions.length > 0 && (
        <>
          <div className="execution-card-list">
            {executions.map((execution) => (
              <article className="content-panel execution-card" key={execution.id}>
                <div className="execution-card-header">
                  <div>
                    <span className="section-kicker">{intentLabel(execution)}</span>
                    <h2><Link to={`/executions/${execution.id}`}>{execution.originalInstruction}</Link></h2>
                  </div>
                  <span className={`workflow-plan-status workflow-plan-status--${execution.status.toLowerCase()}`}>{execution.status}</span>
                </div>
                <div className="execution-card-meta">
                  <span>Created {formatDate(execution.createdAt)}</span>
                  {execution.completedAt && <span>Completed {formatDate(execution.completedAt)}</span>}
                  <span>{execution.stepCounts.total} {execution.stepCounts.total === 1 ? "step" : "steps"}</span>
                  <span>Duration {formatDuration(execution.durationMs)}</span>
                </div>
                <div className="execution-card-footer">
                  <span>
                    {execution.stepCounts.completed} completed
                    {execution.stepCounts.failed ? ` · ${execution.stepCounts.failed} failed` : ""}
                    {execution.stepCounts.blocked ? ` · ${execution.stepCounts.blocked} blocked` : ""}
                  </span>
                  <Link to={`/executions/${execution.id}`}>Inspect steps <ArrowRight size={15} aria-hidden="true" /></Link>
                </div>
              </article>
            ))}
          </div>
          {pagination && pagination.totalPages > 1 && (
            <footer className="table-pagination">
              <span>Page {pagination.page} of {pagination.totalPages} · {pagination.total} workflow records</span>
              <div>
                <button type="button" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>‹</button>
                <button type="button" aria-label="Next page" disabled={page >= pagination.totalPages} onClick={() => setPage((value) => value + 1)}>›</button>
              </div>
            </footer>
          )}
        </>
      )}
    </div>
  );
}
