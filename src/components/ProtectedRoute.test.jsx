import { act, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { AuthProvider } from '../contexts/AuthContext';
import ProtectedRoute from './ProtectedRoute';

const auth = vi.hoisted(() => ({ check: vi.fn() }));
vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      onAuthStateChange(callback) {
        auth.change = user => callback('SIGNED_IN', user && { user });
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      }
    },
    from: table => {
      expect(table).toBe('portfolio_admins');
      return { select: () => ({ eq: () => ({ maybeSingle: auth.check }) }) };
    }
  }
}));

function mount() {
  render(
    <MemoryRouter initialEntries={['/admin']}>
      <AuthProvider>
        <Routes>
          <Route path="/admin" element={<ProtectedRoute>Private content</ProtectedRoute>} />
          <Route path="/login" element="Login" />
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

it('waits for session initialization and redirects guests', () => {
  mount();
  expect(screen.getByRole('status')).toBeInTheDocument();
  act(() => auth.change(null));
  expect(screen.getByText('Login')).toBeInTheDocument();
});

it.each([
  [{ data: null }, 'Admin access required'],
  [{ data: { user_id: 'other' } }, 'Admin access required'],
  [{ error: new Error('Offline') }, 'Unable to verify access']
])('fails closed without a verified matching membership (%j)', async (result, message) => {
  auth.check.mockResolvedValueOnce(result);
  mount();
  act(() => auth.change({ id: 'user', user_metadata: { admin: true } }));
  expect(await screen.findByText(message)).toBeInTheDocument();
  expect(screen.queryByText('Private content')).toBeNull();
});

it('clears private content on logout', async () => {
  auth.check.mockResolvedValueOnce({ data: { user_id: 'admin' } });
  mount();
  act(() => auth.change({ id: 'admin' }));
  expect(await screen.findByText('Private content')).toBeInTheDocument();
  act(() => auth.change(null));
  expect(screen.queryByText('Private content')).toBeNull();
});

it('ignores a stale admin result after switching accounts', async () => {
  const pending = Promise.withResolvers();
  auth.check.mockReturnValueOnce(pending.promise).mockResolvedValueOnce({ data: null });
  mount();
  act(() => auth.change({ id: 'admin' }));
  act(() => auth.change({ id: 'ordinary' }));
  await act(async () => pending.resolve({ data: { user_id: 'admin' } }));
  expect(await screen.findByText('Admin access required')).toBeInTheDocument();
});
it('rechecks membership on focus and removes revoked access', async () => {
  auth.check.mockResolvedValueOnce({ data: { user_id: 'admin' } }).mockResolvedValueOnce({ data: null });
  mount();
  act(() => auth.change({ id: 'admin' }));
  expect(await screen.findByText('Private content')).toBeInTheDocument();
  act(() => window.dispatchEvent(new Event('focus')));
  expect(await screen.findByText('Admin access required')).toBeInTheDocument();
  expect(screen.queryByText('Private content')).toBeNull();
});
