import './userSidebar.css';

const UserSidebar = () => {
    return (
        <aside className="user-sidebar">
            <h2>User Sidebar</h2>
            <nav aria-label="User navigation">
                <ul>
                    <li><a href="/user/dashboard">Dashboard</a></li>
                    <li><a href="/user/browse-resources">Browse Resources</a></li>
                    <li><a href="/user/my-requests">My Requests</a></li>
                    <li><a href="/user/request-resources">Request Resources</a></li>
                    <li><a href="/user/reservations">Reservations</a></li>
                </ul>
            </nav>
        </aside>
    );
}

export default UserSidebar;