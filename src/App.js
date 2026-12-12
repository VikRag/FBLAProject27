import './App.css';
import AdminAnalytics from './components/admin/adminAnalytics/adminAnalytics';
import AdminCalendar from './components/admin/adminCalendar/adminCalendar';
import AdminDashboard from './components/admin/adminDashboard/adminDashboard';
import AdminInventory from './components/admin/adminInventory/adminInventory';
import AdminPeople from './components/admin/adminPeople/adminPeople';
import AdminScheduling from './components/admin/adminScheduling/adminScheduling';
import AdminSidebar from './components/admin/adminSidebar/adminSidebar';
import Login from './components/auth/login/login';
import Signup from './components/auth/signup/signup';
import Navbar from './components/common/navbar/navbar';
import UserBrowseResources from './components/user/userBrowseResources/userBrowseResources';
import UserDashboard from './components/user/userDashboard/userDashboard';
import UserMyRequests from './components/user/userMyRequests/userMyRequests';
import UserReservations from './components/user/userReservations/userReservations';
import UserRequestsResources from './components/user/userRequestsResources/userRequestsResources';
import UserSidebar from './components/user/userSidebar/userSidebar';

const pages = {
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

function App() {
  const path = window.location.pathname;
  const Page = pages[path];

  return (
    <div className="app-container">
      <Navbar />
      <div className="app-layout">
        {path.startsWith('/admin/') && <AdminSidebar />}
        {path.startsWith('/user/') && <UserSidebar />}
        <main className="page-content">
          {Page ? (
            <Page />
          ) : (
            <>
              <h1>Welcome</h1>
              <p>Choose an area to continue.</p>
              <a href="/user/dashboard">User area</a>
              {' | '}
              <a href="/admin/dashboard">Admin area</a>
            </>
          )}
        </main>
      </div>
    </div>
  );
}

export default App;
