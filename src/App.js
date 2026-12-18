import './App.css';
import { useEffect, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db, firebaseConfigured } from './firebase';

import AdminAnalytics from './components/admin/adminAnalytics/adminAnalytics';
import AdminCalendar from './components/admin/adminCalendar/adminCalendar';
import AdminDashboard from './components/admin/adminDashboard/adminDashboard';
import AdminInventory from './components/admin/adminInventory/adminInventory';
import AdminPeople from './components/admin/adminPeople/adminPeople';
import AdminScheduling from './components/admin/adminScheduling/adminScheduling';
import AdminSidebar from './components/admin/adminSidebar/adminSidebar';

import Login from './components/auth/login/login';
import Signup from './components/auth/signup/signup';
import Footer from './components/common/footer/footer';
import Navbar from './components/common/navbar/navbar';

import UserBrowseResources from './components/user/userBrowseResources/userBrowseResources';
import UserDashboard from './components/user/userDashboard/userDashboard';
import UserMyRequests from './components/user/userMyRequests/userMyRequests';
import UserReservations from './components/user/userReservations/userReservations';
import UserRequestsResources from './components/user/userRequestsResources/userRequestsResources';
import UserSidebar from './components/user/userSidebar/userSidebar';

const PAGES = {
  '/admin/analytics': AdminAnalytics,
  '/admin/calendar': AdminCalendar,
  '/admin/dashboard': AdminDashboard,
  '/admin/inventory': AdminInventory,
  '/admin/people': AdminPeople,
  '/admin/scheduling': AdminScheduling,
  '/login': Login,
  '/signup': Signup,
  '/user/browse-resources': UserBrowseResources,
  '/user/dashboard': UserDashboard,
  '/user/my-requests': UserMyRequests,
  '/user/request-resources': UserRequestsResources,
  '/user/reservations': UserReservations,
};

export default function App() {
  const [user, setUser] = useState(null);
  const [role, setRole] = useState(null);
  const [accountName, setAccountName] = useState('');
  const [loading, setLoading] = useState(true);

  const path = window.location.pathname;
  const isAdminRoute = path.startsWith('/admin/');
  const isUserRoute = path.startsWith('/user/');

  useEffect(() => {
    if (!firebaseConfigured) {
      setLoading(false);
      return undefined;
    }

    return onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (!currentUser) { setRole(null); setAccountName(''); setLoading(false); return; }
      setAccountName(currentUser.displayName || currentUser.email?.split('@')[0] || 'Account');
      try {
        const snap = await getDoc(doc(db, 'users', currentUser.uid));
        const profile = snap.exists() ? snap.data() : {};
        setRole(profile.onboardingIntent || 'member');
        setAccountName(profile.username || currentUser.displayName || currentUser.email?.split('@')[0] || 'Account');
      }
      catch { setRole(null); }
      finally { setLoading(false); }
    });
  }, []);

  if (loading) return <div className="app-container">Loading CompassOrbit...</div>;
  if (user && !role) return <div className="app-container"><p>Unable to load your account permissions. Please try again.</p></div>;
  if (isAdminRoute && (!user || role !== 'admin')) { window.location.replace(user ? '/user/dashboard' : '/login'); return null; }
  if (isUserRoute && (!user || role !== 'member')) { window.location.replace(user ? '/admin/dashboard' : '/login'); return null; }

  const Page = PAGES[path];
  const handleLogout = () => signOut(auth);

  return (
    <div className="app-container">
      <Navbar accountName={user ? accountName : ''} onLogout={handleLogout} />
      <div className="app-layout">
        {isAdminRoute && <AdminSidebar />}
        {isUserRoute && <UserSidebar />}
        <main className="page-content">
          {Page ? <Page /> : <>
            <h1>Welcome to CompassOrbit</h1>
            {!user && <><p>Choose an area to continue.</p><a href="/login">Login</a>{' | '}<a href="/signup">Create Account</a></>}
          </>}
        </main>
      </div>
      <Footer />
    </div>
  );
}
