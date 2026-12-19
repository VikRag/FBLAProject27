import { fireEvent, render, screen } from '@testing-library/react';
import App from './App';
import Navbar from './components/common/navbar/navbar';

test('renders the welcome page navigation', () => {
  render(<App />);
  expect(screen.getByRole('heading', { name: /welcome/i })).toBeTruthy();
  expect(screen.getByText(/choose an area to continue/i)).toBeTruthy();
});

test('shows the signed-in account menu and logs out on request', () => {
  const onLogout = jest.fn();
  render(<Navbar accountName="Taylor" onLogout={onLogout} />);

  expect(screen.getByRole('button', { name: /taylor/i })).toBeTruthy();
  expect(screen.queryByRole('link', { name: /log in|sign up/i })).toBeNull();
  expect(screen.queryByRole('button', { name: /log out/i })).toBeNull();

  fireEvent.click(screen.getByRole('button', { name: /taylor/i }));
  fireEvent.click(screen.getByRole('button', { name: /log out/i }));

  expect(onLogout).toHaveBeenCalledTimes(1);
});
