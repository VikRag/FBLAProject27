import { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { addDoc, collection, doc, getDoc, onSnapshot, query, serverTimestamp, updateDoc, where, writeBatch } from 'firebase/firestore';
import { auth, db } from '../../../firebase';
import AdminSidebar from '../adminSidebar/adminSidebar';
import './adminScheduling.css';

const EMPTY = { resourceId: '', memberId: '', start: '', end: '' };
const STATUS_CLASS = { approved: 'warn', 'checked-out': 'good', returned: '', cancelled: 'bad' };

const pad = (n) => String(n).padStart(2, '0');
const nowLocal = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const fmtDate = (s) => (s ? new Date(s).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '');
const duration = (start, end) => {
  const hours = Math.round((new Date(end) - new Date(start)) / 36e5);
  return hours >= 48 ? `${Math.round(hours / 24)} days` : `${hours} hr`;
};
const isActive = (r) => r.status === 'approved' || r.status === 'checked-out';
const isOverdue = (r, now) => r.status === 'checked-out' && r.end < now;

// True when every unit of the resource is already booked somewhere in [start, end).
const hasConflict = (resource, reservations, start, end) =>
  reservations.filter((r) => r.resourceId === resource.id && isActive(r) && r.start < end && r.end > start).length >= resource.quantity;

// Live list of documents in a collection that belong to this organization.
function useLive(name, orgId) {
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!orgId) return undefined;
    const q = query(collection(db, name), where('orgId', '==', orgId));
    return onSnapshot(q, (snap) => setItems(snap.docs.map((d) => ({ id: d.id, ...d.data() }))), (err) => setError(err.message));
  }, [name, orgId]);
  return { items, error };
}

export default function AdminScheduling() {
  const [admin, setAdmin] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');

  useEffect(() => onAuthStateChanged(auth, async (user) => {
    if (!user) return window.location.replace('/login');
    try {
      const snap = await getDoc(doc(db, 'users', user.uid));
      const profile = snap.exists() ? snap.data() : {};
      if (profile.onboardingIntent !== 'admin') return window.location.replace('/user/dashboard');
      setAdmin({ orgId: user.uid, username: profile.username || user.displayName || 'Admin' });
    } catch (err) {
      setLoadError(err.message || 'Could not load your account.');
    }
  }), []);

  const res = useLive('resources', admin?.orgId);
  const bookings = useLive('reservations', admin?.orgId);
  const reqs = useLive('requests', admin?.orgId);
  const mem = useLive('memberships', admin?.orgId);

  if (!admin) {
    return (
      <div className="admin-scheduling">
        <AdminSidebar />
        <main>{loadError ? <p className="notice" role="alert">{loadError}</p> : <p>Loading…</p>}</main>
      </div>
    );
  }

  const { orgId, username } = admin;

  const run = async (fn) => {
    setError('');
    try { await fn(); } catch (err) { setError(err.message || 'Something went wrong.'); }
  };
  const log = async (text) => {
    try { await addDoc(collection(db, 'activityLogs'), { orgId, by: username, text, createdAt: serverTimestamp() }); } catch { /* logging must never block an action */ }
  };

  const reservations = bookings.items;
  const resById = Object.fromEntries(res.items.map((r) => [r.id, r]));
  const activeResources = res.items.filter((r) => !r.archived).sort((a, b) => a.name.localeCompare(b.name));
  const pending = reqs.items.filter((r) => r.status === 'pending').sort((a, b) => a.start.localeCompare(b.start));
  const sorted = [...reservations].sort((a, b) => b.start.localeCompare(a.start));
  const now = nowLocal();

  // Throws a readable error if the slot is invalid or would double-book the resource.
  const checkSlot = (resource, start, end) => {
    if (!resource) throw new Error('Choose a valid resource.');
    if (!start || !end) throw new Error('Choose a start and end time.');
    if (end <= start) throw new Error('End time must be after the start time.');
    if (hasConflict(resource, reservations, start, end)) throw new Error(`${resource.name} is already fully booked during that time.`);
  };

  const approve = (req) => run(async () => {
    const resource = resById[req.resourceId];
    checkSlot(resource, req.start, req.end);
    const batch = writeBatch(db);
    batch.set(doc(collection(db, 'reservations')), {
      orgId, resourceId: req.resourceId, resourceName: resource.name, userId: req.userId || '', userName: req.userName || '',
      start: req.start, end: req.end, status: 'approved', requestId: req.id, createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'requests', req.id), { status: 'approved' });
    await batch.commit();
    await log(`Approved request for "${resource.name}" by ${req.userName || 'a member'}`);
  });

  const reject = (req) => run(async () => {
    await updateDoc(doc(db, 'requests', req.id), { status: 'rejected' });
    await log(`Rejected request for "${req.resourceName}" by ${req.userName || 'a member'}`);
  });

  const create = (e) => {
    e.preventDefault();
    run(async () => {
      const resource = resById[form.resourceId];
      const member = mem.items.find((m) => m.id === form.memberId);
      if (!member) throw new Error('Choose who the reservation is for.');
      checkSlot(resource, form.start, form.end);
      await addDoc(collection(db, 'reservations'), {
        orgId, resourceId: resource.id, resourceName: resource.name, userId: member.uid || member.id, userName: member.username || member.email,
        start: form.start, end: form.end, status: 'approved', createdAt: serverTimestamp(),
      });
      await log(`Reserved "${resource.name}" for ${member.username || member.email}`);
      setForm(EMPTY);
    });
  };

  const setStatus = (r, status, verb) => run(async () => {
    await updateDoc(doc(db, 'reservations', r.id), { status });
    await log(`${verb} "${r.resourceName}" (${r.userName})`);
  });

  const setField = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const shownError = error || res.error || bookings.error || reqs.error || mem.error;

  return (
    <div className="admin-scheduling">
      <AdminSidebar />
      <main>
        <h2>Admin Scheduling</h2>
        {shownError && <p className="notice" role="alert">{shownError}</p>}

        <div className="panel table-wrap">
          <h3>Pending requests ({pending.length})</h3>
          <table>
            <thead><tr><th>Resource</th><th>Requested by</th><th>Start</th><th>End</th><th>Length</th><th>Actions</th></tr></thead>
            <tbody>
              {pending.length === 0 && <tr><td colSpan="6" className="muted">No pending requests.</td></tr>}
              {pending.map((r) => (
                <tr key={r.id}>
                  <td>{r.resourceName}</td>
                  <td>{r.userName || '—'}</td>
                  <td>{fmtDate(r.start)}</td>
                  <td>{fmtDate(r.end)}</td>
                  <td>{duration(r.start, r.end)}</td>
                  <td>
                    <div className="actions">
                      <button type="button" className="btn small" onClick={() => approve(r)}>Approve</button>
                      <button type="button" className="btn danger small" onClick={() => reject(r)}>Reject</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <form className="panel" onSubmit={create} noValidate>
          <h3>New reservation</h3>
          <div className="form-grid">
            <label>Resource
              <select value={form.resourceId} onChange={setField('resourceId')}>
                <option value="">Choose…</option>
                {activeResources.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
            </label>
            <label>For
              <select value={form.memberId} onChange={setField('memberId')}>
                <option value="">Choose…</option>
                {mem.items.map((m) => <option key={m.id} value={m.id}>{m.username || m.email}</option>)}
              </select>
            </label>
            <label>Start<input type="datetime-local" value={form.start} onChange={setField('start')} /></label>
            <label>End<input type="datetime-local" value={form.end} onChange={setField('end')} /></label>
          </div>
          <button type="submit" className="btn">Reserve</button>
        </form>

        <div className="panel table-wrap">
          <h3>Reservations</h3>
          <table>
            <thead><tr><th>Resource</th><th>Member</th><th>Start</th><th>Due</th><th>Length</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {sorted.length === 0 && <tr><td colSpan="7" className="muted">No reservations yet.</td></tr>}
              {sorted.map((r) => (
                <tr key={r.id}>
                  <td>{r.resourceName}</td>
                  <td>{r.userName}</td>
                  <td>{fmtDate(r.start)}</td>
                  <td>{fmtDate(r.end)}</td>
                  <td>{duration(r.start, r.end)}</td>
                  <td>
                    <span className={`badge ${STATUS_CLASS[r.status] ?? ''}`}>{r.status}</span>{' '}
                    {isOverdue(r, now) && <span className="badge bad">overdue</span>}
                  </td>
                  <td>
                    <div className="actions">
                      {r.status === 'approved' && <button type="button" className="btn small" onClick={() => setStatus(r, 'checked-out', 'Checked out')}>Check out</button>}
                      {r.status === 'approved' && <button type="button" className="btn danger small" onClick={() => setStatus(r, 'cancelled', 'Cancelled')}>Cancel</button>}
                      {r.status === 'checked-out' && <button type="button" className="btn small" onClick={() => setStatus(r, 'returned', 'Returned')}>Mark returned</button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}