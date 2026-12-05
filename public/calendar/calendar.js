import { seed, state } from '../shared/state.js';
import { dateKey, dateLabel, empty, eventRow, eventSort, escapeHtml, taskRow } from '../shared/helpers.js?v=2';
import { taskLoadError, watchTasks } from '../shared/tasks.js';
import { eventLoadError, importEvent, saveEvent, watchEvents } from '../shared/events.js';

let selectedDate = new Date();
let sharedEvents = null;
const tasksByDate = new Map();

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
      const events = sharedEvents?.filter(event => event.date === key) || [];
      const tasks = tasksByDate.get(key) || [];
      const today = key === todayKey;
      const selected = key === selectedKey;
      const fullDate = dateLabel(key, { weekday: 'long', month: 'long', day: 'numeric' });
      const count = `${tasks.length} task${tasks.length === 1 ? '' : 's'} due, ${events.length} event${events.length === 1 ? '' : 's'}`;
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
  const events = sharedEvents?.filter(event => event.date === selectedKey).sort(eventSort);
  document.querySelector('#calendar-events').innerHTML =
    events ? (events.map(eventRow).join('') || empty('No events.')) : '';
  document.querySelector('#calendar-tasks').innerHTML =
    (tasksByDate.get(selectedKey) || []).map(taskRow).join('') || empty('No tasks due.');
}

function connectTasks() {
  const status = document.querySelector('#calendar-task-status');
  const taskList = document.querySelector('#calendar-tasks');
  const taskCount = document.querySelector('#task-count');

  void watchTasks((tasks, fromCache) => {
    tasksByDate.clear();
    for (const task of tasks) {
      if (!task.dueDate) continue;
      const due = tasksByDate.get(task.dueDate) || [];
      due.push(task);
      tasksByDate.set(task.dueDate, due);
    }
    taskCount.textContent = tasks.length || '';
    status.textContent = 'Waiting for live task updates…';
    status.hidden = !fromCache;
    taskList.hidden = fromCache && !tasks.length;
    renderCalendar();
  }, error => {
    tasksByDate.clear();
    taskCount.textContent = '';
    status.textContent = taskLoadError(error);
    status.hidden = false;
    taskList.hidden = true;
    renderCalendar();
  });
}

function connectEvents() {
  const status = document.querySelector('#calendar-event-status');
  const add = document.querySelector('#new-event');
  const importButton = document.querySelector('#import-events');
  const importStatus = document.querySelector('#import-event-status');
  const dialog = document.querySelector('#event-dialog');
  const form = document.querySelector('#event-form');
  const save = document.querySelector('#save-event');
  const formStatus = document.querySelector('#event-form-status');
  const demoIds = new Set(seed.events.map(event => event.id));
  const localEvents = Array.isArray(state.events) ? state.events.filter(event =>
    typeof event?.id === 'string' && event.id && !event.id.includes('/') && !demoIds.has(event.id)
  ) : [];
  const sharedIds = new Set();
  let importing = false;

  function pendingLocalEvents() {
    return localEvents.filter(event => !sharedIds.has(event.id));
  }

  function updateImportButton() {
    importButton.hidden = !pendingLocalEvents().length;
    importButton.disabled = add.disabled || importing;
  }

  add.addEventListener('click', () => {
    if (save.disabled || dialog.open) return;
    form.elements.date.value = dateKey(selectedDate);
    formStatus.textContent = '';
    dialog.showModal();
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (add.disabled || save.disabled) return;
    const data = new FormData(form);
    const title = data.get('title').trim();
    if (!title) {
      formStatus.textContent = 'Enter an event title.';
      return;
    }

    save.disabled = true;
    formStatus.textContent = 'Saving event…';
    try {
      await saveEvent({
        title,
        date: data.get('date'),
        time: data.get('time'),
        owner: data.get('owner').trim() || 'Team'
      });
      dialog.close();
      form.reset();
    } catch (error) {
      console.error('Could not save event.', error);
      formStatus.textContent = 'Could not save the event. Check your connection and Firebase access.';
    } finally {
      save.disabled = false;
    }
  });

  importButton.addEventListener('click', async () => {
    if (importButton.disabled) return;
    const pending = pendingLocalEvents();
    importing = true;
    updateImportButton();
    importStatus.textContent = 'Sharing local events…';
    try {
      for (const event of pending) {
        await importEvent({
          ...event,
          title: String(event.title ?? '').trim() || 'Untitled event',
          time: event.time || '',
          owner: event.owner || 'Team'
        });
        sharedIds.add(event.id);
      }
      importStatus.textContent = 'Local events shared.';
    } catch (error) {
      console.error('Could not import local events.', error);
      importStatus.textContent = 'Could not share every event. Try again to share the remaining events.';
    } finally {
      importing = false;
      updateImportButton();
    }
  });

  void watchEvents((events, fromCache) => {
    sharedEvents = fromCache && !events.length ? null : events;
    for (const event of events) sharedIds.add(event.id);
    status.textContent = 'Waiting for live calendar updates…';
    status.hidden = !fromCache;
    add.disabled = fromCache;
    updateImportButton();
    renderCalendar();
  }, error => {
    sharedEvents = null;
    status.textContent = eventLoadError(error);
    status.hidden = false;
    add.disabled = true;
    updateImportButton();
    renderCalendar();
  });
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
  document.querySelectorAll('[data-close-event]').forEach(button => {
    button.addEventListener('click', () => button.closest('dialog').close());
  });

  renderCalendar();
  connectTasks();
  connectEvents();
}

if (document.body.dataset.page === 'calendar') initCalendar();
