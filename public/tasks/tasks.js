import { escapeHtml, formatStatus } from '../shared/helpers.js';
import { STATUSES } from '../shared/state.js';

const newTaskButton = document.querySelector('[data-action="new-task"]');
const dialog = document.querySelector('#task-dialog');
const form = document.querySelector('#task-form');
const createButton = form.querySelector('[type="submit"]');
const formMessage = document.querySelector('#task-form-message');
const saveStatus = document.querySelector('#save-status');
const taskColumns = document.querySelector('#task-columns');
const taskCount = document.querySelector('#task-count');
const search = document.querySelector('#task-search');
const filter = document.querySelector('#task-filter');
let auth;
let firestore;
let tasksCol;
let tasks = [];

function nextStage(stage) {
  return STATUSES[(STATUSES.indexOf(stage) + 1) % STATUSES.length];
}

function taskCard(task) {
  return `
    <article class="column-task">
      <h3>${escapeHtml(task.title)}</h3>
      <p>${escapeHtml(task.description || 'No description')}</p>
      <footer>
        <span>${escapeHtml(task.assignee || 'Unassigned')} · ${escapeHtml(task.dueDate || 'No date')}</span>
        <button type="button" class="text-button" data-advance="${escapeHtml(task.id)}"
          title="Move to ${formatStatus(nextStage(task.stageId))}">
          ${task.stageId === 'COMPLETE' ? '↶ Reopen' : 'Advance →'}
        </button>
      </footer>
    </article>
  `;
}

function renderTasks() {
  const query = search.value.trim().toLowerCase();
  const filtered = tasks.filter(task => {
    const searchable = [task.title, task.description, task.assignee].join(' ').toLowerCase();
    return searchable.includes(query) && (filter.value === 'ALL' || task.stageId === filter.value);
  });

  taskColumns.innerHTML = STATUSES.map(stage => {
    const inStage = filtered.filter(task => task.stageId === stage);
    return `
      <section class="task-column">
        <div class="column-heading">
          <span>${formatStatus(stage)}</span>
          <span>${inStage.length}</span>
        </div>
        <div class="task-list">${inStage.map(taskCard).join('')}</div>
      </section>
    `;
  }).join('');
  taskCount.textContent = tasks.length;
}

function reportError(error, action) {
  console.error(`Could not ${action}:`, error);
  if (error.code === 'permission-denied') {
    return `Your account does not have permission to ${action}.`;
  }
  return `Could not ${action}. Check your connection and try again.`;
}

async function loadTasks() {
  try {
    const snapshot = await firestore.getDocs(tasksCol);
    tasks = snapshot.docs.map(record => {
      const task = record.data();
      const stageId = [task.stageId, task.status].find(stage => STATUSES.includes(stage)) || STATUSES[0];
      return { ...task, id: record.id, stageId };
    });
    renderTasks();
    saveStatus.textContent = 'Synced to Firestore';
  } catch (error) {
    saveStatus.textContent = reportError(error, 'load tasks');
  }
}

function showFormMessage(message) {
  formMessage.textContent = message;
  formMessage.hidden = !message;
}

async function createTask(event) {
  event.preventDefault();
  if (createButton.disabled || !auth?.currentUser) return;

  const data = new FormData(form);
  const title = data.get('title').trim();
  if (!title) {
    showFormMessage('Enter a task title.');
    form.elements.title.focus();
    return;
  }

  createButton.disabled = true;
  newTaskButton.disabled = true;
  showFormMessage('Saving task…');
  saveStatus.textContent = 'Saving task…';
  try {
    await firestore.addDoc(tasksCol, {
      title,
      description: data.get('description'),
      assignee: data.get('assignee') || 'Unassigned',
      dueDate: data.get('dueDate'),
      stageId: data.get('stageId') || STATUSES[0],
      createdAt: Date.now()
    });
  } catch (error) {
    const message = reportError(error, 'create tasks');
    if (dialog.open) showFormMessage(message);
    saveStatus.textContent = message;
    return;
  } finally {
    createButton.disabled = false;
    newTaskButton.disabled = false;
  }

  if (dialog.open) dialog.close();
  form.reset();
  saveStatus.textContent = 'Task saved';
  await loadTasks();
}

async function advanceTask(event) {
  const button = event.target.closest('[data-advance]');
  if (!button || button.disabled || !auth?.currentUser) return;
  const task = tasks.find(item => item.id === button.dataset.advance);
  if (!task) return;

  button.disabled = true;
  try {
    await firestore.updateDoc(firestore.doc(tasksCol, task.id), { stageId: nextStage(task.stageId) });
    await loadTasks();
  } catch (error) {
    saveStatus.textContent = reportError(error, 'move tasks');
  } finally {
    button.disabled = false;
  }
}

function openDialog() {
  if (!createButton.disabled) showFormMessage('');
  if (!dialog.open) dialog.showModal();
}

newTaskButton.addEventListener('click', openDialog);
dialog.querySelectorAll('[data-close-task]').forEach(button => {
  button.addEventListener('click', () => dialog.close('cancel'));
});
form.addEventListener('submit', createTask);
taskColumns.addEventListener('click', advanceTask);
search.addEventListener('input', renderTasks);
filter.addEventListener('change', renderTasks);

if (new URLSearchParams(window.location.search).get('new') === 'task') openDialog();

async function connectTasks() {
  try {
    const [authModule, firestoreModule] = await Promise.all([
      import('../auth.js?v=2'),
      import('https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js')
    ]);
    auth = authModule.auth;
    await auth.authStateReady();
    if (!auth.currentUser) return;

    firestore = firestoreModule;
    tasksCol = firestore.collection(firestore.getFirestore(auth.app), 'tasks');
    createButton.disabled = false;
    showFormMessage('');
    await loadTasks();
  } catch (error) {
    const message = reportError(error, 'connect to Firestore');
    saveStatus.textContent = message;
    showFormMessage(message);
  }
}

connectTasks();
