import { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../../../firebase';
import './adminDashboard.css';

export default function AdminDashboard() {
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    return onAuthStateChanged(auth, async (user) => {
      if (!user) return window.location.replace('/login');
      try { const snap = await getDoc(doc(db, 'users', user.uid)); setUsername((snap.exists() && snap.data().username) || user.displayName || 'Admin'); }
      catch { setUsername(user.displayName || 'Admin'); }
      finally { setLoading(false); }
    });
  }, []);

  if (loading) return <div className="admin-dashboard">Loading Admin Dashboard...</div>;

  return (
    <div className="admin-dashboard">
      <h2>Admin Dashboard</h2>
      <h3>Welcome, {username}!</h3>
      <p>You are viewing the CompassOrbit Admin Dashboard.</p>
      <p>Manage your organization's resources, inventory, members, and requests.</p>
    </div>
  );
}
