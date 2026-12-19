import { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, doc, getDoc, onSnapshot, query, where } from 'firebase/firestore';
import { auth, db } from '../../../firebase';
import AdminSidebar from '../adminSidebar/adminSidebar';
import './adminCalendar.css';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/* ---------- Helpers (dates are 'YYYY-MM-DDTHH:mm' strings, which sort correctly) ---------- */
const pad = (n) => String(n).padStart(2, '0');
const toDateStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const nowLocal = () => { const d = new Date(); return `${toDateStr(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const isActive = (r) => r.status === 'approved' || r.status === 'checked-out';
const isOverdue = (r, now) => r.status === 'checked-out' && r.end < now;

// All the days shown for the current view, as Date objects.
function getDays(view, cursor) {
  if (view === 'day') return [new Date(cursor)];
  let start;
  let end;
  if (view === 'week') {
    start = new Date(cursor);
    start.setDate(start.getDate() - start.getDay());
    end = new Date(start);
    end.setDate(start.getDate() + 6);
  } else {
    start = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    start.setDate(1 - start.getDay());
    const last = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0);
    end = new Date(last);
    end.setDate(last.getDate() + (6 - last.getDay()));
  }
  const days = [];
  for (const d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) days.push(new Date(d));
  return days;
}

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

export default function AdminCalendar() {
  const [admin, setAdmin] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [view, setView] = useState('month');
  const [cursor, setCursor] = useState(new Date());
  const [resourceFilter, setResourceFilter] = useState('');
  const [memberFilter, setMemberFilter] = useState('');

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

  const bookings = useLive('reservations', admin?.orgId);
  const res = useLive('resources', admin?.orgId);
  const mem = useLive('memberships', admin?.orgId);

  if (!admin) {
    return (
      <div className="admin-calendar">
        <AdminSidebar />
        <main>{loadError ? <p className="notice" role="alert">{loadError}</p> : <p>Loading…</p>}</main>
      </div>
    );
  }

  const resById = Object.fromEntries(res.items.map((r) => [r.id, r]));
  const now = nowLocal();
  const today = toDateStr(new Date());

  const shift = (dir) => {
    const d = new Date(cursor);
    if (view === 'month') { d.setDate(1); d.setMonth(d.getMonth() + dir); }
    else d.setDate(d.getDate() + dir * (view === 'week' ? 7 : 1));
    setCursor(d);
  };

  const days = getDays(view, cursor);
  const title = view === 'month'
    ? cursor.toLocaleDateString([], { month: 'long', year: 'numeric' })
    : view === 'week'
      ? `${days[0].toLocaleDateString([], { month: 'short', day: 'numeric' })} – ${days[6].toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}`
      : cursor.toLocaleDateString([], { dateStyle: 'full' });

  // A reservation is in conflict when it overlaps enough others to exceed the resource's quantity.
  const active = bookings.items.filter(isActive);
  const conflicts = new Set(active.filter((r) => {
    const resource = resById[r.resourceId];
    if (!resource) return false;
    const overlapping = active.filter((o) => o.id !== r.id && o.resourceId === r.resourceId && o.start < r.end && o.end > r.start).length;
    return overlapping + 1 > resource.quantity;
  }).map((r) => r.id));

  const shown = bookings.items
    .filter((r) => isActive(r) || r.status === 'returned')
    .filter((r) => !resourceFilter || r.resourceId === resourceFilter)
    .filter((r) => !memberFilter || r.userId === memberFilter);

  const eventsOn = (key) => shown.filter((r) => r.start.slice(0, 10) <= key && r.end.slice(0, 10) >= key);
  const error = bookings.error || res.error || mem.error;

  return (
    <div className="admin-calendar">
      <AdminSidebar />
      <main>
        <h2>Admin Calendar</h2>
        {error && <p className="notice" role="alert">{error}</p>}
        {conflicts.size > 0 && <p className="notice" role="alert">{conflicts.size} reservation(s) overlap beyond available quantity. They are highlighted in red.</p>}

        <div className="toolbar">
          <button type="button" className="btn secondary" onClick={() => shift(-1)} aria-label="Previous">‹</button>
          <button type="button" className="btn secondary" onClick={() => setCursor(new Date())}>Today</button>
          <button type="button" className="btn secondary" onClick={() => shift(1)} aria-label="Next">›</button>
          <strong className="grow">{title}</strong>
          <select value={view} onChange={(e) => setView(e.target.value)} aria-label="Calendar view">
            <option value="day">Day</option>
            <option value="week">Week</option>
            <option value="month">Month</option>
          </select>
          <select value={resourceFilter} onChange={(e) => setResourceFilter(e.target.value)} aria-label="Filter by resource">
            <option value="">All resources</option>
            {res.items.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
          <select value={memberFilter} onChange={(e) => setMemberFilter(e.target.value)} aria-label="Filter by member">
            <option value="">All members</option>
            {mem.items.map((m) => <option key={m.id} value={m.uid || m.id}>{m.username || m.email}</option>)}
          </select>
        </div>

        <div className={`cal ${view === 'day' ? 'day' : ''}`}>
          {view !== 'day' && WEEKDAYS.map((d) => <div className="cal-head" key={d}>{d}</div>)}
          {days.map((d) => {
            const key = toDateStr(d);
            const dim = view === 'month' && d.getMonth() !== cursor.getMonth();
            return (
              <div className={`cal-cell ${dim ? 'dim' : ''} ${key === today ? 'today' : ''}`} key={key}>
                <span className="cal-date">{view === 'day' ? d.toLocaleDateString([], { weekday: 'long', day: 'numeric' }) : d.getDate()}</span>
                {eventsOn(key).map((r) => {
                  const label = `${r.resourceName} – ${r.userName}${r.end.slice(0, 10) === key ? ' (due)' : r.start.slice(0, 10) === key ? ' (starts)' : ''}`;
                  const cls = conflicts.has(r.id) ? 'conflict' : isOverdue(r, now) ? 'overdue' : '';
                  return <span className={`chip ${cls}`} key={r.id} title={`${label}\n${r.start.replace('T', ' ')} → ${r.end.replace('T', ' ')}`}>{label}</span>;
                })}
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}