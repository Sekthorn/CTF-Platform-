import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import apiClient from '@/services/api';
import { ArrowRight, Eye, EyeOff, LockKeyhole } from 'lucide-react';
import { AuthPageLayout } from './AuthPageLayout';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();

  // Form State
  const [identifier, setIdentifier] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [rememberMe, setRememberMe] = useState<boolean>(true);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);
  const [capsLockActive, setCapsLockActive] = useState<boolean>(false);
  const [setupRequired, setSetupRequired] = useState<boolean>(false);

  // Check registration success redirect or session expiry
  useEffect(() => {
    const searchParams = new URLSearchParams(location.search);
    if (searchParams.get('expired')) {
      setErrorMessage('Your session has expired. Please sign in to generate a new session.');
    }

    if (location.state?.registered && location.state?.message) {
      setSuccessNotice(location.state.message);
      if (location.state?.identifier) {
        setIdentifier(location.state.identifier);
      }
    }
  }, [location.state, location.search]);

  // Check setup status on load
  useEffect(() => {
    const checkSetup = async () => {
      try {
        const res = await apiClient.get('/auth/setup-status');
        if (res.data?.isSetupRequired) {
          setSetupRequired(true);
        }
      } catch (e) {
        console.warn('Failed to check setup status:', e);
      }
    };
    checkSetup();
  }, []);

  // CapsLock Detection
  const handleKeyUp = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.getModifierState && e.getModifierState('CapsLock')) {
      setCapsLockActive(true);
    } else {
      setCapsLockActive(false);
    }
  };

  // Form Submit Handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!identifier.trim()) {
      setErrorMessage('Enter your username or email.');
      return;
    }
    if (!password) {
      setErrorMessage('Enter your password.');
      return;
    }

    setIsLoading(true);

    try {
      await login(identifier, password, rememberMe);
      const from = (location.state as any)?.from?.pathname || '/challenges';
      navigate(from, { replace: true });
    } catch (err: any) {
      console.error('Login error:', err);
      const msg = err.message || '';
      if (
        msg.includes('Network') ||
        msg.includes('ECONNREFUSED') ||
        msg.includes('Failed to fetch') ||
        err.code === 'ERR_NETWORK'
      ) {
        setErrorMessage('Cannot reach backend server. Please verify backend is running on port 3000.');
      } else if (msg.includes('suspended')) {
        setErrorMessage('That account has been suspended. Please contact platform management.');
      } else if (
        msg.toLowerCase().includes('database') ||
        msg.includes("Can't reach database") ||
        msg.includes('500') ||
        msg.toLowerCase().includes('internal server error')
      ) {
        setErrorMessage('Cannot connect to database. Please make sure Docker Desktop (MySQL) is running.');
      } else {
        setErrorMessage(msg || 'That username and password don’t match. Attempts are logged and reviewed.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthPageLayout headline="Find the flag." accentLine="Before they do.">
      <section className="auth-sheet" aria-labelledby="signin-heading">
        <header className="auth-form-heading">
          <h1 id="signin-heading">Sign in</h1>
          <p>Access your WebSec CTF account.</p>
        </header>

        {errorMessage && (
          <p className="auth-notice auth-notice-error" role="alert">{errorMessage}</p>
        )}
        {successNotice && (
          <p className="auth-notice" role="status">{successNotice}</p>
        )}
        {setupRequired && (
          <p className="auth-notice">
            Initial administrator setup has not been run.{' '}
            <Link to="/admin/setup">Run initial setup</Link>
          </p>
        )}

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <div className="auth-field">
            <label htmlFor="user">Username or email</label>
            <input
              type="text"
              id="user"
              name="user"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="you@websec.ctf"
              required
            />
          </div>

          <div className="auth-field">
            <div className="auth-field-heading">
              <label htmlFor="pw">Password</label>
              <Link to="/forgot-password">Forgot password?</Link>
            </div>
            <div className="auth-password">
              <input
                type={showPassword ? 'text' : 'password'}
                id="pw"
                name="pw"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyUp={handleKeyUp}
                onBlur={() => setCapsLockActive(false)}
                autoComplete="current-password"
                aria-describedby={capsLockActive ? 'auth-caps-lock' : undefined}
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="auth-password-toggle"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-controls="pw"
              >
                {showPassword ? <EyeOff aria-hidden="true" size={18} /> : <Eye aria-hidden="true" size={18} />}
              </button>
            </div>
            {capsLockActive && (
              <p className="auth-caps-lock" id="auth-caps-lock" role="status">Caps Lock is on.</p>
            )}
          </div>

          <label className="auth-remember">
            <input
              type="checkbox"
              id="remember"
              name="remember"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
            />
            Keep me signed in on this device
          </label>

          <button className="auth-submit" id="submit" type="submit" disabled={isLoading}>
            {isLoading ? 'Signing in...' : 'Sign in'}
            {!isLoading && <ArrowRight aria-hidden="true" size={18} />}
          </button>
        </form>

        <nav className="auth-switch" aria-label="Alternative entry paths">
          New operator? <Link to="/register">Register here</Link>
        </nav>

        <div className="auth-security-note">
          <LockKeyhole aria-hidden="true" size={16} />
          <p>All sign-ins are logged and reviewed. Five failed attempts lock the account for 15 minutes.</p>
        </div>
      </section>
    </AuthPageLayout>
  );
};

export default LoginPage;
