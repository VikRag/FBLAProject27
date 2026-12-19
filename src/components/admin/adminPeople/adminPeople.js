import { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { addDoc, collection, deleteDoc, doc, getDoc, onSnapshot, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { auth, db } from '../../../firebase';
import AdminSidebar from '../adminSidebar/adminSidebar';
import './adminPeople.css';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const fmtDate = (s) => (s ? new Date(s).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '');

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

export default function AdminPeople() {
  const [admin, setAdmin] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [invite, setInvite] = useState({ email: '', role: 'member' });
  const [openId, setOpenId] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => onAuthStateChanged(auth, async (user) => {
    if (!user) return window.location.replace('/login');
    try {
      const snap = await getDoc(doc(db, 'users', user.uid));
      const profile = snap.exists() ? snap.data() : {};
      if (profile.onboardingIntent !== 'admin') return window.location.replace('/user/dashboard');
      setAdmin({ orgId: user.uid, uid: user.uid, username: profile.username || user.displayName || 'Admin' });
    } catch (err) {
      setLoadError(err.message || 'Could not load your account.');
    }
  }), []);

  const mem = useLive('memberships', admin?.orgId);
  const bookings = useLive('reservations', admin?.orgId);

  if (!admin) {
    return (
      <div className="admin-people">
        <AdminSidebar />
        <main>{loadError ? <p className="notice" role="alert">{loadError}</p> : <p>Loading…</p>}</main>
      </div>
    );
  }

  const { orgId, uid, username } = admin;

  const run = async (fn) => {
    setError('');
    try { await fn(); } catch (err) { setError(err.message || 'Something went wrong.'); }
  };
  const log = async (text) => {
    try { await addDoc(collection(db, 'activityLogs'), { orgId, by: username, text, createdAt: serverTimestamp() }); } catch { /* logging must never block an action */ }
  };

  const q = search.trim().toLowerCase();
  const members = mem.items
    .filter((m) => `${m.username} ${m.email}`.toLowerCase().includes(q))
    .sort((a, b) => (a.username || a.email).localeCompare(b.username || b.email));

  const sendInvite = (e) => {
    e.preventDefault();
    run(async () => {
      const email = invite.email.trim().toLowerCase();
      if (!EMAIL_RE.test(email)) throw new Error('Enter a valid email address.');
      if (mem.items.some((m) => (m.email || '').toLowerCase() === email)) throw new Error('That person is already a member or has been invited.');
      await addDoc(collection(db, 'memberships'), { orgId, uid: null, username: '', email, role: invite.role, status: 'invited', createdAt: serverTimestamp() });
      await log(`Invited ${email} as ${invite.role}`);
      setInvite({ email: '', role: 'member' });
    });
  };

  const changeRole = (m, role) => run(async () => {
    await updateDoc(doc(db, 'memberships', m.id), { role });
    await log(`Changed ${m.username || m.email} to ${role}`);
  });

  const remove = (m) => run(async () => {
    if (!window.confirm(`Remove ${m.username || m.email} from the organization?`)) return;
    await deleteDoc(doc(db, 'memberships', m.id));
    await log(`Removed ${m.username || m.email}`);
  });

  const historyFor = (m) => bookings.items
    .filter((r) => r.userId === (m.uid || m.id))
    .sort((a, b) => b.start.localeCompare(a.start));

  const shownError = error || mem.error || bookings.error;

  return (
    <div className="admin-people">
      <AdminSidebar />
      <main>
        <h2>Admin People</h2>
        {shownError && <p className="notice" role="alert">{shownError}</p>}

        <form className="panel" onSubmit={sendInvite} noValidate>
          <h3>Invite a member</h3>
          <div className="toolbar">
            <input className="grow" type="email" placeholder="name@example.com" value={invite.email} onChange={(e) => setInvite({ ...invite, email: e.target.value })} aria-label="Email to invite" />
            <select value={invite.role} onChange={(e) => setInvite({ ...invite, role: e.target.value })} aria-label="Role">
              <option value="member">Member</option>
              <option value="admin">Admin</option>
            </select>
            <button type="submit" className="btn">Invite</button>
          </div>
        </form>

        <div className="toolbar">
          <input className="grow" type="search" placeholder="Search members" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search members" />
        </div>

        <div className="panel table-wrap">
          <table>
            <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {members.length === 0 && <tr><td colSpan="5" className="muted">No members found.</td></tr>}
              {members.map((m) => {
                const self = m.uid === uid;
                const history = openId === m.id ? historyFor(m) : [];
                return [
                  <tr key={m.id}>
                    <td>{m.username || '—'}{self && ' (you)'}</td>
                    <td>{m.email || '—'}</td>
                    <td>
                      <select value={m.role} disabled={self} onChange={(e) => changeRole(m, e.target.value)} aria-label={`Role for ${m.username || m.email}`}>
                        <option value="member">Member</option>
                        <option value="admin">Admin</option>
                      </select>
                    </td>
                    <td><span className={`badge ${m.status === 'active' ? 'good' : 'warn'}`}>{m.status}</span></td>
                    <td>
                      <div className="actions">
                        <button type="button" className="btn secondary small" onClick={() => setOpenId(openId === m.id ? null : m.id)}>{openId === m.id ? 'Hide history' : 'History'}</button>
                        {!self && <button type="button" className="btn danger small" onClick={() => remove(m)}>Remove</button>}
                      </div>
                    </td>
                  </tr>,
                  openId === m.id && (
                    <tr key={`${m.id}-history`}>
                      <td colSpan="5">
                        {history.length === 0 ? <span className="muted">No reservations yet.</span> : (
                          <ul className="plain-list">
                            {history.map((r) => (
                              <li key={r.id}><span>{r.resourceName}</span><span className="muted">{fmtDate(r.start)} → {fmtDate(r.end)} · {r.status}</span></li>
                            ))}
                          </ul>
                        )}
                      </td>
                    </tr>
                  ),
                ];
              })}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}