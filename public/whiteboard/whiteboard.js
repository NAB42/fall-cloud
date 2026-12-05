import { auth } from '../auth.js';
import {
  doc, getFirestore, onSnapshot, runTransaction
} from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js';

function readBoard(snapshot) {
  return snapshot.exists() ? snapshot.data() : { content: '', revision: 0 };
}

async function connectBoard() {
  await auth.authStateReady();
  if (!auth.currentUser) return null;
  return doc(getFirestore(auth.app), 'workspaces', 'whiteboard');
}

export async function initWhiteboardPreview(preview) {
  preview.textContent = 'Loading shared whiteboard…';
  const board = await connectBoard();
  if (!board) return;

  onSnapshot(board, { includeMetadataChanges: true }, snapshot => {
    if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
    preview.textContent = readBoard(snapshot).content || 'Your team whiteboard is ready for ideas.';
  }, error => {
    console.error('Could not load the whiteboard.', error);
    preview.textContent = 'Shared whiteboard is unavailable.';
  });
}

async function initWhiteboard() {
  const editor = document.querySelector('#whiteboard');
  const status = document.querySelector('#board-status');
  const saveButton = document.querySelector('#save-board');
  const useShared = document.querySelector('#use-shared-board');
  const board = await connectBoard();
  if (!board) return;

  let shared = null;
  let draftBase = null;
  let saving = false;
  let saveTimer;
  let loadFailed = false;

  function warnBeforeLeaving(event) {
    event.preventDefault();
    event.returnValue = true;
  }

  function setDraftBase(revision) {
    draftBase = revision;
    if (revision === null) window.removeEventListener('beforeunload', warnBeforeLeaving);
    else window.addEventListener('beforeunload', warnBeforeLeaving);
  }

  function hasConflict() {
    return draftBase !== null && draftBase !== shared.revision;
  }

  function showState(message) {
    const hasDraft = draftBase !== null;
    const conflict = !saving && hasConflict();
    saveButton.disabled = !hasDraft || saving || loadFailed;
    saveButton.textContent = conflict ? 'Save my version' : 'Save now';
    useShared.hidden = !conflict;
    status.textContent = message || (
      loadFailed ? 'Could not load the shared whiteboard. Refresh to reconnect.' :
      saving ? 'Saving…' :
      conflict ? 'Someone changed the shared board. Choose which version to keep.' :
      hasDraft ? 'Unsaved changes' : 'All changes saved'
    );
  }

  function acceptShared(next) {
    if (!shared || next.revision >= shared.revision) shared = next;
    if (draftBase === null) editor.value = shared.content;
  }

  function scheduleSave() {
    clearTimeout(saveTimer);
    if (draftBase !== null && !saving && !hasConflict() && !loadFailed) {
      saveTimer = setTimeout(save, 500);
    }
  }

  async function save() {
    clearTimeout(saveTimer);
    if (draftBase === null || saving || loadFailed) return;
    const revision = shared.revision;
    if (hasConflict() && !window.confirm('Replace the shared whiteboard with your version?')) return;

    const content = editor.value;
    saving = true;
    showState();
    try {
      const result = await runTransaction(board.firestore, async transaction => {
        const current = readBoard(await transaction.get(board));
        if (current.content === content) return { saved: true, current };
        if (current.revision !== revision) return { saved: false, current };
        const next = { content, revision: current.revision + 1 };
        transaction.set(board, next);
        return { saved: true, current: next };
      });

      acceptShared(result.current);
      if (result.saved) {
        setDraftBase(editor.value === content ? null : result.current.revision);
        if (draftBase === null) editor.value = shared.content;
      }
    } catch (error) {
      console.error('Could not save the whiteboard.', error);
      saving = false;
      showState('Could not save. Your edits are still here. Try saving again.');
      return;
    }

    saving = false;
    showState();
    scheduleSave();
  }

  editor.addEventListener('input', () => {
    if (!shared) return;
    if (draftBase === null) setDraftBase(shared.revision);
    if (!saving && editor.value === shared.content) setDraftBase(null);
    showState();
    scheduleSave();
  });

  saveButton.addEventListener('click', save);
  useShared.addEventListener('click', () => {
    clearTimeout(saveTimer);
    setDraftBase(null);
    editor.value = shared.content;
    showState();
  });

  onSnapshot(board, { includeMetadataChanges: true }, snapshot => {
    if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) {
      if (!shared) status.textContent = 'Connecting to the shared whiteboard…';
      return;
    }
    acceptShared(readBoard(snapshot));
    editor.disabled = false;
    showState();
    scheduleSave();
  }, error => {
    console.error('Could not load the whiteboard.', error);
    clearTimeout(saveTimer);
    loadFailed = true;
    showState();
  });
}

if (document.body.dataset.page === 'whiteboard') void initWhiteboard();
