import { auth } from '../auth.js';
import { createId, resetState, saveState, state } from '../shared/state.js';
import { dateLabel, empty, eventRow, eventSort, escapeHtml, getTaskStatus, taskRow } from '../shared/helpers.js';

let selectedDate = new Date();
const tasksByDate = new Map();

function dateKey(date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function getWeekStart(date) {
  const start = new Date(date);
  start.setDate(start.getDate() - start.getDay());
  start.setHours(12, 0, 0, 0);
  return start;
}

function renderCalendar() {
  const grid = document.querySelector('#calendar-grid');
  if (!grid) return;

  const start = getWeekStart(selectedDate);
  const days = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(start);
    day.setDate(day.getDate() + index);
    return day;
  });

  const label = document.querySelector('#calendar-label');
  if (label) {
    label.textContent = `${dateLabel(dateKey(days[0]), { month: 'short', day: 'numeric' })} – ${dateLabel(dateKey(days[6]), { month: 'short', day: 'numeric', year: 'numeric' })}`;
  }

  const selectedKey = dateKey(selectedDate);
  const todayKey = dateKey(new Date());
  const focusedDay = grid.contains(document.activeElement) ? document.activeElement.dataset.date : null;
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  grid.innerHTML = names.map(name => `<div class="calendar-day-name">${name}</div>`).join('') +
    days.map(day => {
      const key = dateKey(day);
      const events = state.events.filter(event => event.date === key);
      const tasks = tasksByDate.get(key) || [];
      const today = key === todayKey;
      const selected = key === selectedKey;
      const fullDate = dateLabel(key, { weekday: 'long', month: 'long', day: 'numeric' });
      const count = `${tasks.length} task${tasks.length === 1 ? '' : 's'} due`;
      return `
        <button type="button" class="calendar-day ${selected ? 'selected' : ''} ${today ? 'today' : ''}"
          data-date="${key}" aria-pressed="${selected}" ${today ? 'aria-current="date"' : ''}
          aria-label="${escapeHtml(`${fullDate}, ${count}`)}">
          <span class="day-number">${day.getDate()}</span>
          ${events.map(item => `<span class="day-event">${escapeHtml(item.title)}</span>`).join('')}
          ${tasks.map(task => `<span class="day-task" title="${escapeHtml(task.title)}">Due · ${escapeHtml(task.title)}</span>`).join('')}
          ${tasks.length ? `<span class="day-task-count">${tasks.length} due</span>` : ''}
        </button>
      `;
    }).join('');
  if (focusedDay) grid.querySelector(`[data-date="${focusedDay}"]`)?.focus();

  document.querySelector('#calendar-selected-date').textContent = dateLabel(selectedKey, {
    weekday: 'long', month: 'long', day: 'numeric'
  });
  const events = state.events.filter(event => event.date === selectedKey).sort(eventSort);
  document.querySelector('#calendar-events').innerHTML =
    events.map(eventRow).join('') || empty('No events.');
  document.querySelector('#calendar-tasks').innerHTML =
    (tasksByDate.get(selectedKey) || []).map(taskRow).join('') || empty('No tasks due.');
}

async function connectTasks() {
  const status = document.querySelector('#calendar-task-status');
  const taskList = document.querySelector('#calendar-tasks');
  const taskCount = document.querySelector('#task-count');

  function reportError(error) {
    console.error('Could not load calendar tasks.', error);
    tasksByDate.clear();
    taskCount.textContent = '';
    status.textContent = error.code === 'permission-denied'
      ? 'Your account does not have permission to read shared tasks.'
      : 'Could not load shared tasks. Refresh to try again.';
    status.hidden = false;
    taskList.hidden = true;
    renderCalendar();
  }

  try {
    await auth.authStateReady();
    if (!auth.currentUser) return;
    const { collection, getFirestore, onSnapshot } =
      await import('https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js');
    const tasks = collection(getFirestore(auth.app), 'tasks');
    onSnapshot(tasks, { includeMetadataChanges: true }, snapshot => {
      tasksByDate.clear();
      snapshot.forEach(record => {
        const task = record.data();
        if (!task.dueDate) return;
        const due = tasksByDate.get(task.dueDate) || [];
        due.push({
          ...task,
          title: task.title || 'Untitled task',
          assignee: task.assignee || 'Unassigned',
          status: getTaskStatus(task)
        });
        tasksByDate.set(task.dueDate, due);
      });
      taskCount.textContent = snapshot.size || '';
      status.textContent = 'Waiting for live task updates…';
      status.hidden = !snapshot.metadata.fromCache;
      taskList.hidden = snapshot.metadata.fromCache && !snapshot.size;
      renderCalendar();
    }, reportError);
  } catch (error) {
    reportError(error);
  }
}

function showEventDialog() {
  const dialog = document.querySelector('#event-dialog');
  if (dialog && !dialog.open) dialog.showModal();
}

export function initCalendar() {
  document.querySelector('#previous-week')?.addEventListener('click', () => {
    selectedDate.setDate(selectedDate.getDate() - 7);
    renderCalendar();
  });
  document.querySelector('#next-week')?.addEventListener('click', () => {
    selectedDate.setDate(selectedDate.getDate() + 7);
    renderCalendar();
  });
  document.querySelector('#calendar-grid')?.addEventListener('click', event => {
    const day = event.target.closest('.calendar-day');
    if (!day) return;
    selectedDate = new Date(`${day.dataset.date}T12:00:00`);
    renderCalendar();
  });
  document.addEventListener('click', event => {
    if (event.target.closest('[data-action="new-event"]')) showEventDialog();
  });
  document.querySelector('#reset-data')?.addEventListener('click', () => {
    if (window.confirm('Reset all local demo data?')) resetState();
  });
  document.querySelectorAll('[data-close-event]').forEach(button => {
    button.addEventListener('click', () => button.closest('dialog').close());
  });

  const form = document.querySelector('#event-form');
  form?.addEventListener('submit', event => {
    event.preventDefault();
    const data = new FormData(form);
    state.events.push({
      id: createId('event'),
      title: data.get('title').trim(),
      date: data.get('date'),
      time: data.get('time'),
      owner: data.get('owner').trim() || 'Team'
    });
    saveState();
    form.closest('dialog').close();
    form.reset();
  });

  renderCalendar();
  window.addEventListener('planner:statechange', renderCalendar);
  void connectTasks();
}

if (document.body.dataset.page === 'calendar') initCalendar();
