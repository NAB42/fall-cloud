import { escapeHtml, taskRow } from '../shared/helpers.js?v=2';
import { assignTaskPhase, savePhase, watchPipeline } from '../shared/pipeline.js';
import { createId } from '../shared/state.js';
import { taskLoadError, watchTasks } from '../shared/tasks.js';
import { summarizePipeline } from './phases.js';

export function initPipeline() {
  const stages = document.querySelector('#pipeline-stages');
  const unassigned = document.querySelector('#unassigned-tasks');
  const add = document.querySelector('#add-phase');
  const assign = document.querySelector('#assign-task');
  const status = document.querySelector('#pipeline-task-status');
  const phaseDialog = document.querySelector('#phase-dialog');
  const phaseForm = document.querySelector('#phase-form');
  const phaseSave = document.querySelector('#save-phase');
  const phaseMessage = document.querySelector('#phase-message');
  const prerequisiteOptions = document.querySelector('#prerequisite-options');
  const assignDialog = document.querySelector('#assign-dialog');
  const assignForm = document.querySelector('#assign-form');
  const assignSave = document.querySelector('#save-assignment');
  const assignMessage = document.querySelector('#assignment-message');
  const taskSelect = assignForm.elements.task;
  const phaseSelect = assignForm.elements.phase;
  let phases = null;
  let tasks = null;
  let cachedPhases = false;
  let cachedTasks = false;
  let phaseError = '';
  let taskError = '';
  let originalPhase;
  let originalAssignment = '';

  function render() {
    const summary = phases && tasks ? summarizePipeline(phases, tasks) : null;
    const message = phaseError || taskError || (
      cachedPhases || cachedTasks ? 'Waiting for live project updates…' :
      summary ? '' : 'Loading project phases and tasks…'
    );
    add.disabled = !phases || cachedPhases;
    assign.disabled = add.disabled || !phases.length || !tasks?.length || cachedTasks;
    status.textContent = message;
    status.hidden = !message;

    document.querySelector('#pipeline-percent').textContent = summary ? `${summary.percent}%` : '—';
    document.querySelector('#pipeline-bar').style.width = `${summary?.percent ?? 0}%`;
    document.querySelector('#pipeline-total').textContent = summary
      ? `${summary.completedPhases} of ${summary.stages.length} phases complete`
      : '';
    document.querySelector('#task-count').textContent = tasks?.length || '';
    document.querySelector('#pipeline-empty').hidden = !summary || summary.stages.length > 0;
    unassigned.hidden = !summary?.unassigned.length;
    document.querySelector('#unassigned-list').innerHTML = summary?.unassigned.map(taskRow).join('') || '';

    stages.innerHTML = summary?.stages.map((phase, index) => {
      const prerequisiteNames = phase.prerequisites.map(item => escapeHtml(item.name)).join(', ');
      const waitingFor = phase.blockedBy.map(item => escapeHtml(item.name)).join(', ');
      let phaseStatus = 'Awaiting tasks';
      if (phase.complete) phaseStatus = 'Complete';
      else if (phase.blockedBy.length) phaseStatus = 'Blocked';
      else if (phase.tasks.some(task => task.status !== 'TO-DO')) phaseStatus = 'In progress';
      else if (phase.tasks.length) phaseStatus = 'Ready';
      return `
        <li class="stage-card">
          <div class="phase-heading">
            <div><p class="eyebrow">Phase ${index + 1}</p><h3>${escapeHtml(phase.name)}</h3></div>
            <button type="button" class="text-button" data-edit-phase="${escapeHtml(phase.id)}"
              ${add.disabled ? 'disabled' : ''}>Edit phase</button>
          </div>
          <p class="phase-progress">
            <span class="badge ${phase.complete ? 'COMPLETE' : phase.blockedBy.length ? 'IN-PROGRESS' : 'TO-DO'}">${phaseStatus}</span>
            <small>${phase.completedTasks} of ${phase.tasks.length} tasks complete</small>
          </p>
          ${prerequisiteNames && prerequisiteNames !== waitingFor ? `<p class="muted">Requires ${prerequisiteNames}</p>` : ''}
          ${waitingFor ? `<p class="muted">Waiting for ${waitingFor}</p>` : ''}
          <div class="task-list">${phase.tasks.map(taskRow).join('')}</div>
        </li>
      `;
    }).join('') || '';
  }

  function openPhaseForm(phase = null) {
    if (add.disabled || phaseSave.disabled || phaseDialog.open) return;
    originalPhase = phase;
    phaseMessage.textContent = '';
    document.querySelector('#phase-form-heading').textContent = phase ? 'Edit phase' : 'Add phase';
    phaseForm.elements.name.value = phase?.name ?? '';
    prerequisiteOptions.innerHTML = phases.filter(item => item.id !== phase?.id).map(item => `
      <label class="phase-prerequisite">
        <input type="checkbox" name="prerequisite" value="${escapeHtml(item.id)}"
          ${phase?.prerequisiteIds.includes(item.id) ? 'checked' : ''}>
        ${escapeHtml(item.name)}
      </label>
    `).join('') || '<p class="muted">No other phases yet.</p>';
    phaseDialog.showModal();
  }

  function selectTaskPhase() {
    const task = tasks?.find(item => item.id === taskSelect.value);
    originalAssignment = task?.phaseId || '';
    phaseSelect.value = phases?.some(phase => phase.id === originalAssignment) ? originalAssignment : '';
  }

  add.addEventListener('click', () => openPhaseForm());
  stages.addEventListener('click', event => {
    const button = event.target.closest('[data-edit-phase]');
    if (!button) return;
    const phase = phases?.find(item => item.id === button.dataset.editPhase);
    if (phase) openPhaseForm(phase);
  });
  assign.addEventListener('click', () => {
    if (assignSave.disabled || assignDialog.open) return;
    assignMessage.textContent = '';
    taskSelect.innerHTML = tasks.map(task =>
      `<option value="${escapeHtml(task.id)}">${escapeHtml(task.title)} · ${escapeHtml(task.assignee)}</option>`
    ).join('');
    phaseSelect.innerHTML = '<option value="">Unassigned</option>' + phases.map(phase =>
      `<option value="${escapeHtml(phase.id)}">${escapeHtml(phase.name)}</option>`
    ).join('');
    selectTaskPhase();
    assignDialog.showModal();
  });
  taskSelect.addEventListener('change', selectTaskPhase);

  phaseForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (phaseSave.disabled) return;
    const data = new FormData(phaseForm);
    const name = data.get('name').trim();
    if (!name) {
      phaseMessage.textContent = 'Enter a phase name.';
      return;
    }
    phaseSave.disabled = true;
    phaseMessage.textContent = 'Saving phase…';
    try {
      await savePhase({
        id: originalPhase?.id ?? createId('phase'),
        name,
        prerequisiteIds: data.getAll('prerequisite')
      }, originalPhase);
      phaseDialog.close();
    } catch (error) {
      phaseMessage.textContent = error.code
        ? 'Could not save the phase. Check your connection and Firebase access.'
        : error.message;
    } finally {
      phaseSave.disabled = false;
    }
  });

  assignForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (assignSave.disabled) return;
    assignSave.disabled = true;
    assignMessage.textContent = 'Saving assignment…';
    try {
      await assignTaskPhase(taskSelect.value, originalAssignment, phaseSelect.value);
      assignDialog.close();
    } catch (error) {
      assignMessage.textContent = error.code
        ? 'Could not save the assignment. Check your connection and Firebase access.'
        : error.message;
    } finally {
      assignSave.disabled = false;
    }
  });

  for (const button of document.querySelectorAll('[data-close-pipeline-dialog]')) {
    button.addEventListener('click', () => button.closest('dialog').close());
  }

  void watchPipeline((records, fromCache) => {
    phases = fromCache && !records.length ? null : records;
    cachedPhases = fromCache;
    phaseError = '';
    render();
  }, error => {
    console.error('Could not load project phases.', error);
    phases = null;
    phaseError = error.code === 'permission-denied'
      ? 'Could not read project phases. Check the Firestore pipeline rules.'
      : 'Could not load project phases. Refresh to try again.';
    render();
  });

  void watchTasks((records, fromCache) => {
    tasks = fromCache && !records.length ? null : records;
    cachedTasks = fromCache;
    taskError = '';
    render();
  }, error => {
    tasks = null;
    taskError = taskLoadError(error);
    render();
  });
}

if (document.body.dataset.page === 'pipeline') initPipeline();
