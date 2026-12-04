// Funding Agent: the worked example of INPUT_REQUIRED and of resuming the same task with a follow-up message.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TaskState } from '@a2a-js/sdk';
import type { Client } from '@a2a-js/sdk/client';
import { artifactData, readData } from '../src/shared/a2a.js';
import { connect, sendTask, startAgents, type RunningAgents } from './helpers.js';

let running: RunningAgents;
let funding: Client;
beforeAll(async () => {
  running = await startAgents({ only: ['funding'], freePorts: true, wireLog: false });
  funding = await connect(running, 'funding');
});
afterAll(() => running.stop());

describe('Funding Agent', () => {
  it('activates the account when the first deposit is at least ₹10,000', async () => {
    const task = await sendTask(funding, { applicationId: 'APP-1001', firstDeposit: 25000 });
    expect(task.status?.state).toBe(TaskState.TASK_STATE_COMPLETED);
    expect(artifactData(task, 'account')).toEqual({ accountNumber: '501000001001', status: 'ACTIVE' });
  });

  it('asks for more (INPUT_REQUIRED) when the deposit is too small', async () => {
    const task = await sendTask(funding, { applicationId: 'APP-1003', firstDeposit: 5000 });
    expect(task.status?.state).toBe(TaskState.TASK_STATE_INPUT_REQUIRED);
    expect(readData(task.status?.message)).toEqual({ needed: 10000, received: 5000 });
  });

  it('resumes the same task when a follow-up message brings a new deposit', async () => {
    const paused = await sendTask(funding, { applicationId: 'APP-1003', firstDeposit: 5000 });
    const done = await sendTask(funding, { deposit: 12000 }, { taskId: paused.id, contextId: paused.contextId });
    expect(done.id).toBe(paused.id);
    expect(done.status?.state).toBe(TaskState.TASK_STATE_COMPLETED);
    expect(artifactData(done, 'account')).toEqual({ accountNumber: '501000001003', status: 'ACTIVE' });
  });

  it('stays paused if the new deposit is still too small', async () => {
    const paused = await sendTask(funding, { applicationId: 'APP-1003', firstDeposit: 5000 });
    const again = await sendTask(funding, { deposit: 9000 }, { taskId: paused.id, contextId: paused.contextId });
    expect(again.id).toBe(paused.id);
    expect(again.status?.state).toBe(TaskState.TASK_STATE_INPUT_REQUIRED);
  });
});
