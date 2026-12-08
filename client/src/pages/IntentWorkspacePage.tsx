import { useState, type FormEvent } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  GitBranch,
  LoaderCircle,
  Play,
  Search,
  X,
} from "lucide-react";
import { interpretIntent, type IntentInterpretation } from "../api/intents";
import {
  executeWorkflow,
  planWorkflow,
  type WorkflowExecutionResult,
  type WorkflowPlan,
} from "../api/workflows";

const examples = [
  "Find failed transactions today.",
  "Identify the most common failure reason this week.",
  "Compare Razorpay and Stripe failure rates for the last seven days.",
];

function dateRangeLabel(dateRange: { type: string }) {
  return {
    TODAY: "Today",
    YESTERDAY: "Yesterday",
    THIS_WEEK: "This week",
    LAST_7_DAYS: "Last 7 days",
  }[dateRange.type] ?? dateRange.type;
}

function intentTitle(intentType: IntentInterpretation["intentType"]) {
  switch (intentType) {
    case "FIND_FAILED_TRANSACTIONS":
      return "Find failed transactions";
    case "COMPARE_GATEWAY_FAILURE_RATES":
      return "Compare gateway failure rates";
    case "UNSUPPORTED":
      return "Unsupported request";
  }
}

function formatLabel(value: string) {
  return value
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function IntentWorkspacePage() {
  const [instruction, setInstruction] = useState("");
  const [result, setResult] = useState<IntentInterpretation | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [plan, setPlan] = useState<WorkflowPlan | null>(null);
  const [planError, setPlanError] = useState("");
  const [planning, setPlanning] = useState(false);
  const [confirmingExecution, setConfirmingExecution] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [executionAttempted, setExecutionAttempted] = useState(false);
  const [execution, setExecution] = useState<WorkflowExecutionResult | null>(null);
  const [executionError, setExecutionError] = useState("");

  function updateInstruction(value: string) {
    setInstruction(value);
    setResult(null);
    setError("");
    setPlan(null);
    setPlanError("");
    setConfirmingExecution(false);
    setExecutionAttempted(false);
    setExecution(null);
    setExecutionError("");
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setResult(null);
    setPlan(null);
    setPlanError("");
    setConfirmingExecution(false);
    setExecutionAttempted(false);
    setExecution(null);
    setExecutionError("");
    setLoading(true);
    try {
      setResult(await interpretIntent(instruction));
    } catch (requestError: unknown) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to interpret the instruction",
      );
    } finally {
      setLoading(false);
    }
  }

  async function generatePlan() {
    if (
      !result ||
      result.intentType === "UNSUPPORTED" ||
      result.requiresClarification
    ) {
      return;
    }

    setPlan(null);
    setPlanError("");
    setConfirmingExecution(false);
    setExecutionAttempted(false);
    setExecution(null);
    setExecutionError("");
    setPlanning(true);
    try {
      setPlan(await planWorkflow(instruction));
    } catch (requestError: unknown) {
      setPlanError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to generate a workflow plan",
      );
    } finally {
      setPlanning(false);
    }
  }

  function requestExecutionConfirmation() {
    setExecutionError("");
    setConfirmingExecution(true);
  }

  async function approveAndExecute() {
    if (!plan || !confirmingExecution || executionAttempted) return;

    setExecutionAttempted(true);
    setConfirmingExecution(false);
    setExecuting(true);
    setExecutionError("");
    try {
      setExecution(await executeWorkflow(plan.workflowId));
    } catch (requestError: unknown) {
      setExecutionError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to complete workflow execution",
      );
    } finally {
      setExecuting(false);
    }
  }

  const workflowStatus =
    execution?.status ??
    (executing ? "RUNNING" : executionError ? "FAILED" : plan?.status);

  return (
    <div className="intent-workspace-page">
      <header className="page-heading">
        <div>
          <span className="eyebrow">Intent Workspace</span>
          <h1>Investigate with an instruction</h1>
          <p>
            Describe a payment investigation. Review the interpretation and
            planned steps before approving execution.
          </p>
        </div>
      </header>

      <form className="intent-composer" onSubmit={submit}>
        <label htmlFor="intent-instruction">Investigation request</label>
        <textarea
          id="intent-instruction"
          value={instruction}
          onChange={(event) => updateInstruction(event.target.value)}
          disabled={loading}
          required
          maxLength={1000}
          rows={4}
          placeholder="For example, find failed transactions from a gateway this week."
        />
        <div className="intent-composer-footer">
          <span>{instruction.length}/1000</span>
          <button
            className="filter-button"
            type="submit"
            disabled={loading || !instruction.trim()}
            aria-busy={loading}
          >
            {loading ? "Interpreting..." : "Interpret"}
            {!loading && <ArrowRight size={16} />}
          </button>
        </div>
      </form>

      <section className="intent-examples" aria-label="Example instructions">
        <span>Examples</span>
        <div>
          {examples.map((example) => (
            <button
              type="button"
              key={example}
              disabled={loading}
              onClick={() => updateInstruction(example)}
            >
              {example}
            </button>
          ))}
        </div>
      </section>

      {error && (
        <div className="data-state data-state--error" role="alert">
          <AlertCircle size={18} />
          {error}
        </div>
      )}

      {result && (
        <section className="content-panel intent-result" aria-live="polite">
          <div className="intent-result-heading">
            <span className="intent-result-icon" aria-hidden="true">
              <Search size={18} />
            </span>
            <div>
              <span className="section-kicker">Structured interpretation</span>
              <h2>{intentTitle(result.intentType)}</h2>
            </div>
          </div>

          <p className="intent-interpretation">{result.interpretation}</p>

          {result.requiresClarification && (
            <div className="clarification-note" role="status">
              <AlertCircle size={17} />
              <div>
                <strong>Clarification required</strong>
                <p>{result.clarification}</p>
              </div>
            </div>
          )}

          {result.intentType === "FIND_FAILED_TRANSACTIONS" && (
            <dl className="intent-details">
              <div><dt>Status</dt><dd>{result.filters.status}</dd></div>
              <div><dt>Gateway</dt><dd>{result.filters.gateway ?? "All gateways"}</dd></div>
              <div><dt>Date range</dt><dd>{dateRangeLabel(result.filters.dateRange)}</dd></div>
              <div><dt>Analysis</dt><dd>{formatLabel(result.analysis)}</dd></div>
            </dl>
          )}

          {result.intentType === "COMPARE_GATEWAY_FAILURE_RATES" && (
            <dl className="intent-details">
              <div>
                <dt>Gateways</dt>
                <dd>{result.filters.gateways.length ? result.filters.gateways.join(", ") : "All gateways"}</dd>
              </div>
              <div>
                <dt>Date range</dt>
                <dd>{dateRangeLabel(result.filters.dateRange)}</dd>
              </div>
            </dl>
          )}

          {result.intentType === "UNSUPPORTED" && (
            <div className="unsupported-note">
              This request is not supported. No transaction or workflow action was performed.
            </div>
          )}

          {result.intentType !== "UNSUPPORTED" && (
            <>
              <div className="workflow-plan-action">
                <div>
                  <strong>Workflow preview</strong>
                  <p>
                    {execution
                      ? "This workflow has completed. Generate a new plan for another read-only run."
                      : executing
                        ? "Execution is in progress. The transaction records are being read."
                      : executionAttempted
                        ? "Execution did not complete. This plan will not be resubmitted."
                        : "Review the deterministic steps before execution. Planning does not run actions."}
                  </p>
                </div>
                <button
                  type="button"
                  className="filter-button workflow-plan-button"
                  onClick={generatePlan}
                  disabled={planning || loading || result.requiresClarification}
                >
                  {planning ? (
                    <>
                      <LoaderCircle className="workflow-spinner" size={16} />
                      Generating plan...
                    </>
                  ) : (
                    <>
                      Generate Workflow Plan
                      <ArrowRight size={16} />
                    </>
                  )}
                </button>
              </div>

              {result.requiresClarification && (
                <p className="workflow-plan-empty" role="status">
                  Resolve the clarification above before generating a workflow plan.
                </p>
              )}

              {planError && (
                <div className="data-state data-state--error" role="alert">
                  <AlertCircle size={18} />
                  {planError}
                </div>
              )}

              {!plan && !planError && !planning && !result.requiresClarification && (
                <p className="workflow-plan-empty" role="status">
                  No plan generated yet. Select “Generate Workflow Plan” to preview
                  the ordered steps.
                </p>
              )}

              {plan && (
                <section className="workflow-plan" aria-label="Workflow plan preview">
                  <header className="workflow-plan-header">
                    <div>
                      <span className="section-kicker">Deterministic plan</span>
                      <h3>Workflow preview</h3>
                    </div>
                    <span
                      className={`workflow-plan-status workflow-plan-status--${workflowStatus?.toLowerCase() ?? "planned"}`}
                    >
                      {workflowStatus}
                    </span>
                  </header>
                  <p className="workflow-plan-explanation">
                    {execution
                      ? "The persisted deterministic plan completed using read-only transaction queries."
                      : plan.explanation}
                  </p>
                  <div className="workflow-plan-meta">
                    <span>{plan.totalSteps} ordered steps</span>
                    <span>Created {new Date(plan.createdAt).toLocaleString()}</span>
                  </div>
                  <ol className="workflow-timeline">
                    {plan.steps.map((step) => {
                      const completedStep = execution?.steps.find(
                        (candidate) => candidate.stepId === step.stepId,
                      );
                      const status = completedStep?.status ?? step.status;
                      return (
                        <li className="workflow-step" key={step.stepId}>
                          <div className="workflow-step-marker" aria-hidden="true">
                            {step.order}
                          </div>
                          <article className="workflow-step-card">
                            <div className="workflow-step-heading">
                              <div>
                                <h4>{step.title}</h4>
                              </div>
                              <span
                                className={`workflow-step-status workflow-step-status--${status.toLowerCase()}`}
                              >
                                {status}
                              </span>
                            </div>
                            <p>{step.description}</p>
                            <div className="workflow-step-input">
                              <strong>Planned input</strong>
                              <span>{step.inputSummary}</span>
                            </div>
                            <div className="workflow-step-dependencies">
                              <GitBranch size={15} aria-hidden="true" />
                              {step.dependencies.length ? (
                                <span>
                                  Depends on{" "}
                                  {step.dependencies
                                    .map((dependencyId) => {
                                      const dependency = plan.steps.find(
                                        (candidate) =>
                                          candidate.stepId === dependencyId,
                                      );
                                      return dependency
                                        ? `Step ${dependency.order}: ${dependency.title}`
                                        : dependencyId;
                                    })
                                    .join(", ")}
                                </span>
                              ) : (
                                <span>No dependencies — starting step</span>
                              )}
                            </div>
                          </article>
                        </li>
                      );
                    })}
                  </ol>
                  <p className="workflow-plan-notice">
                    <AlertCircle size={16} aria-hidden="true" />
                    {execution
                      ? "Execution completed using read-only database queries."
                      : executing
                        ? "Execution is in progress. Transaction records are being read."
                        : executionAttempted
                          ? "Execution did not complete. This plan will not be resubmitted."
                          : "Planned only. No transactions were queried and no actions were executed."}
                  </p>
                  {!execution && !executionAttempted && (
                    <div className="workflow-execution-controls">
                      {!confirmingExecution ? (
                        <button
                          type="button"
                          className="filter-button workflow-execute-button"
                          onClick={requestExecutionConfirmation}
                          disabled={executing}
                        >
                          <Play size={16} />
                          Approve &amp; Execute
                        </button>
                      ) : (
                        <div
                          className="workflow-execution-confirmation"
                          role="alertdialog"
                          aria-labelledby="workflow-execution-confirm-title"
                        >
                          <div className="workflow-execution-confirm-heading">
                            <strong id="workflow-execution-confirm-title">
                              Confirm read-only execution
                            </strong>
                            <button
                              type="button"
                              className="workflow-cancel-button"
                              onClick={() => setConfirmingExecution(false)}
                              aria-label="Cancel execution confirmation"
                            >
                              <X size={16} />
                            </button>
                          </div>
                          <p>
                            This reads synthetic transaction records and saves
                            execution and audit status. It will not change
                            transactions or move money.
                          </p>
                          <div className="workflow-confirmation-actions">
                            <button
                              type="button"
                              className="workflow-secondary-button"
                              onClick={() => setConfirmingExecution(false)}
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              className="filter-button workflow-execute-button"
                              onClick={approveAndExecute}
                              disabled={executing}
                            >
                              {executing ? (
                                <>
                                  <LoaderCircle className="workflow-spinner" size={16} />
                                  Executing...
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 size={16} />
                                  Confirm &amp; Execute
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                  {executing && (
                    <p className="workflow-execution-pending" role="status">
                      Reading transaction records and saving execution status...
                    </p>
                  )}
                  {executionError && (
                    <div className="data-state data-state--error" role="alert">
                      <AlertCircle size={18} />
                      {executionError}
                      <span>
                        This plan will not be resubmitted automatically.
                      </span>
                    </div>
                  )}
                  {execution && (
                    <section
                      className="workflow-execution-result"
                      aria-label="Workflow execution results"
                      aria-live="polite"
                    >
                      <header className="workflow-execution-result-header">
                        <div>
                          <span className="section-kicker">Execution result</span>
                          <h4>Read-only workflow completed</h4>
                        </div>
                        <span className="workflow-execution-completed">
                          COMPLETED
                        </span>
                      </header>
                      <p className="workflow-execution-message">
                        {execution.summary.message}
                      </p>
                      <div className="workflow-execution-metrics">
                        <div>
                          <span>Matching transactions</span>
                          <strong>{execution.summary.totalMatchingTransactions}</strong>
                        </div>
                        <div>
                          <span>Failed transactions</span>
                          <strong>{execution.summary.failedTransactions}</strong>
                        </div>
                        <div>
                          <span>Date range</span>
                          <strong>
                            {dateRangeLabel(execution.summary.dateRangeUsed)}
                          </strong>
                        </div>
                      </div>
                      {execution.summary.gatewayFailureRates.length > 0 && (
                        <div className="workflow-execution-section">
                          <strong>Failure rate by gateway</strong>
                          <ul className="workflow-gateway-results">
                            {execution.summary.gatewayFailureRates.map((gateway) => (
                              <li key={gateway.gateway}>
                                <span>{gateway.gateway}</span>
                                <span>
                                  {gateway.failureRate === null
                                    ? "No transactions"
                                    : `${gateway.failureRate}%`}
                                </span>
                                <small>
                                  {gateway.failedTransactions} failed /{" "}
                                  {gateway.totalTransactions} total
                                </small>
                              </li>
                            ))}
                          </ul>
                          <p className="workflow-execution-footnote">
                            Rates use all transactions for each gateway in the
                            selected date range as the denominator.
                          </p>
                        </div>
                      )}
                      {execution.summary.failureReasonAnalysis && (
                        <div className="workflow-execution-section">
                          <strong>Failure reason counts</strong>
                          {execution.summary.failureReasonAnalysis.groups.length ? (
                            <ul className="workflow-failure-reasons">
                              {execution.summary.failureReasonAnalysis.groups.map(
                                (group, index) => (
                                  <li
                                    key={`${group.failureReason ?? "unrecorded"}-${index}`}
                                  >
                                    <span>
                                      {group.failureReason ?? "Not recorded"}
                                    </span>
                                    <strong>{group.count}</strong>
                                  </li>
                                ),
                              )}
                            </ul>
                          ) : (
                            <p>No failure reasons were recorded.</p>
                          )}
                        </div>
                      )}
                      <ol className="workflow-execution-steps">
                        {execution.steps.map((step) => (
                          <li key={step.stepId}>
                            <CheckCircle2 size={16} aria-hidden="true" />
                            <span>
                              Step {step.order}:{" "}
                              {plan.steps.find(
                                (plannedStep) => plannedStep.stepId === step.stepId,
                              )?.title ?? formatLabel(step.action)}
                            </span>
                            <strong>{step.status}</strong>
                          </li>
                        ))}
                      </ol>
                      <p className="workflow-plan-notice">
                        <AlertCircle size={16} aria-hidden="true" />
                        Execution was read-only. No transaction data was changed
                        and no money was moved.
                      </p>
                    </section>
                  )}
                </section>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}
