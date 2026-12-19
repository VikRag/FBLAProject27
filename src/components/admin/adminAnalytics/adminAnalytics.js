import { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, doc, getDoc, onSnapshot, query, where } from 'firebase/firestore';
import { auth, db } from '../../../firebase';
import AdminSidebar from '../adminSidebar/adminSidebar';
import './adminAnalytics.css';

/* ---------- Helpers ---------- */
const pad = (n) => String(n).padStart(2, '0');
const toDateStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const day = (s) => String(s || '').slice(0, 10); // 'YYYY-MM-DDTHH:mm' -> 'YYYY-MM-DD'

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
    const n = mine.filter((r) => day(r.start) <= key && day(r.end) >= key).length;
    total += Math.min(1, n / resource.quantity);
  }
  return Math.round((total / days) * 100);
};

const insightFor = (pct) => {
  if (pct >= 70) return { text: 'High demand: consider adding units', cls: 'warn' };
  if (pct === 0) return { text: 'No recent reservations: review purchasing', cls: 'bad' };
  if (pct < 20) return { text: 'Potentially underused: consider redistributing', cls: 'warn' };
  return { text: 'Healthy usage', cls: 'good' };
};

// Reservation counts for each of the last 8 weeks (weeks start on Sunday).
function weeklyTrend(reservations) {
  const weeks = [];
  for (let i = 7; i >= 0; i--) {
    const start = new Date();
    start.setDate(start.getDate() - start.getDay() - i * 7);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    const from = toDateStr(start);
    const to = toDateStr(end);
    weeks.push({
      label: start.toLocaleDateString([], { month: 'short', day: 'numeric' }),
      count: reservations.filter((r) => day(r.start) >= from && day(r.start) <= to).length,
    });
  }
  return weeks;
}

const Bar = ({ percent }) => (
  <div className="bar" role="img" aria-label={`${percent}%`}><span style={{ width: `${percent}%` }} /></div>
);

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

export default function AdminAnalytics() {
  const [admin, setAdmin] = useState(null);
  const [loadError, setLoadError] = useState('');

  useEffect(() => onAuthStateChanged(auth, async (user) => {
    if (!user) return window.location.replace('/login');
    try {
      const snap = await getDoc(doc(db, 'users', user.uid));
      const profile = snap.exists() ? snap.data() : {};
      if (profile.onboardingIntent !== 'admin') return window.location.replace('/user/dashboard');
      setAdmin({ orgId: user.uid });
    } catch (err) {
      setLoadError(err.message || 'Could not load your account.');
    }
  }), []);

  const res = useLive('resources', admin?.orgId);
  const bookings = useLive('reservations', admin?.orgId);
  const reqs = useLive('requests', admin?.orgId);

  if (!admin) {
    return (
      <div className="admin-analytics">
        <AdminSidebar />
        <main>{loadError ? <p className="notice" role="alert">{loadError}</p> : <p>Loading…</p>}</main>
      </div>
    );
  }

  const resources = res.items.filter((r) => !r.archived);
  const reservations = bookings.items;
  const requests = reqs.items;

  const rows = resources.map((r) => {
    const pct = utilization(r, reservations);
    // Demand = reservations plus requests that have not become reservations yet.
    const demand = reservations.filter((x) => x.resourceId === r.id).length
      + requests.filter((x) => x.resourceId === r.id && x.status !== 'approved').length;
    return { r, pct, demand, unavailable: availableNow(r, reservations) === 0, insight: insightFor(pct) };
  });

  const byDemand = [...rows].sort((a, b) => b.demand - a.demand).slice(0, 5);
  const byLeastUsed = [...rows].sort((a, b) => a.pct - b.pct).slice(0, 5);
  const unavailable = rows.filter((x) => x.unavailable);
  const avg = rows.length ? Math.round(rows.reduce((s, x) => s + x.pct, 0) / rows.length) : 0;

  const approved = requests.filter((r) => r.status === 'approved').length;
  const rejected = requests.filter((r) => r.status === 'rejected').length;
  const decided = approved + rejected;
  const pendingCount = requests.filter((r) => r.status === 'pending').length;
  const approvalRate = decided ? Math.round((approved / decided) * 100) : 0;

  const trend = weeklyTrend(reservations);
  const maxWeek = Math.max(1, ...trend.map((w) => w.count));
  const error = res.error || bookings.error || reqs.error;

  return (
    <div className="admin-analytics">
      <AdminSidebar />
      <main>
        <h2>Admin Analytics</h2>
        {error && <p className="notice" role="alert">{error}</p>}

        <div className="cards">
          <div className="card"><span className="num">{avg}%</span><span className="label">Average utilization (30 days)</span></div>
          <div className="card"><span className="num">{approvalRate}%</span><span className="label">Requests approved ({approved} of {decided} decided)</span></div>
          <div className="card"><span className="num">{pendingCount}</span><span className="label">Pending requests</span></div>
          <div className="card"><span className="num">{unavailable.length}</span><span className="label">Fully booked right now</span></div>
        </div>

        <div className="panel table-wrap">
          <h3>Waste and utilization detector</h3>
          <table>
            <thead><tr><th>Resource</th><th>Utilization</th><th /><th>Insight</th></tr></thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan="4" className="muted">Add resources and reservations to see insights.</td></tr>}
              {rows.map(({ r, pct, insight }) => (
                <tr key={r.id}>
                  <td>{r.name}</td>
                  <td>{pct}%</td>
                  <td><Bar percent={pct} /></td>
                  <td><span className={`badge ${insight.cls}`}>{insight.text}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="two-col">
          <div className="panel">
            <h3>Most frequently requested</h3>
            <ul className="plain-list">
              {byDemand.length === 0 && <li className="muted">No data yet.</li>}
              {byDemand.map(({ r, demand }) => <li key={r.id}><span>{r.name}</span><span>{demand}</span></li>)}
            </ul>
          </div>
          <div className="panel">
            <h3>Least used</h3>
            <ul className="plain-list">
              {byLeastUsed.length === 0 && <li className="muted">No data yet.</li>}
              {byLeastUsed.map(({ r, pct }) => <li key={r.id}><span>{r.name}</span><span>{pct}%</span></li>)}
            </ul>
          </div>
          <div className="panel">
            <h3>Frequently unavailable</h3>
            <ul className="plain-list">
              {unavailable.length === 0 && <li className="muted">Every resource has units free.</li>}
              {unavailable.map(({ r }) => <li key={r.id}><span>{r.name}</span><span className="badge bad">0 available</span></li>)}
            </ul>
          </div>
          <div className="panel">
            <h3>Request approval statistics</h3>
            <ul className="plain-list">
              <li><span>Approved</span><span>{approved}</span></li>
              <li><span>Rejected</span><span>{rejected}</span></li>
              <li><span>Pending</span><span>{pendingCount}</span></li>
            </ul>
          </div>
        </div>

        <div className="panel">
          <h3>Reservation trends (last 8 weeks)</h3>
          {trend.map((w) => (
            <div className="bar-row" key={w.label}>
              <span>{w.label}</span>
              <Bar percent={Math.round((w.count / maxWeek) * 100)} />
              <span>{w.count}</span>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}