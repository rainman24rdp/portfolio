import { it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from '../../../contexts/AuthContext';
import Lab from '../Lab';

vi.mock('../../../lib/supabase', () => ({
  supabase: { auth: { onAuthStateChange(callback) {
    callback('INITIAL_SESSION', { user: { id: 'fixture' } });
    return { data: { subscription: { unsubscribe() {} } } };
  } } },
}));

it('records both priorities by default and hides the prediction until an independent choice', async () => {
  render(<AuthProvider><MemoryRouter initialEntries={['/lab/personal-memory-engine']}>
    <Routes><Route path="/lab/*" element={<Lab />} /></Routes>
  </MemoryRouter></AuthProvider>);
  const click = text => fireEvent.click(screen.getByText(text));
  const fill = (name, value) => fireEvent.change(screen.getByLabelText(name), { target: { value } });
  click('Start demo →');
  fill('What should you remember?', 'Use local archives');
  fill(/Topics/, 'archives');
  click('Save memory');
  click('05 Twin');
  fill(/Topics/, 'archives');
  click('Lock prediction');
  expect(screen.queryByText(/Predicted Privacy/)).toBeNull();
  click('Choose Speed');
  expect(await screen.findByText('You chose Speed · Predicted Privacy')).toBeVisible();
  expect(screen.getByText('Use local archives')).toBeVisible();
});

it('shows the supporting notes and can follow a connection to another center', () => {
  render(<AuthProvider><MemoryRouter initialEntries={['/lab/personal-memory-engine']}>
    <Routes><Route path="/lab/*" element={<Lab />} /></Routes>
  </MemoryRouter></AuthProvider>);
  fireEvent.click(screen.getByText('Start demo →'));
  fireEvent.click(screen.getByRole('button', { name: 'Person Maya, 1 memory' }));
  const sources = screen.getByRole('region', { name: 'Source memories' });
  expect(sources).toHaveTextContent('Chicago trip');
  expect(sources).not.toHaveTextContent('Archive project');
  fireEvent.click(screen.getByText('Explore Maya →'));
  expect(screen.getByLabelText('Explore from')).toHaveValue('Person:maya');
});
