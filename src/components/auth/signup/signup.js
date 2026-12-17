import { useRef, useState } from 'react';
import { createUserWithEmailAndPassword, signInWithPopup, updateProfile, deleteUser } from 'firebase/auth';
import { doc, getDoc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { auth, db, firebaseConfigured, googleProvider } from '../../../firebase';
import './signup.css';

const USERNAME_RE = /^[A-Za-z0-9_]{3,20}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const FIELD_ORDER = ['username', 'email', 'password', 'confirm'];
const ROLE_OPTIONS = [
  { value: 'admin', title: 'Admin', desc: 'Create and manage an organization and its resources.' },
  { value: 'member', title: 'User', desc: 'Join an organization and access available resources.' },
];

const AUTH_ERRORS = {
  'username-taken': 'That username is already taken.',
  'auth/email-already-in-use': 'An account with this email already exists. Try logging in instead.',
  'auth/invalid-email': 'Enter a valid email address.',
  'auth/weak-password': 'Choose a stronger password.',
  'auth/too-many-requests': 'Too many attempts. Please wait a few minutes.',
  'auth/network-request-failed': 'Network error. Check your connection.',
  'auth/account-exists-with-different-credential': 'An account already exists with this email using another sign-in method.',
  'auth/popup-closed-by-user': 'The Google sign-in window was closed.',
  'auth/popup-blocked': 'Your browser blocked the Google sign-in window.',
  'auth/unauthorized-domain': 'This website domain is not authorized in Firebase.',
  'auth/operation-not-allowed': 'This sign-in method is not enabled in Firebase.',
};

const getErrorMsg = (err) => (err && AUTH_ERRORS[err.code]) || err?.message || 'Something went wrong. Please try again.';
const validateUsername = (v) => (!v.trim() ? 'Username is required.' : USERNAME_RE.test(v.trim()) ? '' : 'Use 3–20 letters, numbers, or underscores.');
const validateEmail = (v) => (!v.trim() ? 'Email is required.' : EMAIL_RE.test(v.trim()) ? '' : 'Enter a valid email address.');
const validateConfirm = (pw, confirm) => (!confirm ? 'Please confirm your password.' : pw !== confirm ? 'Passwords do not match.' : '');
const validatePassword = (v) => {
  if (!v) return 'Password is required.';
  if (v.length < 8) return 'Password must be at least 8 characters.';
  if (v.length > 128) return 'Password must be 128 characters or fewer.';
  return /[A-Za-z]/.test(v) && /[0-9]/.test(v) ? '' : 'Include at least one letter and one number.';
};
const validateAll = (v) => ({ username: validateUsername(v.username), email: validateEmail(v.email), password: validatePassword(v.password), confirm: validateConfirm(v.password, v.confirm) });

const getStrength = (pw) => {
  if (!pw) return null;
  const score = Number(pw.length >= 8) + Number(pw.length >= 12) + Number(/[A-Za-z]/.test(pw) && /[0-9]/.test(pw)) + Number(/[^A-Za-z0-9]/.test(pw));
  return score <= 1 ? { label: 'Weak', level: 'weak' } : score === 2 ? { label: 'Okay', level: 'okay' } : { label: 'Strong', level: 'strong' };
};

async function saveUserProfile(user, username, onboardingIntent) {
  const usernameLower = username.toLowerCase();
  const userRef = doc(db, 'users', user.uid);
  const usernameRef = doc(db, 'usernames', usernameLower);
  await runTransaction(db, async (tx) => {
    const [userSnap, usernameSnap] = await Promise.all([tx.get(userRef), tx.get(usernameRef)]);
    if (userSnap.exists()) return;
    if (usernameSnap.exists()) throw Object.assign(new Error('Username taken'), { code: 'username-taken' });
    tx.set(usernameRef, { uid: user.uid, createdAt: serverTimestamp() });
    tx.set(userRef, { uid: user.uid, username, usernameLower, email: user.email || '', displayName: user.displayName || username, photoURL: user.photoURL || '', onboardingIntent, createdAt: serverTimestamp() });
  });
}

async function registerWithEmail({ username, email, password, onboardingIntent }) {
  const { user } = await createUserWithEmailAndPassword(auth, email, password);
  try { await updateProfile(user, { displayName: username }); await saveUserProfile(user, username, onboardingIntent); return onboardingIntent; }
  catch (err) { await deleteUser(user).catch(() => {}); throw err; }
}

async function signUpWithGoogle(onboardingIntent) {
  const { user } = await signInWithPopup(auth, googleProvider);
  const userSnap = await getDoc(doc(db, 'users', user.uid));
  if (userSnap.exists()) return userSnap.data().onboardingIntent || 'member';
  const base = (user.displayName || 'user').replace(/[^A-Za-z0-9_]/g, '').slice(0, 15) || 'user';
  for (let i = 0; i <= 20; i++) {
    try { await saveUserProfile(user, i === 0 ? base : `${base}${i}`, onboardingIntent); return onboardingIntent; }
    catch (err) { if (err?.code !== 'username-taken') throw err; }
  }
  throw new Error('Could not generate a unique username. Please try again.');
}

export default function Signup() {
  const [values, setValues] = useState({ username: '', email: '', password: '', confirm: '' });
  const [onboardingIntent, setOnboardingIntent] = useState('member');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState({ type: null, message: '' });
  const [busy, setBusy] = useState(false);

  const refs = { username: useRef(null), email: useRef(null), password: useRef(null), confirm: useRef(null) };
  const focus = (key) => refs[key]?.current?.focus();
  const onChange = (key) => (e) => { setValues((v) => ({ ...v, [key]: e.target.value })); setErrors((p) => (p[key] ? { ...p, [key]: '' } : p)); };

  const handleErr = (err) => {
    if (err?.code === 'username-taken') { setErrors((p) => ({ ...p, username: getErrorMsg(err) })); return focus('username'); }
    setStatus({ type: 'error', message: getErrorMsg(err) });
  };

  const runAuth = async (fn) => {
    if (busy) return;
    setStatus({ type: null, message: '' });
    if (!firebaseConfigured) {
      setStatus({ type: 'error', message: 'Sign-up is unavailable until Firebase is configured.' });
      return;
    }
    setBusy(true);
    try {
      const role = await fn();
      setStatus({ type: 'info', message: `Your ${role === 'admin' ? 'Admin' : 'User'} account has been created successfully!` });
      window.setTimeout(() => window.location.assign(role === 'admin' ? '/admin/dashboard' : '/user/dashboard'), 1000);
    } catch (err) { handleErr(err); }
    finally { setBusy(false); }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const next = validateAll(values);
    setErrors(next);
    const bad = FIELD_ORDER.find((k) => next[k]);
    if (bad) return focus(bad);
    await runAuth(() => registerWithEmail({ username: values.username.trim(), email: values.email.trim(), password: values.password, onboardingIntent }));
  };

  const handleGoogle = () => runAuth(() => signUpWithGoogle(onboardingIntent));

  const renderField = (key, label, props, extra) => (
    <>
      <label htmlFor={`su-${key}`}>{label}</label>
      <input id={`su-${key}`} ref={refs[key]} value={values[key]} onChange={onChange(key)} disabled={busy} aria-invalid={Boolean(errors[key])} aria-describedby={errors[key] ? `su-${key}-err` : undefined} {...props} />
      {extra}
      {errors[key] && <p className="field-error" id={`su-${key}-err`}>{errors[key]}</p>}
    </>
  );

  const strength = getStrength(values.password);
  const passType = showPassword ? 'text' : 'password';

  return (
    <div className="signup">
      <aside className="signup-side">
        <p className="signup-brand">CompassOrbit</p>
        <p className="signup-side-title" id="role-heading">How would you like to use CompassOrbit?</p>
        <div className="role-options" role="radiogroup" aria-labelledby="role-heading">
          {ROLE_OPTIONS.map((opt) => (
            <label key={opt.value} className={`role-option ${onboardingIntent === opt.value ? 'selected' : ''}`}>
              <input type="radio" name="onboardingIntent" value={opt.value} checked={onboardingIntent === opt.value} onChange={() => setOnboardingIntent(opt.value)} disabled={busy} />
              <span><strong>{opt.title}</strong><small>{opt.desc}</small></span>
            </label>
          ))}
        </div>
      </aside>

      <section className="signup-main">
        <h2>Create Your CompassOrbit Account</h2>
        <form onSubmit={handleSubmit} noValidate>
          {renderField('username', 'Username', { type: 'text', autoComplete: 'username', placeholder: 'Username', maxLength: 20, autoCapitalize: 'none' })}
          {renderField('email', 'Email', { type: 'email', autoComplete: 'email', inputMode: 'email', autoCapitalize: 'none', placeholder: 'you@example.com' })}
          {renderField('password', 'Password', { type: passType, autoComplete: 'new-password', placeholder: 'At least 8 Characters', maxLength: 128 }, strength && <p className={`strength strength-${strength.level}`} aria-live="polite">Strength: {strength.label}</p>)}
          {renderField('confirm', 'Confirm password', { type: passType, autoComplete: 'new-password', placeholder: 'Repeat Password', maxLength: 128 })}
          <button type="button" className="link-btn show-pw" onClick={() => setShowPassword((s) => !s)} aria-pressed={showPassword}>{showPassword ? 'Hide Passwords' : 'Show Passwords'}</button>
          {status.type === 'error' && <p className="form-error" role="alert">{status.message}</p>}
          {status.type === 'info' && <p className="form-info" role="status">{status.message}</p>}
          <button type="submit" disabled={busy}>{busy ? 'Please wait…' : 'Create Account'}</button>
          <div className="divider"><span>or</span></div>
          <button type="button" className="google-btn" onClick={handleGoogle} disabled={busy}>{busy ? 'Please wait…' : 'Continue with Google'}</button>
        </form>
        <p className="alt-link">Already have an Account? <a href="/login">Log In</a></p>
      </section>
    </div>
  );
}