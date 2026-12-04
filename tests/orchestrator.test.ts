// Activation Orchestrator, end to end against the three agents (started in this process on free ports).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadApplicant } from '../src/orchestrator/cli.js';
import { CUSTOMER_MESSAGES, tipsOff } from '../src/orchestrator/messages.js';
import { activate, decide, deposit } from '../src/orchestrator/orchestrator.js';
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
    expect(result.timeline.filter((e) => e.direction === '←' && e.method === 'SendMessage').map((e) => `${e.agent} ${e.state}`).sort())
      .toEqual(['funding COMPLETED', 'kyc COMPLETED', 'screening COMPLETED']);
  });

  it('APP-1004 ends NEEDS_KYC_RETRY and never reaches funding', async () => {
    const result = await activate(loadApplicant('APP-1004'), running.urls, { stateDir });
    expect(result.status).toBe('NEEDS_KYC_RETRY');
    expect(result.customerMessage).toBe(CUSTOMER_MESSAGES.NEEDS_KYC_RETRY);
    expect(result.tasks.funding).toBeUndefined();
  });

  it('KYC and screening start before either finishes', async () => {
    const result = await activate(loadApplicant('APP-1001'), running.urls, { stateDir });
    const calls = result.timeline.filter((e) => e.method === 'SendMessage').map((e) => `${e.agent} ${e.direction}`);
    expect(calls.slice(0, 2).sort()).toEqual(['kyc →', 'screening →']);
    expect(calls.slice(2, 4).sort()).toEqual(['kyc ←', 'screening ←']);
    expect(calls.slice(4)).toEqual(['funding →', 'funding ←']);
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

describe('a possible match (APP-1002)', () => {
  const ivan = loadApplicant('APP-1002');

  it('APP-1002 ends PENDING_COMPLIANCE and the screening task is saved', async () => {
    const result = await activate(ivan, running.urls, { stateDir });
    expect(result.status).toBe('PENDING_COMPLIANCE');
    expect(result.tasks.funding).toBeUndefined();
    expect(loadPaused('APP-1002', stateDir)).toMatchObject({ agent: 'screening', taskId: result.tasks.screening, status: 'PENDING_COMPLIANCE' });
  });

  it("APP-1002 customer messages don't tip off", async () => {
    const pending = await activate(ivan, running.urls, { stateDir });
    expect(pending.customerMessage).toBe(CUSTOMER_MESSAGES.PENDING_COMPLIANCE);
    expect(tipsOff(pending.customerMessage)).toEqual([]);
    const declined = await decide(ivan, 'confirmed', 'compliance:meera', running.urls, { stateDir });
    expect(tipsOff(declined?.customerMessage ?? '')).toEqual([]);
  });

  it('decide cleared resumes the same screening task and ends ACTIVE', async () => {
    const pending = await activate(ivan, running.urls, { stateDir });
    const result = await decide(ivan, 'cleared', 'compliance:meera', running.urls, { stateDir });
    expect(result?.status).toBe('ACTIVE');
    expect(result?.tasks.screening).toBe(pending.tasks.screening);
    expect(result?.accountNumber).toBe('501000001002');
    expect(loadPaused('APP-1002', stateDir)).toBeNull();
  });

  it('decide confirmed ends DECLINED with the neutral message', async () => {
    const pending = await activate(ivan, running.urls, { stateDir });
    const result = await decide(ivan, 'confirmed', 'compliance:meera', running.urls, { stateDir });
    expect(result?.status).toBe('DECLINED');
    expect(result?.tasks.screening).toBe(pending.tasks.screening);
    expect(result?.tasks.funding).toBeUndefined();
    expect(result?.customerMessage).toBe(CUSTOMER_MESSAGES.DECLINED);
  });

  it('decide does nothing when the application is not waiting for compliance', async () => {
    expect(await decide(loadApplicant('APP-1001'), 'cleared', 'compliance:meera', running.urls, { stateDir })).toBeNull();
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
