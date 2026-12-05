import { auth } from '../auth.js';
import { orderPhases } from '../pipeline/phases.js';

async function connectPipeline() {
  await auth.authStateReady();
  if (!auth.currentUser) throw new Error('Sign in to access the shared pipeline.');

  const firestore = await import('https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js');
  const db = firestore.getFirestore(auth.app);
  return { firestore, db, pipeline: firestore.doc(db, 'workspaces', 'pipeline') };
}

export async function watchPipeline(onPhases, onError) {
  try {
    const { firestore, pipeline } = await connectPipeline();
    firestore.onSnapshot(pipeline, { includeMetadataChanges: true }, snapshot => {
      try {
        onPhases(orderPhases(snapshot.data()?.phases ?? []), snapshot.metadata.fromCache);
      } catch (error) {
        onError(error);
      }
    }, onError);
  } catch (error) {
    onError(error);
  }
}

export async function savePhase(phase, original) {
  const { firestore, db, pipeline } = await connectPipeline();
  await firestore.runTransaction(db, async transaction => {
    const snapshot = await transaction.get(pipeline);
    const phases = snapshot.data()?.phases ?? [];
    const current = phases.find(item => item.id === phase.id);
    if (original && (
      !current || current.name !== original.name ||
      current.prerequisiteIds.join() !== original.prerequisiteIds.join()
    )) {
      throw new Error('Someone edited this phase. Close the form and reopen it to see the latest version.');
    }

    const next = original
      ? phases.map(item => item.id === phase.id ? phase : item)
      : [...phases, phase];
    transaction.set(pipeline, { phases: orderPhases(next) });
  });
}

export async function assignTaskPhase(taskId, originalPhaseId, phaseId) {
  const { firestore, db, pipeline } = await connectPipeline();
  const task = firestore.doc(db, 'tasks', taskId);
  await firestore.runTransaction(db, async transaction => {
    const [record, settings] = await Promise.all([transaction.get(task), transaction.get(pipeline)]);
    if (!record.exists()) throw new Error('This task no longer exists.');
    if ((record.data().phaseId || '') !== originalPhaseId) {
      throw new Error('This task’s phase changed. Reopen the form to see its current assignment.');
    }
    if (phaseId && !settings.data()?.phases?.some(phase => phase.id === phaseId)) {
      throw new Error('That phase is no longer available.');
    }
    transaction.update(task, { phaseId: phaseId || null });
  });
}
