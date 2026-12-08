// The demo UI's web server: one page (index.html) plus a small JSON API that calls the SAME orchestrator functions
// as npm run activate / decide / deposit. Every A2A call goes over the network to the agents; the page only watches.
import { readFileSync } from 'node:fs';
import { connect } from 'node:net';
import { resolve } from 'node:path';
import express, { type Express, type Response } from 'express';
import type { AgentCard, StreamResponse } from '@a2a-js/sdk';
import { startAgents } from '../agents/start.js';
import { readText, shortState, type RunningAgent } from '../shared/a2a.js';
import { AGENT_NAMES, type AgentName } from '../shared/ports.js';
import { loadApplicants } from '../orchestrator/cli.js';
import { tipsOff } from '../orchestrator/messages.js';
import { activate, decide, deposit, type ActivationResult, type AgentUrls, type RunOptions } from '../orchestrator/orchestrator.js';
import { clearPaused, loadPaused } from '../orchestrator/state.js';

export interface UiOptions {
  urls: AgentUrls;
  // Agents this process started (the page can stop and start them). Empty when they run in npm run agents.
  owned?: Partial<Record<AgentName, RunningAgent>>;
  wireLog?: boolean; // owned agents log one line per request and result, shown on the page
  stateDir?: string; // paused tasks; default .state/, shared with npm run decide and npm run deposit
  officer?: string;
}

export interface UiServer {
  app: Express;
  log(line: string): void; // pass to startAgents({ log }) so the agents' wire log reaches the page
  stopAll(): Promise<void>;
}

type Event = Record<string, unknown> & { type: string };

const RPC_PATH = '/a2a/jsonrpc';

// Long strings and lists shortened, the task history left out: the same view as npm run trace.
function shorten(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') return value.length > 60 ? `${value.slice(0, 57)}…` : value;
  if (Array.isArray(value)) {
    const head = value.slice(0, 2).map((v) => shorten(v, depth + 1));
    return value.length > 2 ? [...head, `… ${value.length - 2} more`] : head;
  }
  if (value && typeof value === 'object') {
    if (depth > 12) return '{…}';
    return Object.fromEntries(Object.entries(value).map(([k, v]) =>
      k === 'history' && Array.isArray(v) ? [k, `… ${v.length} message(s), left out`] : [k, shorten(v, depth + 1)]));
  }
  return value;
}

// A JSON-RPC body, or each JSON payload of an SSE stream (SendStreamingMessage answers with text/event-stream).
function parseBody(text: string): unknown {
  try { return shorten(JSON.parse(text)); } catch { /* maybe a stream */ }
  const events = text.split('\n').filter((l) => l.startsWith('data: ')).map((l) => {
    try { return shorten(JSON.parse(l.slice(6))); } catch { return l.slice(6); }
  });
  return events.length ? events : text.slice(0, 400);
}

function describeUpdate(p: NonNullable<StreamResponse['payload']>): string {
  switch (p.$case) {
    case 'task': return `task ${shortState(p.value.status?.state)}`;
    case 'statusUpdate': {
      const text = readText(p.value.status?.message);
      return `statusUpdate ${shortState(p.value.status?.state)}${text ? ` "${text}"` : ''}`;
    }
    case 'artifactUpdate': return `artifactUpdate ${p.value.artifact?.name ?? ''}`;
    case 'message': return `message ${readText(p.value)}`;
  }
}

export function createUiServer(options: UiOptions): UiServer {
  const { urls } = options;
  const owned: Partial<Record<AgentName, RunningAgent>> = { ...(options.owned ?? {}) };
  const ownsAgents = Object.keys(owned).length > 0;
  const officer = options.officer ?? 'compliance:officer-on-duty';
  const clients = new Set<Response>();
  const lastResult = new Map<string, ActivationResult>();
  const applicants = loadApplicants();
  let busy = false;

  const broadcast = (event: Event) => {
    const line = `data: ${JSON.stringify(event)}\n\n`;
    for (const res of clients) res.write(line);
  };
  const log = (line: string) => {
    console.log(line);
    broadcast({ type: 'wire', line });
  };

  const agentOf = (url: string): AgentName | undefined =>
    AGENT_NAMES.find((a) => url.startsWith(urls[a]));

  // Records the raw JSON-RPC of every call (Agent Card fetches show in the timeline instead).
  const capturingFetch = (runId: string): typeof fetch => async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const isRpc = init?.method === 'POST' && url.includes(RPC_PATH);
    const response = await fetch(input, init);
    if (isRpc) {
      const requestBody = typeof init?.body === 'string' ? init.body : '';
      let method = '';
      try { method = String(JSON.parse(requestBody).method ?? ''); } catch { /* not JSON */ }
      const responseText = await response.clone().text();
      broadcast({
        type: 'raw', runId, agent: agentOf(url) ?? url, method, url, status: response.status,
        contentType: response.headers.get('content-type') ?? '',
        request: parseBody(requestBody), response: parseBody(responseText),
      });
    }
    return response;
  };

  const runOptions = (runId: string, stream: boolean): RunOptions => ({
    stream,
    stateDir: options.stateDir,
    fetchImpl: capturingFetch(runId),
    onStep: (entry) => broadcast({ type: 'step', runId, entry }),
    onUpdate: (agent, event) => broadcast({ type: 'update', runId, agent, text: describeUpdate(event) }),
  });

  // Is anything listening? A plain TCP connect, so checking doesn't add lines to the agents' wire log.
  const listening = (url: string) => new Promise<boolean>((done) => {
    const { hostname, port } = new URL(url);
    const socket = connect({ host: hostname, port: Number(port) });
    const finish = (up: boolean) => { socket.destroy(); done(up); };
    socket.setTimeout(500, () => finish(false));
    socket.once('connect', () => finish(true));
    socket.once('error', () => finish(false));
  });

  // Each card is fetched once, and again only after the agent comes back.
  const cards = new Map<AgentName, AgentCard>();
  async function agentStatus() {
    return Promise.all(AGENT_NAMES.map(async (name) => {
      const up = await listening(urls[name]);
      if (!up) cards.delete(name);
      else if (!cards.has(name)) {
        try {
          const res = await fetch(`${urls[name]}/.well-known/agent-card.json`, { signal: AbortSignal.timeout(1500) });
          if (res.ok) cards.set(name, (await res.json()) as AgentCard);
        } catch { /* came up but not answering yet */ }
      }
      const card = cards.get(name) ?? null;
      return { name, url: urls[name], up: up && Boolean(card), card };
    }));
  }

  function applicantView(a: (typeof applicants)[number]) {
    const paused = loadPaused(a.applicationId, options.stateDir);
    const last = lastResult.get(a.applicationId);
    const status = paused?.status ?? last?.status ?? null;
    return { ...a, status, paused: paused ? { agent: paused.agent, taskId: paused.taskId } : null, last: last ?? null };
  }

  const app = express();
  app.use(express.json());

  const page = resolve(import.meta.dirname, 'index.html');
  app.get('/', (_req, res) => { res.type('html').send(readFileSync(page, 'utf8')); });

  app.get('/api/state', async (_req, res) => {
    res.json({ ownsAgents, wireLog: Boolean(options.wireLog), agents: await agentStatus(), applicants: applicants.map(applicantView), busy });
  });

  app.get('/api/events', (req, res) => {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
    res.write(': connected\n\n');
    clients.add(res);
    const ping = setInterval(() => res.write(': ping\n\n'), 15000);
    req.on('close', () => { clearInterval(ping); clients.delete(res); });
  });

  app.post('/api/run', async (req, res) => {
    const body = (req.body ?? {}) as { action?: string; applicationId?: string; runId?: string; stream?: boolean; decision?: string; amount?: number };
    const applicant = applicants.find((a) => a.applicationId === body.applicationId);
    if (!applicant) { res.status(400).json({ error: `Unknown application ${body.applicationId ?? '(none)'}` }); return; }
    if (busy) { res.status(409).json({ error: 'Another run is still going. Wait for it to finish.' }); return; }
    const runId = body.runId || `run-${Date.now()}`;
    const opts = runOptions(runId, Boolean(body.stream));
    busy = true;
    broadcast({ type: 'start', runId, action: body.action, applicationId: applicant.applicationId, stream: Boolean(body.stream), decision: body.decision ?? null, amount: body.amount ?? null });
    try {
      let result: ActivationResult | null;
      if (body.action === 'activate') result = await activate(applicant, urls, opts);
      else if (body.action === 'decide') {
        if (body.decision !== 'cleared' && body.decision !== 'confirmed') { res.status(400).json({ error: 'decision must be cleared or confirmed' }); return; }
        result = await decide(applicant, body.decision, officer, urls, opts);
      } else if (body.action === 'deposit') {
        const amount = Number(body.amount);
        if (!Number.isFinite(amount) || amount <= 0) { res.status(400).json({ error: 'amount must be a positive number of rupees' }); return; }
        result = await deposit(applicant.applicationId, amount, urls, opts);
      } else { res.status(400).json({ error: 'action must be activate, decide or deposit' }); return; }

      if (!result) {
        const what = body.action === 'decide' ? 'waiting for compliance' : 'waiting for a deposit';
        const error = `Nothing to resume: ${applicant.applicationId} is not ${what}.`;
        broadcast({ type: 'error', runId, error });
        res.status(409).json({ error });
        return;
      }
      lastResult.set(applicant.applicationId, result);
      const event = { type: 'result', runId, result, tippingOff: tipsOff(result.customerMessage) };
      broadcast(event);
      res.json(event);
    } catch (error) {
      broadcast({ type: 'error', runId, error: (error as Error).message });
      res.status(500).json({ error: (error as Error).message });
    } finally {
      busy = false;
    }
  });

  // Forget every application's progress (paused tasks and last results), like a fresh start.
  app.post('/api/reset', (_req, res) => {
    for (const a of applicants) {
      clearPaused(a.applicationId, options.stateDir);
      lastResult.delete(a.applicationId);
    }
    broadcast({ type: 'reset' });
    res.json({ ok: true });
  });

  // Stop or start one agent, to show what an unreachable agent does. Only for agents this process started.
  app.post('/api/agents/:name/:action', async (req, res) => {
    const name = req.params.name as AgentName;
    const action = req.params.action;
    if (!ownsAgents) { res.status(409).json({ error: 'The agents run in npm run agents: stop and start them in that terminal.' }); return; }
    if (!AGENT_NAMES.includes(name)) { res.status(404).json({ error: `Unknown agent ${name}` }); return; }
    try {
      if (action === 'stop') {
        await owned[name]?.close();
        delete owned[name];
        log(`[${name}] stopped from the page`);
      } else if (action === 'start' && !owned[name]) {
        const port = Number(new URL(urls[name]).port);
        const started = await startAgents({ only: [name], wireLog: options.wireLog, log, ports: { [name]: port } });
        owned[name] = started.agents[name];
        log(`[${name}] started from the page on ${urls[name]}`);
      }
      broadcast({ type: 'agents' });
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: (error as Error).message });
    }
  });

  return {
    app,
    log,
    async stopAll() {
      for (const name of AGENT_NAMES) { await owned[name]?.close(); delete owned[name]; }
      for (const res of clients) res.end();
      clients.clear();
    },
  };
}
