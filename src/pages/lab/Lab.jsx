import { Navigate, Routes, Route } from 'react-router-dom';
import { experiments, statusLabels } from '../../config/experiments';
import ExperimentCard from '../../components/lab/ExperimentCard';
import LabLayout from '../../components/lab/LabLayout';
import './Lab.css';

function Dashboard() {
  const groups = Object.entries(statusLabels).map(([key, status]) => ({
    ...status,
    items: experiments.filter(item => item.status === key),
  }));

  return (
    <div className="lab-dashboard">
      <header className="lab-header">
        <div className="lab-header-content">
          <h1>Experiment Lab</h1>
          <p>Track ideas, prototypes and active projects.</p>
        </div>
      </header>
      <div className="lab-stats">
        {[{ label: 'Total', items: experiments }, ...groups].map(({ label, items, color }) => (
          <div className="lab-stat" key={label}>
            <span className="lab-stat-value" style={{ color }}>{items.length}</span>
            <span className="lab-stat-label">{label}</span>
          </div>
        ))}
      </div>
      {groups.filter(group => group.items.length).map(({ label, items, color }) => (
        <section className="lab-section" key={label}>
          <h2><span className="section-status" style={{ background: color }} />{label}</h2>
          <div className="experiments-grid">
            {items.map(item => <ExperimentCard key={item.id} experiment={item} />)}
          </div>
        </section>
      ))}
      {!experiments.length && (
        <div className="lab-empty">
          <svg aria-hidden="true" width="44" height="44" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24">
            <path d="M8 3h8M10 3v6L4 19q-1 2 2 2h12q3 0 2-2L14 9V3M7 15h10" />
          </svg>
          <h2>No experiments yet</h2>
          <p>Add a project in <code>src/config/experiments.js</code> to see it here.</p>
        </div>
      )}
    </div>
  );
}

export default function Lab() {
  return (
    <LabLayout>
      <Routes>
        <Route index element={<Dashboard />} />
        {experiments.map(({ id, Component }) => (
          <Route key={id} path={id} Component={Component} />
        ))}
        <Route path="*" element={<Navigate to="/lab" replace />} />
      </Routes>
    </LabLayout>
  );
}
