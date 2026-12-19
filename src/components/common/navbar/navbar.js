import { useState } from 'react';
import './navbar.css';

const Navbar = ({ accountName, onLogout }) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [logoutError, setLogoutError] = useState('');

  const handleLogout = async () => {
    setLogoutError('');
    try {
      await onLogout();
    } catch {
      setLogoutError('Unable to log out. Please try again.');
    }
  };

  return (
    <header className="navbar">
      <a className="navbar-brand" href="/">
        <span className="navbar-logo" aria-hidden="true">C</span>
        CompassOrbit
      </a>
      <nav className="navbar-links" aria-label="Main navigation">
        {accountName ? (
          <div className="navbar-account">
            <button
              className="navbar-button navbar-account-button"
              type="button"
              aria-expanded={menuOpen}
              aria-haspopup="true"
              onClick={() => setMenuOpen((open) => !open)}
            >
              {accountName}
              <span aria-hidden="true">{menuOpen ? '▴' : '▾'}</span>
            </button>
            {menuOpen && (
              <div className="navbar-account-menu">
                {logoutError && <p className="navbar-logout-error" role="alert">{logoutError}</p>}
                <button className="navbar-logout-button" type="button" onClick={handleLogout}>
                  Log out
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            <a className="navbar-button" href="/login">Log in</a>
            <a className="navbar-button navbar-button-primary" href="/signup">Sign up</a>
          </>
        )}
      </nav>
    </header>
  );
};

export default Navbar;