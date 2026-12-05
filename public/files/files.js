import { auth } from '../auth.js';
import { escapeHtml, formatBytes } from '../shared/helpers.js';
import {
  deleteObject, getBlob, getMetadata, getStorage, listAll, ref, uploadBytes
} from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-storage.js';

const MAX_FILE_SIZE = 25 * 1024 * 1024;

function sharedFolder() {
  return ref(getStorage(auth.app), 'shared-files');
}

function fileError(error, action) {
  console.error(`Could not ${action}.`, error);
  if (error.code === 'storage/unauthorized') {
    return `Could not ${action}. Check your access and the Firebase Storage rules.`;
  }
  if (error.code === 'storage/bucket-not-found' || error.code === 'storage/project-not-found') {
    return 'The Firebase Storage bucket is unavailable.';
  }
  return `Could not ${action}. Please try again.`;
}

export async function initFileCount(total) {
  await auth.authStateReady();
  if (!auth.currentUser) return;

  async function refresh() {
    try {
      const { items } = await listAll(sharedFolder());
      total.textContent = String(items.length);
      total.removeAttribute('title');
    } catch (error) {
      total.textContent = '—';
      total.title = fileError(error, 'load the shared file count');
    }
  }

  window.addEventListener('focus', refresh);
  await refresh();
}

export async function initFiles() {
  const dropZone = document.querySelector('#drop-zone');
  const fileInput = document.querySelector('#file-input');
  const choose = document.querySelector('#choose-files');
  const refresh = document.querySelector('#refresh-files');
  const list = document.querySelector('#file-list');
  const total = document.querySelector('#file-total');
  const status = document.querySelector('#file-status');

  await auth.authStateReady();
  if (!auth.currentUser) return;
  const folder = sharedFolder();
  const uid = auth.currentUser.uid;
  const busyFiles = new Set();
  let files = new Map();
  let uploading = false;
  let refreshId = 0;

  function renderFiles() {
    list.innerHTML = Array.from(files.values(), file => {
      const id = escapeHtml(file.name);
      const name = escapeHtml(file.customMetadata?.originalName || file.name);
      const date = new Date(file.timeCreated).toLocaleDateString();
      const disabled = busyFiles.has(file.name) ? 'disabled' : '';
      return `
        <div class="file-row">
          <span class="file-icon" aria-hidden="true">▤</span>
          <div class="file-row-main">
            <strong title="${name}">${name}</strong>
            <small>${formatBytes(file.size)} · added ${date}</small>
          </div>
          <div class="file-actions">
            <button type="button" class="text-button" data-download="${id}"
              aria-label="Download ${name}" ${disabled}>Download</button>
            ${file.customMetadata?.ownerUid === uid ? `
              <button type="button" class="text-button" data-remove="${id}"
                aria-label="Remove ${name}" ${disabled}>Remove</button>` : ''}
          </div>
        </div>`;
    }).join('') || '<p class="muted">No shared files yet.</p>';
  }

  async function loadFiles() {
    const requestId = ++refreshId;
    refresh.disabled = true;
    try {
      const { items } = await listAll(folder);
      const metadata = await Promise.all(items.map(async item => {
        try {
          return await getMetadata(item);
        } catch (error) {
          if (error.code !== 'storage/object-not-found') throw error;
          return null;
        }
      }));
      if (requestId !== refreshId) return;
      const sorted = metadata.filter(Boolean).sort((a, b) => b.timeCreated.localeCompare(a.timeCreated));
      files = new Map(sorted.map(file => [file.name, file]));
      total.textContent = `${files.size} file${files.size === 1 ? '' : 's'}`;
      renderFiles();
    } catch (error) {
      if (requestId !== refreshId) return;
      total.textContent = fileError(error, 'load shared files');
    } finally {
      if (requestId === refreshId) refresh.disabled = false;
    }
  }

  async function addFiles(selection) {
    const selected = Array.from(selection);
    if (uploading || !auth.currentUser || !selected.length) return;
    uploading = true;
    choose.disabled = true;

    const failures = [];
    let uploaded = 0;
    for (const file of selected) {
      if (file.size > MAX_FILE_SIZE) {
        failures.push(`${file.name} exceeds the 25 MiB limit.`);
        continue;
      }

      status.textContent = `Uploading ${file.name}…`;
      try {
        await uploadBytes(ref(folder, crypto.randomUUID()), file, {
          contentDisposition: 'attachment',
          contentType: 'application/octet-stream',
          customMetadata: { originalName: file.name, ownerUid: uid }
        });
        uploaded++;
      } catch (error) {
        failures.push(fileError(error, `upload ${file.name}`));
      }
    }

    const summary = uploaded ? `Uploaded ${uploaded} file${uploaded === 1 ? '' : 's'}.` : '';
    status.textContent = [summary, ...failures].filter(Boolean).join(' ');
    uploading = false;
    choose.disabled = false;
    if (uploaded) await loadFiles();
  }

  async function actOnFile(event) {
    const button = event.target.closest('button[data-download], button[data-remove]');
    if (!button || !auth.currentUser) return;
    const removing = button.hasAttribute('data-remove');
    const id = button.dataset.remove || button.dataset.download;
    const file = files.get(id);
    if (!file || busyFiles.has(id)) return;
    const name = file.customMetadata?.originalName || file.name;
    if (removing && !window.confirm(`Remove “${name}” from the shared files?`)) return;

    busyFiles.add(id);
    renderFiles();
    status.textContent = `${removing ? 'Removing' : 'Downloading'} ${name}…`;
    try {
      if (removing) {
        try {
          await deleteObject(ref(folder, id));
        } catch (error) {
          if (error.code !== 'storage/object-not-found') throw error;
        }
        files.delete(id);
        renderFiles();
        status.textContent = `Removed ${name}.`;
        await loadFiles();
      } else {
        const blob = await getBlob(ref(folder, id));
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = name;
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30_000);
        status.textContent = `Download started for ${name}.`;
      }
    } catch (error) {
      status.textContent = fileError(error, `${removing ? 'remove' : 'download'} ${name}`);
      if (error.code === 'storage/object-not-found') await loadFiles();
    } finally {
      busyFiles.delete(id);
      renderFiles();
    }
  }

  choose.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    void addFiles(fileInput.files);
    fileInput.value = '';
  });

  for (const type of ['dragenter', 'dragover']) {
    dropZone.addEventListener(type, event => {
      event.preventDefault();
      if (!uploading) dropZone.classList.add('dragging');
    });
  }
  dropZone.addEventListener('dragleave', event => {
    if (!dropZone.contains(event.relatedTarget)) dropZone.classList.remove('dragging');
  });
  dropZone.addEventListener('drop', event => {
    event.preventDefault();
    dropZone.classList.remove('dragging');
    void addFiles(event.dataTransfer.files);
  });

  refresh.addEventListener('click', () => {
    status.textContent = '';
    void loadFiles();
  });
  list.addEventListener('click', actOnFile);
  window.addEventListener('focus', loadFiles);
  choose.disabled = false;
  await loadFiles();
}

if (document.body.dataset.page === 'files') void initFiles();
