import { initWhiteboardPreview } from '../whiteboard/whiteboard.js';
import { summarizePipeline } from '../pipeline/phases.js';
import { dateKey, empty, eventRow, eventSort, openTasks, taskRow } from '../shared/helpers.js?v=2';
import { eventLoadError, watchEvents } from '../shared/events.js';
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

function renderSchedule(events, tasks, message) {
  const now = new Date();
  const today = dateKey(now);
  const currentTime = now.toTimeString().slice(0, 5);
  const end = new Date(now);
  end.setDate(end.getDate() + 7);
  const cutoff = dateKey(end);
  const inRange = date => date >= today && date < cutoff;
  const upcomingEvents = (events ?? []).filter(event => inRange(event.date) &&
    (event.date !== today || !event.time || event.time >= currentTime)
  );
  const dueTasks = openTasks(tasks ?? []).filter(task => inRange(task.dueDate)).map(task => ({
    date: task.dueDate, time: '', task
  }));

  document.querySelector('#event-count').textContent = events ? String(upcomingEvents.length) : '—';
  const status = document.querySelector('#dashboard-event-status');
  status.textContent = message;
  status.hidden = !message;
  document.querySelector('#dashboard-events').innerHTML = [...upcomingEvents, ...dueTasks]
    .sort(eventSort)
    .slice(0, 4)
    .map(item => item.task ? taskRow(item.task) : eventRow(item))
    .join('') || (message ? '' : empty('No upcoming events or task deadlines.'));

  document.querySelector('#dashboard-date').textContent = now.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric'
  });
}

export function initDashboard() {
  void initWhiteboardPreview(document.querySelector('#whiteboard-preview'));

  let phases = null;
  let pipelineTasks = null;
  let pipelineMessage = '';
  let events = null;
  let eventsMessage = 'Loading shared calendar…';
  let tasksMessage = 'Loading shared tasks…';

  function updateSchedule() {
    renderSchedule(events, pipelineTasks, eventsMessage || tasksMessage);
  }

  updateSchedule();
  void watchEvents((records, fromCache) => {
    events = fromCache && !records.length ? null : records;
    eventsMessage = fromCache ? 'Waiting for live calendar updates…' : '';
    updateSchedule();
  }, error => {
    events = null;
    eventsMessage = eventLoadError(error);
    updateSchedule();
  });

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
    tasksMessage = fromCache ? 'Waiting for live task updates…' : '';
    renderTaskSummary(pipelineTasks, tasksMessage);
    renderPipelineProgress();
    updateSchedule();
  }, error => {
    pipelineTasks = null;
    tasksMessage = taskLoadError(error);
    renderTaskSummary(null, tasksMessage);
    renderPipelineProgress();
    updateSchedule();
  });
}

if (document.body.dataset.page === 'dashboard') initDashboard();
