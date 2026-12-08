// The demo UI's API (npm run ui): the page's buttons call these endpoints, which run the real orchestrator.
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createUiServer, type UiServer } from '../src/ui/server.js';
import { startAgents, tempStateDir, type RunningAgents } from './helpers.js';

let running: RunningAgents;
let ui: UiServer;
let server: Server;
let base = '';

beforeAll(async () => {
  running = await startAgents({ freePorts: true, wireLog: false });
  ui = createUiServer({ urls: running.urls, stateDir: tempStateDir() });
  server = await new Promise((resolve) => { const s = ui.app.listen(0, () => resolve(s)); });
  base = `http://localhost:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  await ui.stopAll();
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  await running.stop();
});

const post = async (path: string, body: unknown) => {
  const res = await fetch(`${base}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { status: res.status, body: (await res.json()) as Record<string, any> };
};

describe('demo UI API', () => {
  it('serves the page and lists the agents with their cards', async () => {
    expect((await fetch(base)).headers.get('content-type')).toContain('text/html');
    const state = (await (await fetch(`${base}/api/state`)).json()) as Record<string, any>;
    expect(state.agents.map((a: any) => [a.name, a.up, a.card?.name])).toEqual([
      ['kyc', true, 'KYC Agent'], ['screening', true, 'Screening Agent'], ['funding', true, 'Funding Agent'],
    ]);
    expect(state.applicants).toHaveLength(4);
  });

  it('activates APP-1001 end to end', async () => {
    const { status, body } = await post('/api/run', { action: 'activate', applicationId: 'APP-1001' });
    expect(status).toBe(200);
    expect(body.result.status).toBe('ACTIVE');
    expect(body.tippingOff).toEqual([]);
  });

  it('pauses APP-1002 for compliance, then resumes the same screening task when an officer clears it', async () => {
    const first = await post('/api/run', { action: 'activate', applicationId: 'APP-1002' });
    expect(first.body.result.status).toBe('PENDING_COMPLIANCE');
    expect(first.body.tippingOff).toEqual([]);
    const screeningTask = first.body.result.tasks.screening;

    const state = (await (await fetch(`${base}/api/state`)).json()) as Record<string, any>;
    expect(state.applicants.find((a: any) => a.applicationId === 'APP-1002').paused).toEqual({ agent: 'screening', taskId: screeningTask });

    const decided = await post('/api/run', { action: 'decide', applicationId: 'APP-1002', decision: 'cleared' });
    expect(decided.body.result.status).toBe('ACTIVE');
    expect(decided.body.result.tasks.screening).toBe(screeningTask);
  });

  it('resumes APP-1003 with a new deposit, and refuses a deposit when nothing is waiting', async () => {
    expect((await post('/api/run', { action: 'activate', applicationId: 'APP-1003', stream: true })).body.result.status).toBe('AWAITING_DEPOSIT');
    expect((await post('/api/run', { action: 'deposit', applicationId: 'APP-1003', amount: 12000 })).body.result.status).toBe('ACTIVE');
    const again = await post('/api/run', { action: 'deposit', applicationId: 'APP-1003', amount: 12000 });
    expect(again.status).toBe(409);
  });

  it('cannot stop agents it did not start', async () => {
    expect((await post('/api/agents/screening/stop', {})).status).toBe(409);
  });
});
