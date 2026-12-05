import { auth } from '../auth.js';

async function connectEvents() {
  await auth.authStateReady();
  if (!auth.currentUser) throw new Error('Sign in to access shared calendar events.');

  const firestore = await import('https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js');
  const db = firestore.getFirestore(auth.app);
  return { firestore, db, events: firestore.collection(db, 'events') };
}

export async function watchEvents(onEvents, onError) {
  try {
    const { firestore, events } = await connectEvents();
    firestore.onSnapshot(events, { includeMetadataChanges: true }, snapshot => {
      const records = snapshot.docs.map(record => ({
        ...record.data(),
        id: record.id
      }));
      onEvents(records, snapshot.metadata.fromCache);
    }, onError);
  } catch (error) {
    onError(error);
  }
}

export async function saveEvent(event) {
  const { firestore, events } = await connectEvents();
  await firestore.addDoc(events, event);
}

export async function importEvent({ id, title, date, time, owner }) {
  const { firestore, db, events } = await connectEvents();
  const target = firestore.doc(events, id);
  await firestore.runTransaction(db, async transaction => {
    const existing = await transaction.get(target);
    if (!existing.exists()) transaction.set(target, { title, date, time, owner });
  });
}

export function eventLoadError(error) {
  console.error('Could not load shared events.', error);
  return error.code === 'permission-denied'
    ? 'Could not read calendar events. Check the Firestore events rules.'
    : 'Could not load calendar events. Refresh to try again.';
}
