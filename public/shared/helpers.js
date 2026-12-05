import { STATUSES, STATUS_LABELS, state } from './state.js';

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>\'"]/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    "'": '&#39;',
    '"': '&quot;'
  }[character]));
}

export function dateLabel(
  value,
  options = { month: 'short', day: 'numeric' }
) {
  if (!value) return 'No date';
  return new Date(`${value}T12:00:00`).toLocaleDateString(undefined, options);
}

export function dateKey(date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function formatStatus(status) {
  return STATUS_LABELS[status] || status;
}

export function getTaskStatus(task) {
  return [task.stageId, task.status].find(status => STATUSES.includes(status)) || STATUSES[0];
}

export function pipelineProgress(tasks) {
  const completed = tasks.length - openTasks(tasks).length;
  return tasks.length ? Math.round((completed / tasks.length) * 100) : 0;
}

export function openTasks(tasks = state.tasks) {
  return tasks.filter(task => task.status !== 'COMPLETE');
}

export function eventSort(a, b) {
  return `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`);
}

export function empty(message) {
  return `<p class="muted">${escapeHtml(message)}</p>`;
}

export function taskRow(task) {
  return `
    <div class="task-row">
      <i class="status-dot ${task.status}"></i>
      <div class="task-row-main">
        <strong>${escapeHtml(task.title)}</strong>
        <small>${escapeHtml(task.assignee)} · ${dateLabel(task.dueDate)}</small>
      </div>
      <span class="badge ${task.status}">${formatStatus(task.status)}</span>
    </div>
  `;
}

export function eventRow(event) {
  return `
    <div class="event-row">
      <div class="event-date">
        <strong>${dateLabel(event.date, {
          weekday: 'short', month: 'short', day: 'numeric'
        })}</strong>
      </div>
      <div class="event-row-main">
        <strong>${escapeHtml(event.title)}</strong>
        <small>${escapeHtml(event.time || 'All day')} · ${escapeHtml(event.owner || 'Team')}</small>
      </div>
    </div>
  `;
}
