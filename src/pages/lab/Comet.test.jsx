import { expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { CometPanel, CometConsent } from './Comet';

vi.mock('../../lib/supabase', () => ({
  supabase: { rpc: vi.fn(), auth: { oauth: { getAuthorizationDetails: vi.fn(), approveAuthorization: vi.fn() } } },
}));
const id = 'fdfb1002-6b95-41ad-9434-67c3be299950';
const consent = () => render(<MemoryRouter initialEntries={['/oauth/consent?authorization_id=' + id]}><CometConsent/></MemoryRouter>);
beforeEach(() => {
  vi.clearAllMocks();
  supabase.rpc.mockResolvedValue({ data: { clients: ['enrolled'], receipts: [] } });
});
it('shows a receipt only when returned by the database', async () => {
  render(<CometPanel/>);
  expect(await screen.findByText(/No committed receipts/)).toBeVisible();
  supabase.rpc.mockResolvedValueOnce({ data: { clients: ['enrolled'], receipts: [
    { id, body: 'synthetic comet note', created_at: '2026-12-12T00:00:00Z', event_id: 'fixture' },
  ] } });
  fireEvent.click(screen.getByText('Refresh receipts'));
  expect(await screen.findByText(id)).toBeVisible();
  expect(screen.getByText('synthetic comet note')).toBeVisible();
});
it('rejects an unknown client', async () => {
  supabase.auth.oauth.getAuthorizationDetails.mockResolvedValue({ data: { authorization_id: id, client: { id: 'unknown' } } });
  consent();
  expect(await screen.findByRole('alert')).toBeVisible();
  expect(screen.queryByRole('button')).toBeNull();
});
it('requires an explicit click and rejects a foreign redirect', async () => {
  const api = supabase.auth.oauth;
  api.getAuthorizationDetails.mockResolvedValue({ data: {
    authorization_id: id, client: { id: 'enrolled', name: 'Staging' }, scope: 'openid',
  } });
  api.approveAuthorization.mockResolvedValue({ data: { redirect_url: 'https://example.invalid' } });
  consent();
  const button = await screen.findByText('Allow staging access');
  expect(api.approveAuthorization).not.toHaveBeenCalled();
  fireEvent.click(button);
  await waitFor(() => expect(api.approveAuthorization).toHaveBeenCalledWith(id, { skipBrowserRedirect: true }));
  expect(await screen.findByRole('alert')).toBeVisible();
});
