import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { AuthContext } from '../contexts/useAuth';
import Login from './Login';

function Destination() {
  return <p>{useLocation().pathname}</p>;
}

it.each([
  ['/lab/photo_demo', '/lab/photo_demo'],
  ['//other.example', '/admin'],
  ['/about', '/admin'],
])('handles the return path %s after login', async (from, expected) => {
  const signIn = vi.fn().mockResolvedValue({});
  render(
    <MemoryRouter initialEntries={[{ pathname: '/login', state: { from } }]}>
      <AuthContext.Provider value={{ signIn }}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="*" element={<Destination />} />
        </Routes>
      </AuthContext.Provider>
    </MemoryRouter>
  );
  fireEvent.submit(screen.getByLabelText('Email').form);
  expect(await screen.findByText(expected, {}, { timeout: 2500 })).toBeInTheDocument();
});
