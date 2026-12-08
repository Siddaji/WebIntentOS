import appPackage from "../../package.json";
import { useAuth } from "../auth/AuthContext";

export function SettingsPage() {
  const { user } = useAuth();

  if (!user) return null;

  return (
    <div className="settings-page">
      <header className="page-heading">
        <div>
          <span className="eyebrow">Account</span>
          <h1>Settings</h1>
          <p>Review your account details and current sign-in status.</p>
        </div>
      </header>

      <div className="settings-grid">
        <section className="content-panel settings-panel" aria-labelledby="account-details-heading">
          <div className="panel-heading">
            <div>
              <span className="section-kicker">Account information</span>
              <h2 id="account-details-heading">Your account</h2>
            </div>
          </div>
          <dl className="settings-details">
            <div><dt>Name</dt><dd>{user.name}</dd></div>
            <div><dt>Email</dt><dd>{user.email}</dd></div>
            <div><dt>Assigned role</dt><dd><span className={`role-badge role-badge--${user.role.toLowerCase()}`}>{user.role}</span></dd></div>
          </dl>
        </section>

        <section className="content-panel settings-panel" aria-labelledby="security-heading">
          <div className="panel-heading">
            <div>
              <span className="section-kicker">Security</span>
              <h2 id="security-heading">Current session</h2>
            </div>
          </div>
          <div className="settings-session">
            <span className="session-indicator" aria-hidden="true" />
            <div>
              <strong>Signed in</strong>
              <p>The API validates your session and expiry on each protected request. Use Sign out to end this browser session.</p>
            </div>
          </div>
          <p className="settings-note">Password changes are not available in WebIntentOS. Contact your account administrator for credential help.</p>
        </section>

        <section className="content-panel settings-panel settings-app-info" aria-labelledby="application-info-heading">
          <div className="panel-heading">
            <div>
              <span className="section-kicker">Application</span>
              <h2 id="application-info-heading">About WebIntentOS</h2>
            </div>
          </div>
          <dl className="settings-details">
            <div><dt>Product</dt><dd>WebIntentOS</dd></div>
            <div><dt>Version</dt><dd>{appPackage.version}</dd></div>
            <div><dt>Client build</dt><dd>{import.meta.env.MODE}</dd></div>
          </dl>
        </section>
      </div>
    </div>
  );
}
