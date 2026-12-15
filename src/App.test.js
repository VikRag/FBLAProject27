import { render, screen } from '@testing-library/react';
import App from './App';

test('renders the welcome page navigation', () => {
  render(<App />);
  expect(screen.getByRole('heading', { name: /welcome/i })).toBeTruthy();
  expect(screen.getByText(/choose an area to continue/i)).toBeTruthy();
});
