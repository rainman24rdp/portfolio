import Memory from '../pages/lab/memory/Memory';

// Public-safe research plans only. See docs/parm-ai-labs for promotion criteria.
export const experiments = [
  {
    number: '01', id: 'autonomous-research-lab', name: 'Autonomous Research Lab',
    status: 'idea', phase: 2, tags: ['reproduction', 'benchmarks'],
    description: 'Turn a published claim into a repeatable experiment.',
    question: 'Can a researcher reproduce a finding and improve on it under the same compute budget?',
    method: 'Select one open paper with code and data. Freeze the baseline, generate a reproduction script, then vary one parameter across matched seeds.',
    measure: 'Report deviation from the paper, variation across seeds, compute used and failed attempts. Propose the next test only after recording the baseline.',
  },
  {
    number: '02', id: 'pocket-software-engineer', name: 'Pocket Software Engineer',
    status: 'idea', phase: 1, tags: ['messaging', 'code review'],
    description: 'Take one small change from a phone message to a tested patch.',
    question: 'How much of the software development lifecycle can be accomplished through natural conversation?',
    method: 'Send one request to an isolated coding agent with a disposable repository. Return the patch and independent test verdict to the same private conversation. Stop before pushing.',
    measure: 'Compare with a manual edit on the same task. Count passing checks, human interventions, elapsed time, cost and writes outside the allowed file.',
  },
  {
    number: '03', id: 'personal-memory-engine', name: 'Personal Memory Engine',
    Component: Memory, status: 'wip', phase: 3, tags: ['retrieval', 'privacy'],
    description: 'Explore your context graph and trace connections to saved memories.',
    question: 'How little information can a system retain while still resurfacing useful context?',
    method: 'Compare keyword search and semantic retrieval on synthetic notes, screenshots, links and transcripts. Delete selected sources and repeat the queries.',
    measure: 'Score relevant items in the first five results, storage retained and any recall of deleted material.',
  },
  {
    number: '04', id: 'agent-society', name: 'Agent Society',
    status: 'idea', phase: 3, tags: ['delegation', 'consensus'],
    description: 'Study how independent agents handle disagreement.',
    question: 'When does a team outperform a single agent with the same budget?',
    method: 'Give a solo agent and a planner, solver and critic the same tasks. Separate their memories and compare delegation with consensus voting.',
    measure: 'Compare blinded task scores, cost, latency and how often discussion overturns a correct answer.',
  },
  {
    number: '05', id: 'digital-twin', name: 'Digital Twin',
    Component: Memory, status: 'wip', phase: 4, tags: ['preferences', 'prediction'],
    description: 'Predict the founder’s choices before seeing the decision.',
    question: 'Can past decisions predict new technical and prioritization tradeoffs?',
    method: 'Use consented examples to predict choices on later scenarios. Seal each prediction before the founder decides independently.',
    measure: 'Compare agreement against a majority-choice baseline by decision type. Track confidence on misses.',
  },
  {
    number: '06', id: 'autonomous-startup-studio', name: 'Autonomous Startup Studio',
    status: 'idea', phase: null, tags: ['markets', 'validation'],
    description: 'Rank customer problems by evidence of unmet demand.',
    question: 'Which signals identify opportunities worth prototyping?',
    method: 'Group public pain points, check competing solutions and rank hypotheses before reviewing held-out customer evidence. Keep prototypes private.',
    measure: 'Compare the top three opportunities with a frequency ranking using independent evidence of willingness to pay.',
  },
  {
    number: '07', id: 'mcp-discovery', name: 'MCP Discovery & Evaluation Lab',
    status: 'idea', phase: 2, tags: ['MCP', 'reliability'],
    description: 'Measure whether models can discover and use the right tool.',
    question: 'Which tool descriptions and schemas improve reliable selection across models?',
    method: 'Replay matched tasks against owned test servers with fixed OAuth fixtures. Change one description at a time and include tasks requiring no tool.',
    measure: 'Separate selection accuracy, valid arguments, authorization failures, completion rate and latency by model and server version.',
  },
  {
    number: '08', id: 'self-improving-agent', name: 'Self-Improving Agent',
    status: 'idea', phase: 3, tags: ['evaluation', 'regression'],
    description: 'Use failed runs to propose reversible changes.',
    question: 'Do improvements generalize beyond the examples that prompted them?',
    method: 'Generate one versioned prompt, skill, routing or retrieval change from development traces. Have a separate evaluator compare it to the frozen version on hidden cases.',
    measure: 'Track held-out gains, regressions, cost and successful rollback. Require human review before adoption.',
  },
  {
    number: '09', id: 'predictive-intelligence', name: 'Predictive Intelligence Engine',
    status: 'idea', phase: 3, tags: ['forecasting', 'calibration'],
    description: 'Keep a dated record of forecasts and their outcomes.',
    question: 'Does feedback improve probability estimates over time?',
    method: 'Lock the probability, timestamp, evidence, assumptions, deadline and resolution rule before each binary event. Append the outcome separately.',
    measure: 'Compare mean squared probability error (Brier score) with a base-rate forecast and inspect calibration across time windows.',
  },
  {
    number: '10', id: 'project-gengar', name: 'Project Gengar',
    status: 'idea', phase: 4, tags: ['continuity', 'interaction'],
    description: 'Explore a personal companion that notices unfinished work.',
    question: 'When is a proactive reminder more useful than waiting for a request?',
    method: 'Combine validated recall and task tracking on simulated projects. Compare on-demand answers with suggested reminders during permitted hours.',
    measure: 'Count useful reminders, interruptions, missed commitments and references to stale context.',
  },
];

export const statusLabels = {
  active: { label: 'Active', color: '#00734e' },
  wip: { label: 'In progress', color: '#985100' },
  idea: { label: 'Proposed', color: '#6840b3' },
  archived: { label: 'Archived', color: '#596271' },
};
