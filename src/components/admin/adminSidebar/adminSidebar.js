import './adminSidebar.css';

const AdminSidebar = () => {
    return (
        <aside className="admin-sidebar">
            <h2>Admin Sidebar</h2>
            <nav aria-label="Admin navigation">
                <ul>
                    <li><a href="/admin/dashboard">Dashboard</a></li>
                    <li><a href="/admin/scheduling">Scheduling</a></li>
                    <li><a href="/admin/people">People</a></li>
                    <li><a href="/admin/inventory">Inventory</a></li>
                    <li><a href="/admin/calendar">Calendar</a></li>
                    <li><a href="/admin/analytics">Analytics</a></li>
                </ul>
            </nav>
        </aside>
    );
}

export default AdminSidebar;