import { expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { experiments, statusLabels } from '../../config/experiments';
import Lab from './Lab';

it('gives every brief a distinct route and a readable evaluation plan', () => {
  expect(new Set(experiments.map(item => item.id)).size).toBe(experiments.length);
  render(
    <MemoryRouter initialEntries={['/lab']}>
      <Routes><Route path="/lab/*" element={<Lab />} /></Routes>
    </MemoryRouter>
  );
  for (const item of experiments.filter(item => !item.Component)) {
    const card = screen.getByRole('heading', { name: item.name });
    expect(card.closest('a')).toHaveAttribute('href', '/lab/' + item.id);
    fireEvent.click(card);
    const phase = item.phase ? 'Phase ' + item.phase : 'Unscheduled';
    expect(screen.getByText([item.number, statusLabels[item.status].label, phase].join(' · '))).toBeVisible();
    for (const text of [item.question, item.method, item.measure]) {
      expect(screen.getByText(text)).toBeVisible();
    }
    fireEvent.click(screen.getByRole('link', { name: /All experiments/ }));
  }
});
