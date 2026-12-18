import { useRef, useState } from 'react';
import { signInWithEmailAndPassword, signInWithPopup, sendPasswordResetEmail } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db, firebaseConfigured, googleProvider } from '../../../firebase';
import './login.css';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const HIGHLIGHTS = [
  'Browse and request resources',
  'Keep track of your reservations',
  'Manage inventory, people, and schedules',
];

const AUTH_ERRORS = {
  'auth/invalid-credential': 'Incorrect email or password.',
  'auth/wrong-password': 'Incorrect email or password.',
  'auth/user-not-found': 'Incorrect email or password.',
  'auth/user-disabled': 'This account has been disabled.',
  'auth/too-many-requests': 'Too many attempts. Please wait a few minutes and try again.',
  'auth/network-request-failed': 'Network error. Check your connection and try again.',
  'auth/popup-closed-by-user': 'Google sign-in was cancelled.',
  'auth/popup-blocked': 'Your browser blocked the Google sign-in popup.',
  'auth/unauthorized-domain': 'This domain is not authorized in Firebase.',
};

const getAuthError = (err) => (err && AUTH_ERRORS[err.code]) || err?.message || 'Something went wrong. Please try again.';
const validateEmail = (v) => (!v.trim() ? 'Email is required.' : EMAIL_RE.test(v.trim()) ? '' : 'Enter a valid email address.');
const validateLogin = ({ email, password }) => ({ email: validateEmail(email), password: password ? '' : 'Password is required.' });
const FieldError = ({ id, message }) => (message ? <p className="field-error" id={id}>{message}</p> : null);

async function getDashboardPath(user) {
  const userSnap = await getDoc(doc(db, 'users', user.uid));
  if (!userSnap.exists()) throw new Error('Your account profile could not be found. Please contact support.');
  return userSnap.data().onboardingIntent === 'admin' ? '/admin/dashboard' : '/user/dashboard';
}

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState({ type: null, message: '' });
  const [busy, setBusy] = useState(false);

  const emailRef = useRef(null);
  const passRef = useRef(null);
  const clearError = (field) => setErrors((prev) => (prev[field] ? { ...prev, [field]: '' } : prev));

  const runAuth = async (fn, onSuccess) => {
    if (busy) return;
    setStatus({ type: null, message: '' });
    if (!firebaseConfigured) {
      setStatus({ type: 'error', message: 'Sign-in is unavailable until Firebase is configured.' });
      return;
    }
    setBusy(true);
    try { await onSuccess(await fn()); }
    catch (err) { setStatus({ type: 'error', message: getAuthError(err) }); }
    finally { setBusy(false); }
  };

  const handleLogin = (fn) => runAuth(fn, async (cred) => {
    const destination = await getDashboardPath(cred.user);
    setStatus({ type: 'info', message: 'Successfully signed in! Redirecting...' });
    window.location.assign(destination);
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const next = validateLogin({ email, password });
    setErrors(next);
    if (next.email) return emailRef.current?.focus();
    if (next.password) return passRef.current?.focus();
    await handleLogin(() => signInWithEmailAndPassword(auth, email.trim(), password));
  };

  const handleGoogle = () => handleLogin(() => signInWithPopup(auth, googleProvider));

  const handleReset = async () => {
    if (busy) return;
    const msg = validateEmail(email);
    if (msg) { setErrors((prev) => ({ ...prev, email: msg })); return emailRef.current?.focus(); }
    await runAuth(() => sendPasswordResetEmail(auth, email.trim()), () => {
      setStatus({ type: 'info', message: 'If an account exists for that email, a reset link is on its way.' });
      setErrors({});
    });
  };

  return (
    <div className="login">
      <aside className="login-side">
        <p className="login-brand">CompassOrbit</p>
        <p className="login-side-title">Welcome back</p>
        <p className="login-side-text">Log in to manage your organization’s resources, or to browse, request, and reserve what you need.</p>
        <ul className="login-points">
          {HIGHLIGHTS.map((item) => <li key={item}>{item}</li>)}
        </ul>
      </aside>

      <section className="login-main">
        <h2>Log In to Your CompassOrbit Account</h2>
        <form onSubmit={handleSubmit} noValidate>
          <label htmlFor="login-email">Email</label>
          <input id="login-email" ref={emailRef} type="email" autoComplete="email" inputMode="email" autoCapitalize="none" placeholder="you@example.com" value={email} disabled={busy} onChange={(e) => { setEmail(e.target.value); clearError('email'); }} aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? 'login-email-err' : undefined} />
          <FieldError id="login-email-err" message={errors.email} />

          <label htmlFor="login-password">Password</label>
          <div className="password-wrap">
            <input id="login-password" ref={passRef} type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="Password" value={password} disabled={busy} onChange={(e) => { setPassword(e.target.value); clearError('password'); }} aria-invalid={Boolean(errors.password)} aria-describedby={errors.password ? 'login-pass-err' : undefined} />
            <button type="button" className="toggle-btn" onClick={() => setShowPassword((s) => !s)} aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword}>{showPassword ? 'Hide' : 'Show'}</button>
          </div>
          <FieldError id="login-pass-err" message={errors.password} />

          {status.type === 'error' && <p className="form-error" role="alert">{status.message}</p>}
          {status.type === 'info' && <p className="form-info" role="status">{status.message}</p>}

          <button type="submit" disabled={busy}>{busy ? 'Please wait…' : 'Login'}</button>
          <div className="divider"><span>or</span></div>
          <button type="button" className="google-btn" onClick={handleGoogle} disabled={busy}>Continue with Google</button>
          <button type="button" className="link-btn" onClick={handleReset} disabled={busy}>Forgot Password?</button>
        </form>
        <p className="alt-link">New Here? <a href="/signup">Create an Account</a></p>
      </section>
    </div>
  );
}