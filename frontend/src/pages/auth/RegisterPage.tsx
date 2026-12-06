import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import apiClient from '@/services/api';
import { ArrowRight, Check, Circle, Eye, EyeOff, UserRound } from 'lucide-react';
import { DEFAULT_AVATAR } from '@/data/avatars';
import { AuthPageLayout } from './AuthPageLayout';

export const RegisterPage: React.FC = () => {
  const navigate = useNavigate();

  // Form State
  const [username, setUsername] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Real-time password validations
  const hasValidLength = password.length >= 8 && password.length <= 100;
  const hasLetter = /[a-zA-Z]/.test(password);
  const hasNumber = /\d/.test(password);
  const passwordsMatch = password.length > 0 && password === confirmPassword;
  const isUsernameValid = /^[a-zA-Z0-9_]{3,30}$/.test(username);
  const isEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    // Front-end Validations
    if (!username.trim()) {
      setErrorMessage('Username is required.');
      return;
    }
    if (!isUsernameValid) {
      setErrorMessage('Username must be 3–30 characters and only contain letters, numbers, and underscores.');
      return;
    }
    if (!email.trim() || !isEmailValid) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }
    if (!hasValidLength) {
      setErrorMessage('Password must be between 8 and 100 characters long.');
      return;
    }
    if (!hasLetter || !hasNumber) {
      setErrorMessage('Password must contain at least one letter and one number.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }

    setIsLoading(true);

    try {
      const response = await apiClient.post('/auth/register', {
        username: username.trim(),
        email: email.trim().toLowerCase(),
        password,
        avatarUrl: DEFAULT_AVATAR,
      });

      const message =
        response.data?.message ||
        'Registration successful! Redirecting to login...';

      setSuccessMessage(message);

      // Redirect to login after 1.5 seconds with prefilled identifier
      setTimeout(() => {
        navigate('/login', {
          state: {
            registered: true,
            identifier: username.trim(),
            message: 'Registration successful! Please sign in with your credentials.',
          },
        });
      }, 1500);
    } catch (err: any) {
      const message = err.response?.data?.message;
      const errorText =
        (Array.isArray(message) ? message.join(', ') : message) ||
        err.message ||
        'Registration failed. Please check your details and try again.';
      setErrorMessage(errorText);
      setIsLoading(false);
    }
  };

  const passwordRequirements = [
    { label: '8 to 100 characters', met: hasValidLength },
    { label: 'At least one letter', met: hasLetter },
    { label: 'At least one number', met: hasNumber },
    { label: 'Passwords match', met: passwordsMatch },
  ];

  return (
    <AuthPageLayout headline="Solve challenges." accentLine="Study the defenses.">
      <section className="auth-sheet" aria-labelledby="register-heading">
        <header className="auth-form-heading">
          <h1 id="register-heading">Create a player account</h1>
          <p>Sign up to solve challenges and track your progress.</p>
        </header>

        {errorMessage && <p className="auth-notice auth-notice-error" role="alert">{errorMessage}</p>}
        {successMessage && <p className="auth-notice" role="status">{successMessage}</p>}

        <form className="auth-form register-form" onSubmit={handleSubmit} noValidate>
          <div className="auth-field">
            <label htmlFor="reg-username">Username</label>
            <input
              type="text"
              id="reg-username"
              name="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="e.g. shadow_hacker"
              aria-describedby="register-username-hint"
              required
            />
            <p className="register-field-hint" id="register-username-hint">
              3 to 30 characters. Use letters, numbers, and underscores.
            </p>
          </div>

          <div className="auth-field">
            <label htmlFor="reg-email">Email address</label>
            <input
              type="email"
              id="reg-email"
              name="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="you@example.com"
              required
            />
          </div>

          <div className="auth-field">
            <label htmlFor="reg-pw">Password</label>
            <div className="auth-password">
              <input
                type={showPassword ? 'text' : 'password'}
                id="reg-pw"
                name="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="new-password"
                aria-describedby="register-password-rules"
                required
              />
              <button
                type="button"
                className="auth-password-toggle"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-controls="reg-pw"
              >
                {showPassword ? <EyeOff aria-hidden="true" size={18} /> : <Eye aria-hidden="true" size={18} />}
              </button>
            </div>
          </div>

          <div className="auth-field">
            <label htmlFor="reg-pw-confirm">Confirm password</label>
            <div className="auth-password">
              <input
                type={showConfirmPassword ? 'text' : 'password'}
                id="reg-pw-confirm"
                name="confirmPassword"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                autoComplete="new-password"
                required
              />
              <button
                type="button"
                className="auth-password-toggle"
                onClick={() => setShowConfirmPassword((visible) => !visible)}
                aria-label={showConfirmPassword ? 'Hide confirmation password' : 'Show confirmation password'}
                aria-controls="reg-pw-confirm"
              >
                {showConfirmPassword ? <EyeOff aria-hidden="true" size={18} /> : <Eye aria-hidden="true" size={18} />}
              </button>
            </div>
          </div>

          <ul className="register-requirements" id="register-password-rules" aria-label="Password requirements">
            {passwordRequirements.map(({ label, met }) => (
              <li key={label} data-met={met}>
                {met ? <Check aria-hidden="true" size={14} /> : <Circle aria-hidden="true" size={12} />}
                {label}
                <span className="sr-only">{met ? ' (met)' : ' (not met)'}</span>
              </li>
            ))}
          </ul>
          <p className="sr-only" role="status">
            {passwordRequirements.filter(({ met }) => met).length} of 4 password requirements met.
          </p>

          <button className="auth-submit" id="submit" type="submit" disabled={isLoading}>
            {isLoading ? 'Creating account...' : 'Create account'}
            {!isLoading && <ArrowRight aria-hidden="true" size={18} />}
          </button>
        </form>

        <nav className="auth-switch" aria-label="Alternative entry paths">
          Already have an account? <Link to="/login">Sign in</Link>
        </nav>

        <div className="auth-security-note">
          <UserRound aria-hidden="true" size={16} />
          <p>Public registration creates a player account. Administrator access is managed separately.</p>
        </div>
      </section>
    </AuthPageLayout>
  );
};

export default RegisterPage;
