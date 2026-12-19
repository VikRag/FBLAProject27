import { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { addDoc, collection, deleteDoc, doc, getDoc, onSnapshot, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { auth, db } from '../../../firebase';
import AdminSidebar from '../adminSidebar/adminSidebar';
import './adminInventory.css';

const CONDITIONS = ['Excellent', 'Good', 'Fair', 'Poor'];
const EMPTY = { name: '', category: '', quantity: 1, condition: 'Good', location: '', imageUrl: '' };

const availableNow = (resource, reservations) => {
  const out = reservations.filter((r) => r.resourceId === resource.id && r.status === 'checked-out').length;
  return Math.max(0, resource.quantity - out);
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

export default function AdminInventory() {
  const [admin, setAdmin] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [form, setForm] = useState(null); // null = closed, otherwise the resource being added/edited
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [showArchived, setShowArchived] = useState(false);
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

  if (!admin) {
    return (
      <div className="admin-inventory">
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

  const resources = res.items;
  const categories = [...new Set(resources.map((r) => r.category).filter(Boolean))].sort();
  const visible = resources
    .filter((r) => Boolean(r.archived) === showArchived)
    .filter((r) => !category || r.category === category)
    .filter((r) => `${r.name} ${r.category} ${r.location}`.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name));

  const setField = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const save = (e) => {
    e.preventDefault();
    run(async () => {
      const name = form.name.trim();
      const quantity = Number(form.quantity);
      if (!name) throw new Error('Resource name is required.');
      if (!Number.isInteger(quantity) || quantity < 1) throw new Error('Quantity must be a whole number of at least 1.');
      const data = { name, category: form.category.trim(), quantity, condition: form.condition, location: form.location.trim(), imageUrl: form.imageUrl.trim() };

      if (form.id) {
        await updateDoc(doc(db, 'resources', form.id), data);
        await log(`Updated resource "${name}"`);
      } else {
        await addDoc(collection(db, 'resources'), { ...data, orgId, archived: false, createdAt: serverTimestamp() });
        await log(`Added resource "${name}"`);
      }
      setForm(null);
    });
  };

  const toggleArchive = (r) => run(async () => {
    await updateDoc(doc(db, 'resources', r.id), { archived: !r.archived });
    await log(`${r.archived ? 'Restored' : 'Archived'} resource "${r.name}"`);
  });

  const remove = (r) => run(async () => {
    if (!window.confirm(`Delete "${r.name}" permanently? Archive it instead to keep its history.`)) return;
    await deleteDoc(doc(db, 'resources', r.id));
    await log(`Deleted resource "${r.name}"`);
  });

  const shownError = error || res.error || bookings.error;

  return (
    <div className="admin-inventory">
      <AdminSidebar />
      <main>
        <h2>Admin Inventory</h2>
        {shownError && <p className="notice" role="alert">{shownError}</p>}

        <div className="toolbar">
          <input className="grow" type="search" placeholder="Search name, category or location" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search inventory" />
          <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Filter by category">
            <option value="">All categories</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <label className="check"><input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} /> Show archived</label>
          <button type="button" className="btn" onClick={() => setForm({ ...EMPTY })}>Add resource</button>
        </div>

        {form && (
          <form className="panel" onSubmit={save} noValidate>
            <h3>{form.id ? 'Edit resource' : 'New resource'}</h3>
            <div className="form-grid">
              <label>Resource<input value={form.name} onChange={setField('name')} placeholder="Projector" /></label>
              <label>Category<input value={form.category} onChange={setField('category')} placeholder="Electronics" list="category-list" /></label>
              <label>Quantity<input type="number" min="1" step="1" value={form.quantity} onChange={setField('quantity')} /></label>
              <label>Condition
                <select value={form.condition} onChange={setField('condition')}>
                  {CONDITIONS.map((c) => <option key={c}>{c}</option>)}
                </select>
              </label>
              <label>Location<input value={form.location} onChange={setField('location')} placeholder="Room 204" /></label>
              <label>Image URL (optional)<input type="url" value={form.imageUrl} onChange={setField('imageUrl')} placeholder="https://…" /></label>
            </div>
            <datalist id="category-list">{categories.map((c) => <option key={c} value={c} />)}</datalist>
            <div className="actions">
              <button type="submit" className="btn">Save</button>
              <button type="button" className="btn secondary" onClick={() => setForm(null)}>Cancel</button>
            </div>
          </form>
        )}

        <div className="panel table-wrap">
          <table>
            <thead>
              <tr><th /><th>Resource</th><th>Category</th><th>Quantity</th><th>Available</th><th>Condition</th><th>Location</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {visible.length === 0 && <tr><td colSpan="8" className="muted">{showArchived ? 'No archived resources.' : 'No resources found. Add your first one above.'}</td></tr>}
              {visible.map((r) => {
                const available = availableNow(r, bookings.items);
                return (
                  <tr key={r.id}>
                    <td>{r.imageUrl && <img className="thumb" src={r.imageUrl} alt="" loading="lazy" />}</td>
                    <td>{r.name}</td>
                    <td>{r.category || '—'}</td>
                    <td>{r.quantity}</td>
                    <td><span className={`badge ${available === 0 ? 'bad' : 'good'}`}>{available}</span></td>
                    <td>{r.condition}</td>
                    <td>{r.location || '—'}</td>
                    <td>
                      <div className="actions">
                        <button type="button" className="btn secondary small" onClick={() => setForm({ ...EMPTY, ...r })}>Edit</button>
                        <button type="button" className="btn secondary small" onClick={() => toggleArchive(r)}>{r.archived ? 'Restore' : 'Archive'}</button>
                        <button type="button" className="btn danger small" onClick={() => remove(r)}>Delete</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}