import { afterEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { experiments } from '../../config/experiments';
import Lab from './Lab';

vi.mock('../../config/experiments', async importOriginal => ({
  ...await importOriginal(),
  experiments: [],
}));

afterEach(() => { experiments.length = 0; });

function mount(path = '/lab') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/lab/*" element={<Lab />} />
        <Route path="/admin" element="Admin dashboard" />
      </Routes>
    </MemoryRouter>
  );
}

it('handles an empty registry and lets an admin return from an unknown route', () => {
  mount('/lab/unknown');
  expect(screen.getByText('No experiments yet')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('link', { name: /Admin/ }));
  expect(screen.getByText('Admin dashboard')).toBeInTheDocument();
});

it('groups registry entries and routes their cards and navigation links', () => {
  experiments.push({
    id: 'demo', name: 'Gallery demo', status: 'wip', description: 'A test',
    tags: ['photos'], requiresBackend: true, Component: () => <h1>Demo page</h1>
  });
  mount();
  expect(screen.getByRole('heading', { name: 'In progress' })).toBeInTheDocument();
  expect(screen.getByText('photos')).toBeInTheDocument();
  expect(screen.getAllByText('1')).toHaveLength(2);
  fireEvent.click(screen.getByRole('heading', { name: 'Gallery demo' }));
  expect(screen.getByText('Demo page')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('link', { name: 'Dashboard' }));
  expect(screen.getByRole('heading', { name: 'Parm AI Labs' })).toBeInTheDocument();
});
