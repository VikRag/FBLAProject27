import './adminSidebar.css';

const LINKS = [
    { href: '/admin/dashboard', label: 'Dashboard' },
    { href: '/admin/scheduling', label: 'Scheduling' },
    { href: '/admin/people', label: 'People' },
    { href: '/admin/inventory', label: 'Inventory' },
    { href: '/admin/calendar', label: 'Calendar' },
    { href: '/admin/analytics', label: 'Analytics' },
];

// Render this once per page. Each admin page already renders it, so do not also put it in a shared layout.
const AdminSidebar = () => {
    const path = window.location.pathname.replace(/\/$/, '');
    return (
        <aside className="admin-sidebar">
            <h2>Admin</h2>
            <nav aria-label="Admin navigation">
                <ul>
                    {LINKS.map(({ href, label }) => (
                        <li key={href}>
                            <a href={href} aria-current={path === href ? 'page' : undefined}>{label}</a>
                        </li>
                    ))}
                </ul>
            </nav>
        </aside>
    );
};

export default AdminSidebar;