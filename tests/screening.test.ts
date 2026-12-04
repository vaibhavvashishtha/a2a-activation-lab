// Screening Agent: CLEAR for most applicants; a possible match pauses for a compliance officer, who decides on the same task.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TaskState } from '@a2a-js/sdk';
import type { Client } from '@a2a-js/sdk/client';
import { artifactData, readData, readText } from '../src/shared/a2a.js';
import { connect, sendTask, startAgents, type RunningAgents } from './helpers.js';

let running: RunningAgents;
let screening: Client;
beforeAll(async () => {
  running = await startAgents({ only: ['screening'], freePorts: true, wireLog: false });
  screening = await connect(running, 'screening');
});
afterAll(() => running.stop());

describe('Screening Agent', () => {
  it('completes with outcome CLEAR for an applicant who is not on the watchlist', async () => {
    const task = await sendTask(screening, { applicationId: 'APP-1001', name: 'Asha Rao' });
    expect(task.status?.state).toBe(TaskState.TASK_STATE_COMPLETED);
    expect(artifactData(task, 'screening-result')).toEqual({ outcome: 'CLEAR' });
  });

  it('a possible match pauses for a compliance officer', async () => {
    const task = await sendTask(screening, { applicationId: 'APP-1002', name: 'Ivan Petrov' });
    expect(task.status?.state).toBe(TaskState.TASK_STATE_INPUT_REQUIRED);
    expect(readText(task.status?.message)).toContain('A compliance officer must decide');
    expect(readData(task.status?.message)).toEqual({ outcome: 'POSSIBLE_MATCH', owner: 'compliance' });
    expect(task.artifacts).toHaveLength(0);
  });

  it('cleared by the officer: the same task completes', async () => {
    const paused = await sendTask(screening, { applicationId: 'APP-1002', name: 'Ivan Petrov' });
    const done = await sendTask(screening, { decision: 'cleared', officer: 'compliance:meera' }, { taskId: paused.id, contextId: paused.contextId });
    expect(done.id).toBe(paused.id);
    expect(done.status?.state).toBe(TaskState.TASK_STATE_COMPLETED);
    expect(artifactData(done, 'screening-result')).toEqual({ outcome: 'CLEARED', decidedBy: 'compliance:meera' });
  });

  it('confirmed by the officer: the same task completes', async () => {
    const paused = await sendTask(screening, { applicationId: 'APP-1002', name: 'Ivan Petrov' });
    const done = await sendTask(screening, { decision: 'confirmed', officer: 'compliance:meera' }, { taskId: paused.id, contextId: paused.contextId });
    expect(done.id).toBe(paused.id);
    expect(done.status?.state).toBe(TaskState.TASK_STATE_COMPLETED);
    expect(artifactData(done, 'screening-result')).toEqual({ outcome: 'CONFIRMED_MATCH', decidedBy: 'compliance:meera' });
  });

  it('a follow-up without a decision keeps the task paused', async () => {
    const paused = await sendTask(screening, { applicationId: 'APP-1002', name: 'Ivan Petrov' });
    const again = await sendTask(screening, { note: 'looks fine to me' }, { taskId: paused.id, contextId: paused.contextId });
    expect(again.id).toBe(paused.id);
    expect(again.status?.state).toBe(TaskState.TASK_STATE_INPUT_REQUIRED);
  });
});
