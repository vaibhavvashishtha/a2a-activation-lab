// Screening Agent: an applicant who is not on the watchlist is CLEAR.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TaskState } from '@a2a-js/sdk';
import type { Client } from '@a2a-js/sdk/client';
import { artifactData } from '../src/shared/a2a.js';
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
});
