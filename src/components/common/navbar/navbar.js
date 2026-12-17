import './navbar.css';

const Navbar = () => {
  return (
    <header className="navbar">
      <a className="navbar-brand" href="/">
        <span className="navbar-logo" aria-hidden="true">C</span>
        CompassOrbit
      </a>
      <nav className="navbar-links" aria-label="Main navigation">
        <a className="navbar-button" href="/login">Log in</a>
        <a className="navbar-button navbar-button-primary" href="/signup">Sign up</a>
      </nav>
    </header>
  );
};

export default Navbar;