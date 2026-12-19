import { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, doc, getDoc, onSnapshot, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { auth, db } from '../../../firebase';
import AdminSidebar from '../adminSidebar/adminSidebar';
import './adminDashboard.css';

/* ---------- Helpers ---------- */
const pad = (n) => String(n).padStart(2, '0');
const toDateStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const nowLocal = () => { const d = new Date(); return `${toDateStr(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };

const availableNow = (resource, reservations) => {
  const out = reservations.filter((r) => r.resourceId === resource.id && r.status === 'checked-out').length;
  return Math.max(0, resource.quantity - out);
};

// Average share of units reserved per day over the last 30 days, as a percent.
const utilization = (resource, reservations, days = 30) => {
  const mine = reservations.filter((r) => r.resourceId === resource.id && r.status !== 'cancelled');
  if (!mine.length || !resource.quantity) return 0;
  let total = 0;
  for (let i = 0; i < days; i++) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = toDateStr(d);
    const n = mine.filter((r) => r.start.slice(0, 10) <= key && r.end.slice(0, 10) >= key).length;
    total += Math.min(1, n / resource.quantity);
  }
  return Math.round((total / days) * 100);
};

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

export default function AdminDashboard() {
  const [admin, setAdmin] = useState(null);
  const [loadError, setLoadError] = useState('');

  // Check login + admin role. The first visit also creates the organization and admin membership
  // (the organization id is the admin's uid, so this only happens once).
  useEffect(() => onAuthStateChanged(auth, async (user) => {
    if (!user) return window.location.replace('/login');
    try {
      const userSnap = await getDoc(doc(db, 'users', user.uid));
      const profile = userSnap.exists() ? userSnap.data() : {};
      if (profile.onboardingIntent !== 'admin') return window.location.replace('/user/dashboard');

      const username = profile.username || user.displayName || 'Admin';
      const orgId = user.uid;
      const memRef = doc(db, 'memberships', `${orgId}_${user.uid}`);
      const memSnap = await getDoc(memRef);
      if (!memSnap.exists()) {
        await setDoc(doc(db, 'organizations', orgId), { name: `${username}'s Organization`, ownerId: user.uid, createdAt: serverTimestamp() });
        await setDoc(memRef, { orgId, uid: user.uid, username, email: user.email || '', role: 'admin', status: 'active', createdAt: serverTimestamp() });
      } else if (memSnap.data().role !== 'admin') {
        return window.location.replace('/user/dashboard');
      }
      setAdmin({ orgId, username });
    } catch (err) {
      setLoadError(err.message || 'Could not load your organization.');
    }
  }), []);

  const orgId = admin?.orgId;
  const res = useLive('resources', orgId);
  const bookings = useLive('reservations', orgId);
  const reqs = useLive('requests', orgId);
  const logs = useLive('activityLogs', orgId);

  if (!admin) {
    return (
      <div className="admin-dashboard">
        <AdminSidebar />
        <main>{loadError ? <p className="notice" role="alert">{loadError}</p> : <p>Loading Admin Dashboard...</p>}</main>
      </div>
    );
  }

  const now = nowLocal();
  const resources = res.items.filter((r) => !r.archived);
  const reservations = bookings.items;

  const totalUnits = resources.reduce((sum, r) => sum + r.quantity, 0);
  const availableUnits = resources.reduce((sum, r) => sum + availableNow(r, reservations), 0);
  const reservedNow = reservations.filter((r) => r.status === 'checked-out' || (r.status === 'approved' && r.start <= now && r.end >= now)).length;
  const pending = reqs.items.filter((r) => r.status === 'pending').length;
  const overdue = reservations.filter((r) => r.status === 'checked-out' && r.end < now).length;

  const recent = [...logs.items].sort((a, b) => (b.createdAt?.seconds ?? 9e9) - (a.createdAt?.seconds ?? 9e9)).slice(0, 8);
  const top = resources.map((r) => ({ r, pct: utilization(r, reservations) })).sort((a, b) => b.pct - a.pct).slice(0, 5);
  const error = res.error || bookings.error || reqs.error || logs.error;

  return (
    <div className="admin-dashboard">
      <AdminSidebar />
      <main>
        <h2>Admin Dashboard</h2>
        <h3>Welcome, {admin.username}!</h3>
        {error && <p className="notice" role="alert">{error}</p>}

        <div className="cards">
          <div className="card"><span className="num">{availableUnits}</span><span className="label">Available now (of {totalUnits} units)</span></div>
          <div className="card"><span className="num">{reservedNow}</span><span className="label">Currently reserved</span></div>
          <div className="card"><span className="num">{pending}</span><span className="label">Pending requests</span></div>
          <div className={`card ${overdue ? 'warn' : ''}`}><span className="num">{overdue}</span><span className="label">Overdue reservations</span></div>
        </div>

        <div className="panel">
          <h3>Quick actions</h3>
          <div className="actions">
            <a className="btn" href="/admin/inventory">Add a resource</a>
            <a className="btn secondary" href="/admin/scheduling">Review requests</a>
          </div>
        </div>

        <div className="two-col">
          <div className="panel">
            <h3>Resource utilization (last 30 days)</h3>
            {top.length === 0 && <p className="muted">Add resources in Inventory to see utilization.</p>}
            {top.map(({ r, pct }) => (
              <div className="bar-row" key={r.id}>
                <span title={r.name}>{r.name}</span>
                <div className="bar" role="img" aria-label={`${pct}%`}><span style={{ width: `${pct}%` }} /></div>
                <span>{pct}%</span>
              </div>
            ))}
          </div>

          <div className="panel">
            <h3>Recent activity</h3>
            {recent.length === 0 && <p className="muted">No activity yet.</p>}
            <ul className="plain-list">
              {recent.map((l) => (
                <li key={l.id}>
                  <span>{l.text}</span>
                  <span className="muted">{l.createdAt?.toDate ? l.createdAt.toDate().toLocaleString() : 'just now'}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </main>
      <h2>Admin Dashboard</h2>
      <h3>Welcome, {username}!</h3>
      <p>You are viewing the CompassOrbit Admin Dashboard.</p>
      <p>Manage your organization's resources, inventory, members, and requests.</p>
    </div>
  );
}