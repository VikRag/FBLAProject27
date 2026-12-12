import './navbar.css';

const Navbar = () => {
  return (
    <header className="navbar">
      <a className="navbar-brand" href="/">Resource Hub</a>
      <nav className="navbar-links" aria-label="Main navigation">
        <a className="navbar-button" href="/login">Login</a>
        <a className="navbar-button navbar-button-primary" href="/signup">Sign Up</a>
      </nav>
    </header>
  );
};

export default Navbar;