import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import { ForgotPassword, ResetPassword } from './PasswordRecovery';
import { getRecovery, clearRecovery, supabase } from '../lib/supabase';

vi.mock('../lib/supabase', () => ({
  supabase: { auth: { resetPasswordForEmail: vi.fn() } },
  getRecovery: vi.fn(),
  clearRecovery: vi.fn(),
}));

beforeEach(() => vi.resetAllMocks());

it('requests an email link that returns to the current deployment', async () => {
  const request = supabase.auth.resetPasswordForEmail.mockResolvedValue({ error: null });
  render(<MemoryRouter><ForgotPassword /></MemoryRouter>);
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'owner@example.com' } });
  fireEvent.click(screen.getByText('Send reset link'));
  expect(await screen.findByRole('status')).toHaveTextContent('If that email belongs');
  expect(request).toHaveBeenCalledWith('owner@example.com', {
    redirectTo: window.location.origin + '/reset-password'
  });
});

it('allows a retry without revealing a provider error', async () => {
  supabase.auth.resetPasswordForEmail.mockResolvedValue({ error: new Error('private detail') });
  render(<MemoryRouter><ForgotPassword /></MemoryRouter>);
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'owner@example.com' } });
  fireEvent.click(screen.getByText('Send reset link'));
  expect(await screen.findByRole('alert')).toHaveTextContent('try again');
  expect(screen.getByText('Send reset link')).toBeEnabled();
});

function mount(auth) {
  getRecovery.mockResolvedValue(auth);
  render(
    <MemoryRouter initialEntries={['/reset-password']}>
      <Routes>
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/login" element="Sign in again" />
      </Routes>
    </MemoryRouter>
  );
}

it('requires a recovery session', async () => {
  mount(null);
  expect(await screen.findByRole('alert')).toHaveTextContent('expired');
  expect(screen.queryByLabelText('New password')).toBeNull();
});

it('requires matching passwords and signs out after a successful change', async () => {
  const auth = { updateUser: vi.fn().mockResolvedValue({ error: null }), signOut: vi.fn().mockResolvedValue({}) };
  mount(auth);
  fireEvent.change(await screen.findByLabelText('New password'), { target: { value: 'first-test-value' } });
  const confirmation = screen.getByLabelText('Confirm new password');
  fireEvent.change(confirmation, { target: { value: 'second-test-value' } });
  fireEvent.click(screen.getByText('Save new password'));
  expect(screen.getByRole('alert')).toHaveTextContent('do not match');
  expect(auth.updateUser).not.toHaveBeenCalled();
  fireEvent.change(confirmation, { target: { value: 'first-test-value' } });
  fireEvent.click(screen.getByText('Save new password'));
  expect(await screen.findByText('Sign in again')).toBeInTheDocument();
  expect(auth.updateUser).toHaveBeenCalledWith({ password: 'first-test-value' });
  expect(clearRecovery).toHaveBeenCalled();
  expect(auth.signOut).toHaveBeenCalled();
});
