import { useEffect, useId, useState, type PropsWithChildren } from 'react';
import { Link } from 'react-router-dom';
import './authPage.css';

type AuthPageLayoutProps = PropsWithChildren<{
  headline: string;
  accentLine: string;
}>;

function AuthMasthead() {
  const [secondsLeft, setSecondsLeft] = useState(6 * 3600 + 42 * 60 + 8);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setSecondsLeft((seconds) => Math.max(0, seconds - 1));
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  const hours = Math.floor(secondsLeft / 3600);
  const minutes = Math.floor((secondsLeft % 3600) / 60);
  const clockTime = [hours, minutes, secondsLeft % 60]
    .map((part) => String(part).padStart(2, '0'))
    .join(':');

  return (
    <header className="auth-masthead">
      <Link to="/" className="auth-wordmark" aria-label="WebSec CTF home">
        <img src="/websec-mark.svg" width="40" height="40" alt="" />
        <span>websec<span className="auth-brand-domain">.ctf</span></span>
      </Link>
      <div className="auth-event" role="group" aria-label="Event status">
        <span className="auth-live"><span aria-hidden="true" />Live</span>
        <div className="auth-clock">
          <span>Time left</span>
          <span>{clockTime}</span>
        </div>
      </div>
    </header>
  );
}

export function AuthPageLayout({ headline, accentLine, children }: AuthPageLayoutProps) {
  const overviewId = useId();

  return (
    <div className="auth-page">
      <AuthMasthead />
      <main className="auth-shell">
        <aside className="auth-overview" aria-labelledby={overviewId}>
          <div>
            <p className="auth-overview-label">Web security training</p>
            <h2 id={overviewId}>{headline}<span>{accentLine}</span></h2>
          </div>
          <div className="auth-diagram" aria-hidden="true">
            <div className="auth-diagram-corners" />
            <div className="auth-diagram-platform" />
            <img src="/websec-mark.svg" width="220" height="220" alt="" />
          </div>
        </aside>
        {children}
      </main>
    </div>
  );
}
