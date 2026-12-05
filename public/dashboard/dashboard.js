import { resetState, state } from '../shared/state.js';
import { initWhiteboardPreview } from '../whiteboard/whiteboard.js';
import { summarizePipeline } from '../pipeline/phases.js';
import { dateKey, empty, eventRow, eventSort, openTasks, taskRow } from '../shared/helpers.js?v=2';
import { watchPipeline } from '../shared/pipeline.js';
import { taskLoadError, watchTasks } from '../shared/tasks.js';

function renderTaskSummary(tasks, message = '') {
  const open = tasks ? openTasks(tasks) : [];
  const setText = (id, value) => {
    document.getElementById(id).textContent = value;
  };

  setText('open-task-count', tasks ? String(open.length) : '—');
  setText('task-count', tasks?.length || '');

  const now = new Date();
  const today = dateKey(now);
  now.setDate(now.getDate() + 7);
  const cutoff = dateKey(now);
  const overdue = open.filter(task => task.dueDate && task.dueDate < today).length;
  const dueSoon = open.filter(task => task.dueDate >= today && task.dueDate < cutoff).length;
  setText('overdue-count', tasks ? `${overdue} overdue · ${dueSoon} due in the next 7 days` : '');

  const list = document.querySelector('#dashboard-tasks');
  const status = document.querySelector('#dashboard-task-status');
  status.hidden = !message;
  status.textContent = message;
  list.innerHTML = tasks ? (open
    .sort((a, b) => (a.dueDate || 'z').localeCompare(b.dueDate || 'z'))
    .slice(0, 4)
    .map(taskRow)
    .join('') || empty('No open tasks.')) : '';
}

export function renderDashboard() {
  document.querySelector('#event-count').textContent = String(state.events.filter(event =>
    new Date(`${event.date}T${event.time || '12:00'}`) >= new Date()
  ).length);

  document.querySelector('#dashboard-events').innerHTML = state.events
    .slice()
    .sort(eventSort)
    .slice(0, 4)
    .map(eventRow)
    .join('') || empty('No upcoming events.');

  document.querySelector('#dashboard-date').textContent = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric'
  });
}

export function initDashboard() {
  renderDashboard();
  window.addEventListener('planner:statechange', renderDashboard);
  document.querySelector('#reset-data').addEventListener('click', () => {
    if (window.confirm('Reset all local demo data?')) resetState();
  });
  void initWhiteboardPreview(document.querySelector('#whiteboard-preview'));

  let phases = null;
  let pipelineTasks = null;
  let pipelineMessage = '';

  function renderPipelineProgress() {
    const summary = phases && pipelineTasks ? summarizePipeline(phases, pipelineTasks) : null;
    document.querySelector('#dashboard-progress').textContent = summary ? `${summary.percent}%` : '—';
    document.querySelector('#dashboard-progress-bar').style.width = `${summary?.percent ?? 0}%`;
    document.querySelector('#dashboard-stage').textContent = summary
      ? `${summary.completedPhases} of ${summary.stages.length} phases complete`
      : pipelineMessage;
  }

  void watchPipeline((records, fromCache) => {
    phases = fromCache && !records.length ? null : records;
    pipelineMessage = '';
    renderPipelineProgress();
  }, error => {
    console.error('Could not load project phases.', error);
    phases = null;
    pipelineMessage = 'Project phases unavailable';
    renderPipelineProgress();
  });

  void watchTasks((tasks, fromCache) => {
    pipelineTasks = fromCache && !tasks.length ? null : tasks;
    renderTaskSummary(
      pipelineTasks,
      fromCache ? 'Waiting for live task updates…' : ''
    );
    renderPipelineProgress();
  }, error => {
    pipelineTasks = null;
    renderTaskSummary(null, taskLoadError(error));
    renderPipelineProgress();
  });
}

if (document.body.dataset.page === 'dashboard') initDashboard();
