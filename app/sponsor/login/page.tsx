import Image from "next/image";

export const metadata = { robots: { index: false, follow: false } };

export default function SponsorLoginPage() {
  return (
    <div className="admin-login-container">
      <div className="admin-login-shell">
        <section className="admin-login-showcase">
          <span className="portal-kicker">Partner workspace</span>
          <h1>Your DevBcn sponsor workspace.</h1>
          <p>Update your company profile, upload your logo and manage job offers for your edition.</p>

          <div className="portal-metrics" aria-hidden="true">
            <div className="portal-metric">
              <strong>Magic link</strong>
              <span>Passwordless entry</span>
            </div>
            <div className="portal-metric">
              <strong>Profile</strong>
              <span>Company details and branding</span>
            </div>
            <div className="portal-metric">
              <strong>Hiring</strong>
              <span>Job offers by edition</span>
            </div>
          </div>
        </section>

        <div className="admin-login-card admin-login-card--sponsor">
          <div className="admin-login-header">
            <span className="portal-badge">Sponsor access</span>
            <Image src="/assets/img/logo/logo.png" alt="DevBcn Logo" className="login-logo" width={160} height={54} />
            <h2>Access by invitation</h2>
            <p>Open the magic link sent by the DevBcn team to your registered email address. If you need a new link, contact your DevBcn organizer.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
