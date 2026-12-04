// KYC Agent: a match completes with a kyc-result artifact; a mismatch rejects with the reason (text + data).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TaskState } from '@a2a-js/sdk';
import type { Client } from '@a2a-js/sdk/client';
import { artifactData, readData, readText } from '../src/shared/a2a.js';
import { connect, sendTask, startAgents, type RunningAgents } from './helpers.js';

let running: RunningAgents;
let kyc: Client;
beforeAll(async () => {
  running = await startAgents({ only: ['kyc'], freePorts: true, wireLog: false });
  kyc = await connect(running, 'kyc');
});
afterAll(() => running.stop());

describe('KYC Agent', () => {
  it('completes with outcome MATCH when name and date of birth match', async () => {
    const task = await sendTask(kyc, { applicationId: 'APP-1001', name: 'Asha Rao', ekyc: { nameMatches: true, dobMatches: true } });
    expect(task.status?.state).toBe(TaskState.TASK_STATE_COMPLETED);
    expect(artifactData(task, 'kyc-result')).toEqual({ outcome: 'MATCH' });
  });

  it('rejects a name mismatch, with the reason as text and as data', async () => {
    const task = await sendTask(kyc, { applicationId: 'APP-1004', name: 'Neha Gupta', ekyc: { nameMatches: false, dobMatches: true } });
    expect(task.status?.state).toBe(TaskState.TASK_STATE_REJECTED);
    expect(readText(task.status?.message)).toMatch(/name on your ID doesn't match/);
    expect(readData(task.status?.message)).toEqual({ outcome: 'MISMATCH', field: 'name' });
    expect(task.artifacts).toHaveLength(0);
  });

  it('rejects a date-of-birth mismatch', async () => {
    const task = await sendTask(kyc, { applicationId: 'APP-9999', name: 'Test', ekyc: { nameMatches: true, dobMatches: false } });
    expect(task.status?.state).toBe(TaskState.TASK_STATE_REJECTED);
    expect(readData(task.status?.message)).toEqual({ outcome: 'MISMATCH', field: 'dob' });
  });
});
