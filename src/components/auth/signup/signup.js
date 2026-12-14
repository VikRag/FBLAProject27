import { useRef, useState } from 'react';
import './signup.css';

const wait = () => new Promise((resolve) => setTimeout(resolve, 700));
async function registerWithEmail({ username, email, password, orgCode }) { await wait(); }
async function signUpWithGoogle({ orgCode }) { await wait(); }
const BACKEND_NOTE = ' (Firebase is not connected yet.)';

function friendlyError(err) {
  switch (err && err.code) {
    case 'username-taken': return 'That username is already taken.';
    case 'org-not-found': return 'That organization code was not found.';
    case 'auth/email-already-in-use': return 'An account with this email already exists. Try logging in instead.';
    case 'auth/invalid-email': return 'Enter a valid email address.';
    case 'auth/weak-password': return 'Choose a stronger password (8+ characters, letters and numbers).';
    case 'auth/too-many-requests': return 'Too many attempts. Please wait a few minutes and try again.';
    case 'auth/network-request-failed': return 'Network error. Check your connection and try again.';
    case 'auth/account-exists-with-different-credential': return 'An account already exists with this email using a different sign-in method.';
    default: return 'Something went wrong. Please try again.';
  }
}

/* ---- validation ---- */
const USERNAME_RE = /^[A-Za-z0-9_]{3,20}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const ORG_CODE_RE = /^[A-Za-z0-9]{10,40}$/; // also blocks "/" characters

const validateUsername = (v) => {
  if (!v.trim()) return 'Username is required.';
  if (!USERNAME_RE.test(v.trim())) return 'Use 3–20 letters, numbers, or underscores.';
  return '';
};
const validateEmail = (v) => {
  if (!v.trim()) return 'Email is required.';
  if (!EMAIL_RE.test(v.trim())) return 'Enter a valid email address.';
  return '';
};
const validatePassword = (v) => {
  if (!v) return 'Password is required.';
  if (v.length < 8) return 'Password must be at least 8 characters.';
  if (v.length > 128) return 'Password must be 128 characters or fewer.';
  if (!/[A-Za-z]/.test(v) || !/[0-9]/.test(v)) return 'Include at least one letter and one number.';
  return '';
};
const validateConfirm = (pw, confirm) => {
  if (!confirm) return 'Please confirm your password.';
  if (pw !== confirm) return 'Passwords do not match.';
  return '';
};
const validateOrgCode = (v) => {
  if (!v.trim()) return ''; // optional
  if (!ORG_CODE_RE.test(v.trim())) return 'That organization code looks invalid.';
  return '';
};

function passwordStrength(pw) {
  if (!pw) return null;
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[A-Za-z]/.test(pw) && /[0-9]/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  if (score <= 1) return { label: 'Weak', level: 'weak' };
  if (score === 2) return { label: 'Okay', level: 'okay' };
  return { label: 'Strong', level: 'strong' };
}

const FIELD_ORDER = ['username', 'email', 'password', 'confirm', 'orgCode'];

const Signup = () => {
  const [values, setValues] = useState({ username: '', email: '', password: '', confirm: '', orgCode: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const refs = {
    username: useRef(null), email: useRef(null), password: useRef(null),
    confirm: useRef(null), orgCode: useRef(null),
  };

  const set = (key) => (e) => setValues((v) => ({ ...v, [key]: e.target.value }));
  const focus = (key) => refs[key].current && refs[key].current.focus();

  const validateAll = () => ({
    username: validateUsername(values.username),
    email: validateEmail(values.email),
    password: validatePassword(values.password),
    confirm: validateConfirm(values.password, values.confirm),
    orgCode: validateOrgCode(values.orgCode),
  });

  const showServerError = (err) => {
    if (err && err.code === 'username-taken') { setErrors((p) => ({ ...p, username: friendlyError(err) })); focus('username'); }
    else if (err && err.code === 'org-not-found') { setErrors((p) => ({ ...p, orgCode: friendlyError(err) })); focus('orgCode'); }
    else setFormError(friendlyError(err));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (busy) return; 
    setFormError(''); setInfo('');

    const next = validateAll();
    setErrors(next);
    const firstBad = FIELD_ORDER.find((k) => next[k]);
    if (firstBad) return focus(firstBad);

    setBusy(true);
    try {
      await registerWithEmail({
        username: values.username.trim(), email: values.email.trim(),
        password: values.password, orgCode: values.orgCode.trim(),
      });
      setInfo('Your details look good.' + BACKEND_NOTE);
    } catch (err) {
      showServerError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    if (busy) return;
    const orgMsg = validateOrgCode(values.orgCode);
    if (orgMsg) { setErrors({ orgCode: orgMsg }); return focus('orgCode'); }
    setFormError(''); setInfo(''); setBusy(true);
    try {
      await signUpWithGoogle({ orgCode: values.orgCode.trim() });
      setInfo('Google sign-up clicked.' + BACKEND_NOTE);
    } catch (err) {
      showServerError(err);
    } finally {
      setBusy(false);
    }
  };

  const renderField = (key, label, props, extra) => (
    <>
      <label htmlFor={`su-${key}`}>{label}</label>
      <input
        id={`su-${key}`} ref={refs[key]} value={values[key]} onChange={set(key)} disabled={busy}
        aria-invalid={!!errors[key]} aria-describedby={errors[key] ? `su-${key}-err` : undefined}
        {...props}
      />
      {extra}
      {errors[key] && <p className="field-error" id={`su-${key}-err`}>{errors[key]}</p>}
    </>
  );

  const strength = passwordStrength(values.password);
  const passType = showPassword ? 'text' : 'password';

  return (
    <div className="signup">
      <h2>Sign Up</h2>
      <form onSubmit={handleSubmit} noValidate>
        {renderField('username', 'Username', {
          type: 'text', autoComplete: 'username', placeholder: 'Username', maxLength: 20, autoCapitalize: 'none',
        })}
        {renderField('email', 'Email', {
          type: 'email', autoComplete: 'email', inputMode: 'email', autoCapitalize: 'none', placeholder: 'you@example.com',
        })} 
        {renderField('password', 'Password', {
          type: passType, autoComplete: 'new-password', placeholder: 'At least 8 Characters', maxLength: 128,
        }, strength && (
          <p className={`strength strength-${strength.level}`} aria-live="polite">Strength: {strength.label}</p>
        ))}
        {renderField('confirm', 'Confirm password', {
          type: passType, autoComplete: 'new-password', placeholder: 'Repeat Password', maxLength: 128,
        })}
        <button type="button" className="link-btn show-pw" onClick={() => setShowPassword((s) => !s)} aria-pressed={showPassword}>
          {showPassword ? 'Hide Passwords' : 'Show Passwords'}
        </button>
        {renderField('orgCode', 'Organization Code (optional)', {
          type: 'text', autoComplete: 'off', autoCapitalize: 'none', placeholder: 'Paste the Code you were given',
        })}

        {formError && <p className="form-error" role="alert">{formError}</p>}
        {info && <p className="form-info" role="status">{info}</p>}

        <button type="submit" disabled={busy}>{busy ? 'Please wait…' : 'Sign Up'}</button>

        <div className="divider"><span>or</span></div>

        <button type="button" className="google-btn" onClick={handleGoogle} disabled={busy}>
          Sign up with Google
        </button>
      </form>
      <p className="alt-link">Already have an Account? <a href="/login">Log In</a></p>
    </div>
  );
};

export default Signup;
