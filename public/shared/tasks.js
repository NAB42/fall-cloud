import { auth } from '../auth.js';
import { getTaskStatus } from './helpers.js?v=2';

export function taskLoadError(error) {
  console.error('Could not load shared tasks.', error);
  return error.code === 'permission-denied'
    ? 'Your account does not have permission to read shared tasks.'
    : 'Could not load shared tasks. Refresh to try again.';
}

export async function watchTasks(onTasks, onError) {
  try {
    await auth.authStateReady();
    if (!auth.currentUser) return;

    const { collection, getFirestore, onSnapshot } =
      await import('https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js');
    const tasks = collection(getFirestore(auth.app), 'tasks');
    onSnapshot(tasks, { includeMetadataChanges: true }, snapshot => {
      const records = snapshot.docs.map(record => {
        const task = record.data();
        return {
          ...task,
          id: record.id,
          title: task.title || 'Untitled task',
          assignee: task.assignee || 'Unassigned',
          dueDate: typeof task.dueDate === 'string' ? task.dueDate : '',
          status: getTaskStatus(task)
        };
      });
      onTasks(records, snapshot.metadata.fromCache);
    }, onError);
  } catch (error) {
    onError(error);
  }
}
