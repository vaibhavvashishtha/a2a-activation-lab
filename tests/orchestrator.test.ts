// Activation Orchestrator, end to end against the three agents (started in this process on free ports).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadApplicant } from '../src/orchestrator/cli.js';
import { CUSTOMER_MESSAGES } from '../src/orchestrator/messages.js';
import { activate, deposit } from '../src/orchestrator/orchestrator.js';
import { loadPaused } from '../src/orchestrator/state.js';
import { startAgents, tempStateDir, type RunningAgents } from './helpers.js';

let running: RunningAgents;
const stateDir = tempStateDir();
beforeAll(async () => { running = await startAgents({ freePorts: true, wireLog: false }); });
afterAll(() => running.stop());

describe('activate', () => {
  it('APP-1001 ends ACTIVE with an account number', async () => {
    const result = await activate(loadApplicant('APP-1001'), running.urls, { stateDir });
    expect(result.status).toBe('ACTIVE');
    expect(result.accountNumber).toBe('501000001001');
    expect(result.customerMessage).toBe(CUSTOMER_MESSAGES.ACTIVE);
    expect(result.timeline.filter((e) => e.direction === '←' && e.method === 'SendMessage').map((e) => `${e.agent} ${e.state}`))
      .toEqual(['kyc COMPLETED', 'screening COMPLETED', 'funding COMPLETED']);
  });

  it('APP-1004 ends NEEDS_KYC_RETRY and stops before screening', async () => {
    const result = await activate(loadApplicant('APP-1004'), running.urls, { stateDir });
    expect(result.status).toBe('NEEDS_KYC_RETRY');
    expect(result.customerMessage).toBe(CUSTOMER_MESSAGES.NEEDS_KYC_RETRY);
    expect(Object.keys(result.tasks)).toEqual(['kyc']);
  });
});

describe('a paused funding task', () => {
  it('APP-1003 ends AWAITING_DEPOSIT and the funding task is saved', async () => {
    const result = await activate(loadApplicant('APP-1003'), running.urls, { stateDir });
    expect(result.status).toBe('AWAITING_DEPOSIT');
    expect(loadPaused('APP-1003', stateDir)).toMatchObject({ agent: 'funding', taskId: result.tasks.funding });
  });

  it('a new deposit resumes the same funding task and ends ACTIVE', async () => {
    const paused = await activate(loadApplicant('APP-1003'), running.urls, { stateDir });
    const resumed = await deposit('APP-1003', 12000, running.urls, { stateDir });
    expect(resumed?.status).toBe('ACTIVE');
    expect(resumed?.tasks.funding).toBe(paused.tasks.funding);
    expect(loadPaused('APP-1003', stateDir)).toBeNull();
  });

  it('a deposit for an application that is not waiting does nothing', async () => {
    expect(await deposit('APP-1001', 12000, running.urls, { stateDir })).toBeNull();
  });
});

describe('an agent is down', () => {
  it('ends ON_HOLD and starts no task', async () => {
    const urls = { ...running.urls, screening: 'http://localhost:1' };
    const result = await activate(loadApplicant('APP-1001'), urls, { stateDir });
    expect(result.status).toBe('ON_HOLD');
    expect(result.tasks).toEqual({});
  });
});
