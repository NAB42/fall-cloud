export function orderPhases(phases) {
  const byId = new Map(phases.map(phase => [phase.id, phase]));
  if (byId.size !== phases.length) throw new Error('Each phase must have a unique ID.');
  const ordered = new Map();
  const visiting = new Set();

  function visit(phase) {
    if (ordered.has(phase.id)) return;
    if (visiting.has(phase.id)) throw new Error('Phase prerequisites cannot form a loop.');

    visiting.add(phase.id);
    for (const id of phase.prerequisiteIds) {
      const prerequisite = byId.get(id);
      if (!prerequisite) throw new Error('A prerequisite phase no longer exists.');
      visit(prerequisite);
    }
    visiting.delete(phase.id);
    ordered.set(phase.id, phase);
  }

  for (const phase of phases) visit(phase);
  return [...ordered.values()];
}

export function summarizePipeline(phases, tasks) {
  const tasksByPhase = new Map(phases.map(phase => [phase.id, []]));
  const unassigned = [];
  for (const task of tasks) {
    (tasksByPhase.get(task.phaseId) ?? unassigned).push(task);
  }

  const progressByPhase = new Map();
  for (const phase of orderPhases(phases)) {
    const phaseTasks = tasksByPhase.get(phase.id);
    const completedTasks = phaseTasks.filter(task => task.status === 'COMPLETE').length;
    const prerequisites = phase.prerequisiteIds.map(id => progressByPhase.get(id));
    const blockedBy = prerequisites.filter(prerequisite => !prerequisite.complete);
    progressByPhase.set(phase.id, {
      ...phase,
      tasks: phaseTasks,
      completedTasks,
      prerequisites,
      blockedBy,
      complete: phaseTasks.length > 0 && completedTasks === phaseTasks.length && !blockedBy.length
    });
  }

  const stages = [...progressByPhase.values()];
  const completedPhases = stages.filter(phase => phase.complete).length;
  const percent = stages.length ? Math.round(completedPhases * 100 / stages.length) : 0;
  return { stages, unassigned, completedPhases, percent };
}
