import { useRef, useState } from 'react';
import './login.css';

const wait = () => new Promise((resolve) => setTimeout(resolve, 600));
async function loginWithEmail(email, password) { await wait(); }
async function loginWithGoogle() { await wait(); }
async function sendPasswordReset(email) { await wait(); }
const BACKEND_NOTE = ' (Firebase is not connected yet.)';

function friendlyError(err) {
  switch (err && err.code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password.';
    case 'auth/user-disabled': return 'This account has been disabled.';
    case 'auth/too-many-requests': return 'Too many attempts. Please wait a few minutes and try again.';
    case 'auth/network-request-failed': return 'Network error. Check your connection and try again.';
    default: return 'Something went wrong. Please try again.';
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const validateEmail = (v) => {
  if (!v.trim()) return 'Email is required.';
  if (!EMAIL_RE.test(v.trim())) return 'Enter a valid email address.';
  return '';
};

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const emailRef = useRef(null);
  const passRef = useRef(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setFormError(''); setInfo('');

    const next = { email: validateEmail(email), password: password ? '' : 'Password is required.' };
    setErrors(next);
    if (next.email) return emailRef.current && emailRef.current.focus();
    if (next.password) return passRef.current && passRef.current.focus();

    setBusy(true);
    try {
      await loginWithEmail(email.trim(), password);
      setInfo('Login details look good.' + BACKEND_NOTE);
    } catch (err) {
      setFormError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    if (busy) return;
    setFormError(''); setInfo(''); setBusy(true);
    try {
      await loginWithGoogle();
      setInfo('Google sign-in clicked.' + BACKEND_NOTE);
    } catch (err) {
      setFormError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async () => {
    if (busy) return;
    setFormError(''); setInfo('');
    const msg = validateEmail(email);
    if (msg) {
      setErrors({ email: msg });
      return emailRef.current && emailRef.current.focus();
    }
    setBusy(true);
    try {
      await sendPasswordReset(email.trim());
      setInfo('If an account exists for that email, a reset link is on its way.' + BACKEND_NOTE);
      setErrors({});
    } catch (err) {
      if (err && (err.code === 'auth/too-many-requests' || err.code === 'auth/network-request-failed')) {
        setFormError(friendlyError(err));
      } else {
        setInfo('If an account exists for that email, a reset link is on its way.' + BACKEND_NOTE);
        setErrors({});
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login">
      <h2>Login</h2>
      <form onSubmit={handleSubmit} noValidate>
        <label htmlFor="login-email">Email</label>
        <input
          id="login-email" ref={emailRef} type="email" autoComplete="email" inputMode="email"
          autoCapitalize="none" placeholder="you@example.com" value={email} disabled={busy}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={!!errors.email} aria-describedby={errors.email ? 'login-email-err' : undefined}
        />
        {errors.email && <p className="field-error" id="login-email-err">{errors.email}</p>}

        <label htmlFor="login-password">Password</label>
        <div className="password-wrap">
          <input
            id="login-password" ref={passRef} type={showPassword ? 'text' : 'password'}
            autoComplete="current-password" placeholder="Password" value={password} disabled={busy}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={!!errors.password} aria-describedby={errors.password ? 'login-pass-err' : undefined}
          />
          <button type="button" className="toggle-btn" onClick={() => setShowPassword((s) => !s)}
            aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword}>
            {showPassword ? 'Hide' : 'Show'}
          </button>
        </div>
        {errors.password && <p className="field-error" id="login-pass-err">{errors.password}</p>}

        {formError && <p className="form-error" role="alert">{formError}</p>}
        {info && <p className="form-info" role="status">{info}</p>}

        <button type="submit" disabled={busy}>{busy ? 'Please wait…' : 'Login'}</button>

        <div className="divider"><span>or</span></div>

        <button type="button" className="google-btn" onClick={handleGoogle} disabled={busy}>
          Continue with Google
        </button>
        <button type="button" className="link-btn" onClick={handleReset} disabled={busy}>
          Forgot Password?
        </button>
      </form>
      <p className="alt-link">New Here? <a href="/signup">Create an Account</a></p>
    </div>
  );
};

export default Login;