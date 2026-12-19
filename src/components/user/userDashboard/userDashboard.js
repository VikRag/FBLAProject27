import { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../../../firebase';
import './userDashboard.css';

export default function UserDashboard() {
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    return onAuthStateChanged(auth, async (user) => {
      if (!user) return window.location.replace('/login');
      try { const snap = await getDoc(doc(db, 'users', user.uid)); setUsername((snap.exists() && snap.data().username) || user.displayName || 'User'); }
      catch { setUsername(user.displayName || 'User'); }
      finally { setLoading(false); }
    });
  }, []);

  if (loading) return <div className="user-dashboard">Loading User Dashboard...</div>;

  return (
    <div className="user-dashboard">
      <h2>User Dashboard</h2>
      <h3>Welcome, {username}!</h3>
      <p>You are viewing the CompassOrbit User Dashboard.</p>
      <p>Browse available resources, submit requests, and manage your reservations.</p>
    </div>
  );
}