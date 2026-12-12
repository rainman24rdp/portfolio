// Registry entries are bundled for browsers. Never include credentials or private data.
// Use a unique id (letters, digits, hyphens or underscores) and a React Component for each experiment. See README.
export const experiments = [];

export const statusLabels = {
  active: { label: 'Active', color: '#00734e' },
  wip: { label: 'In progress', color: '#985100' },
  idea: { label: 'Ideas', color: '#6840b3' },
  archived: { label: 'Archived', color: '#596271' },
};
