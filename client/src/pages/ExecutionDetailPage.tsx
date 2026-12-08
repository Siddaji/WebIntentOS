import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import {
  getWorkflowExecution,
  type WorkflowExecutionDetail,
} from "../api/workflows";

function formatDate(value: string | null) {
  return value
    ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value))
    : "Not recorded";
}

function formatDuration(durationMs: number | null) {
  if (durationMs === null) return "Not available";
  if (durationMs < 1000) return "Under 1 sec";
  const seconds = durationMs / 1000;
  return seconds < 60
    ? `${seconds.toFixed(1)} sec`
    : `${Math.floor(seconds / 60)} min ${Math.round(seconds % 60)} sec`;
}

function intentDescription(execution: WorkflowExecutionDetail) {
  const intent = execution.interpretedIntent;
  if (!intent) return "The saved interpretation is unavailable.";
  return intent.interpretation;
}

export function ExecutionDetailPage() {
  const { workflowId } = useParams();
  const [execution, setExecution] = useState<WorkflowExecutionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!workflowId) return;
    let active = true;
    setLoading(true);
    setError("");
    getWorkflowExecution(workflowId)
      .then(({ execution: result }) => {
        if (active) setExecution(result);
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(requestError instanceof Error ? requestError.message : "Unable to load workflow execution");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workflowId, retry]);

  if (loading) return <div className="data-state" role="status"><span className="button-spinner dark-spinner" aria-hidden="true" />Loading workflow record</div>;
  if (error || !execution) {
    return (
      <div className="data-state data-state--error" role="alert">
        <span>{error || "Workflow record not found"}</span>
        <button type="button" className="secondary-button" onClick={() => setRetry((value) => value + 1)}>Try again</button>
      </div>
    );
  }

  return (
    <div className="execution-detail-page">
      <Link className="back-link" to="/executions"><ArrowLeft size={16} aria-hidden="true" /> Back to execution history</Link>
      <header className="page-heading execution-detail-heading">
        <div>
          <span className="eyebrow">Workflow record</span>
          <h1>{execution.interpretedIntent?.intentType.replaceAll("_", " ") ?? "Execution details"}</h1>
          <p>{execution.originalInstruction}</p>
        </div>
        <span className={`workflow-plan-status workflow-plan-status--${execution.status.toLowerCase()}`}>{execution.status}</span>
      </header>

      <section className="content-panel execution-intent-panel">
        <span className="section-kicker">Interpreted intent</span>
        <p>{intentDescription(execution)}</p>
        <dl className="execution-meta-grid">
          <div><dt>Created</dt><dd>{formatDate(execution.createdAt)}</dd></div>
          <div><dt>Started</dt><dd>{formatDate(execution.startedAt)}</dd></div>
          <div><dt>Completed</dt><dd>{formatDate(execution.completedAt)}</dd></div>
          <div><dt>Duration</dt><dd>{formatDuration(execution.durationMs)}</dd></div>
        </dl>
      </section>

      <section className="execution-steps-section" aria-labelledby="execution-steps-heading">
        <div className="report-list-heading">
          <div>
            <span className="section-kicker">Persisted workflow</span>
            <h2 id="execution-steps-heading">Steps ({execution.steps.length})</h2>
          </div>
        </div>
        {execution.steps.length === 0 ? (
          <div className="content-panel empty-state"><h3>No step records</h3><p>This workflow has no persisted steps.</p></div>
        ) : (
          <ol className="execution-step-list">
            {execution.steps.map((step) => (
              <li className="content-panel execution-step" key={step.id}>
                <div className="execution-step-heading">
                  <span className="execution-step-number">{step.stepOrder}</span>
                  <div className="execution-step-title">
                    <span className="section-kicker">{step.action.replaceAll("_", " ")}</span>
                    <h3>{step.title}</h3>
                  </div>
                  <span className={`workflow-step-status workflow-step-status--${step.status.toLowerCase()}`}>{step.status}</span>
                </div>
                {step.description && <p>{step.description}</p>}
                {step.inputSummary && <div className="execution-step-input"><strong>Planned input</strong><span>{step.inputSummary}</span></div>}
                {step.dependencies.length > 0 && <p className="execution-step-dependencies">Depends on {step.dependencies.join(", ")}</p>}
                {step.output !== null && step.output !== undefined && (
                  <div className="execution-step-output">
                    <strong>Actual output</strong>
                    <pre>{JSON.stringify(step.output, null, 2)}</pre>
                  </div>
                )}
                {step.error && <div className="execution-step-error" role="alert"><strong>Step error</strong><p>{step.error}</p></div>}
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
