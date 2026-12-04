// Small helpers over the official A2A JavaScript SDK (@a2a-js/sdk 1.3.0, A2A protocol v1.0).
// Parts, messages and status updates are plain objects; serveAgent() puts an agent on HTTP.
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import { createServer } from 'node:net';
import express, { type NextFunction, type Request, type Response } from 'express';
import { AGENT_CARD_PATH, Role, TaskState, taskStateToJSON } from '@a2a-js/sdk';
import type { AgentCard, Artifact, Message, Part, Task } from '@a2a-js/sdk';
import { AgentEvent, DefaultRequestHandler, InMemoryTaskStore } from '@a2a-js/sdk/server';
import type { AgentExecutionEvent, AgentExecutor } from '@a2a-js/sdk/server';
import { agentCardHandler, jsonRpcHandler, restHandler, UserBuilder } from '@a2a-js/sdk/server/express';

export const now = (): string => new Date().toISOString();

// A part carries one piece of content. v1.0 uses `content.$case` ('text' | 'data' | 'url' | 'raw').
export const textPart = (text: string): Part => ({
  content: { $case: 'text', value: text }, metadata: undefined, filename: '', mediaType: 'text/plain',
});
export const dataPart = (value: unknown): Part => ({
  content: { $case: 'data', value }, metadata: undefined, filename: '', mediaType: 'application/json',
});

// All data parts merged into one object (later parts win), or {} if there are none.
export function readData(source: Message | Part[] | undefined): Record<string, unknown> {
  const parts = Array.isArray(source) ? source : (source?.parts ?? []);
  const out: Record<string, unknown> = {};
  for (const p of parts) if (p.content?.$case === 'data') Object.assign(out, p.content.value);
  return out;
}

// All text parts joined with a space, or '' if there are none.
export function readText(source: Message | Part[] | undefined): string {
  const parts = Array.isArray(source) ? source : (source?.parts ?? []);
  return parts.flatMap((p) => (p.content?.$case === 'text' ? [p.content.value] : [])).join(' ');
}

export function userMessage(parts: Part[], taskId = '', contextId = ''): Message {
  return { messageId: randomUUID(), taskId, contextId, role: Role.ROLE_USER, parts, metadata: undefined, extensions: [], referenceTaskIds: [] };
}

export function agentMessage(ids: { taskId: string; contextId: string }, parts: Part[]): Message {
  return { messageId: randomUUID(), taskId: ids.taskId, contextId: ids.contextId, role: Role.ROLE_AGENT, parts, metadata: undefined, extensions: [], referenceTaskIds: [] };
}

// The first event of every execute() call: a new task in SUBMITTED, or the existing task on a follow-up.
export function submittedTask(ids: { taskId: string; contextId: string }, first: Message): AgentExecutionEvent {
  return AgentEvent.task({
    id: ids.taskId, contextId: ids.contextId,
    status: { state: TaskState.TASK_STATE_SUBMITTED, message: undefined, timestamp: now() },
    artifacts: [], history: [first], metadata: undefined,
  });
}

export function statusUpdate(ids: { taskId: string; contextId: string }, state: TaskState, parts?: Part[]): AgentExecutionEvent {
  return AgentEvent.statusUpdate({
    taskId: ids.taskId, contextId: ids.contextId,
    status: { state, message: parts ? agentMessage(ids, parts) : undefined, timestamp: now() },
    metadata: undefined,
  });
}

export function artifactUpdate(ids: { taskId: string; contextId: string }, name: string, description: string, parts: Part[]): AgentExecutionEvent {
  const artifact: Artifact = { artifactId: randomUUID(), name, description, parts, metadata: undefined, extensions: [] };
  return AgentEvent.artifactUpdate({ taskId: ids.taskId, contextId: ids.contextId, artifact, append: false, lastChunk: true, metadata: undefined });
}

// "TASK_STATE_INPUT_REQUIRED" (the wire name) and "INPUT_REQUIRED" (short, for timelines).
export const stateName = (state: TaskState | undefined): string => taskStateToJSON(state ?? TaskState.TASK_STATE_UNSPECIFIED);
export const shortState = (state: TaskState | undefined): string => stateName(state).replace(/^TASK_STATE_/, '');

export const isTask = (result: Task | Message): result is Task => 'status' in result && 'artifacts' in result;

// The data of the first artifact called `name`, or undefined.
export function artifactData(task: Task, name: string): Record<string, unknown> | undefined {
  const artifact = task.artifacts.find((a) => a.name === name);
  return artifact ? readData(artifact.parts) : undefined;
}

export interface RunningAgent {
  name: string;
  port: number;
  url: string;
  close(): Promise<void>;
}

export interface ServeOptions {
  name?: string; // log prefix, e.g. "kyc"
  wireLog?: boolean; // one line per request and per result state; default: A2A_WIRE_LOG=1
  log?: (line: string) => void;
}

// Mounts the Agent Card at /.well-known/agent-card.json, JSON-RPC at /a2a/jsonrpc and REST at /a2a/rest.
export async function serveAgent(card: AgentCard, executor: AgentExecutor, port: number, options: ServeOptions = {}): Promise<RunningAgent> {
  const name = options.name ?? card.name;
  const log = options.log ?? ((line: string) => console.log(line));
  const wire = options.wireLog ?? process.env.A2A_WIRE_LOG === '1';
  const handler = new DefaultRequestHandler(card, new InMemoryTaskStore(), executor);

  const app = express();
  if (wire) app.use(wireLogger(name, log));
  app.use(`/${AGENT_CARD_PATH}`, agentCardHandler({ agentCardProvider: handler }));
  app.use('/a2a/jsonrpc', jsonRpcHandler({ requestHandler: handler, userBuilder: UserBuilder.noAuthentication }));
  app.use('/a2a/rest', restHandler({ requestHandler: handler, userBuilder: UserBuilder.noAuthentication }));

  const server: Server = await new Promise((resolve, reject) => {
    const s = app.listen(port, (err?: Error) => (err ? reject(err) : resolve(s)));
    s.on('error', reject);
  });
  return {
    name, port, url: `http://localhost:${port}`,
    close: () => new Promise<void>((resolve) => { server.closeAllConnections(); server.close(() => resolve()); }),
  };
}

// Asks the OS for a free port (used by tests and npm run evidence).
export function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = createServer();
    s.listen(0, () => {
      const address = s.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      s.close(() => resolve(port));
    });
    s.on('error', reject);
  });
}

// ---- wire log -------------------------------------------------------------------------------------------

const short = (id: unknown) => (typeof id === 'string' && id ? id.slice(0, 8) : '-');
const clip = (s: string, n = 90) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

function describeResult(result: Record<string, any>): string {
  const [kind] = Object.keys(result);
  const v = kind ? result[kind] : undefined;
  if (!kind || !v) return JSON.stringify(result);
  const id = kind === 'task' ? v.id : v.taskId;
  const state = v.status?.state ?? '';
  const text = (v.status?.message?.parts ?? []).map((p: any) => p.text).filter(Boolean).join(' ');
  if (kind === 'artifactUpdate') return `artifactUpdate ${short(id)} artifact "${v.artifact?.name ?? ''}"`;
  if (kind === 'message') return `message ${clip(JSON.stringify(v.parts ?? []))}`;
  return `${kind} ${short(id)} ${state}${text ? ` "${clip(text, 70)}"` : ''}`;
}

function wireLogger(name: string, log: (line: string) => void) {
  const prefix = `[${name}]`;
  return (req: Request, res: Response, next: NextFunction) => {
    if (req.method === 'GET') {
      log(`${prefix} → GET ${req.path}`);
      return next();
    }
    // Read the body ourselves, log it, then hand it on (the SDK sees an already-parsed body).
    express.json({ limit: '1mb' })(req, res, () => {
      const body = req.body as Record<string, any> | undefined;
      const method = body?.method ?? `${req.method} ${req.path}`;
      const msg = body?.params?.message;
      const target = msg?.taskId ? `follow-up on task ${short(msg.taskId)}` : 'new task';
      const data = (msg?.parts ?? []).find((p: any) => p.data)?.data;
      log(`${prefix} → ${method} ${target}${data ? ` ${clip(JSON.stringify(data), 70)}` : ''}`);

      let buffer = '';
      const write = res.write.bind(res) as (...a: any[]) => boolean;
      const end = res.end.bind(res) as (...a: any[]) => Response;
      const take = (chunk: unknown) => { if (chunk) buffer += typeof chunk === 'string' ? chunk : Buffer.from(chunk as Uint8Array).toString('utf8'); };
      const flushSse = () => {
        let i: number;
        while ((i = buffer.indexOf('\n\n')) >= 0) {
          const event = buffer.slice(0, i);
          buffer = buffer.slice(i + 2);
          const line = event.split('\n').find((l) => l.startsWith('data: '));
          if (!line) continue;
          try {
            const parsed = JSON.parse(line.slice(6));
            if (parsed.result) log(`${prefix} ← ${describeResult(parsed.result)}`);
            else if (parsed.error) log(`${prefix} ← error ${parsed.error.code} ${parsed.error.message}`);
          } catch { /* not JSON */ }
        }
      };
      (res as any).write = (chunk: unknown, ...rest: unknown[]) => { take(chunk); flushSse(); return write(chunk, ...rest); };
      (res as any).end = (chunk?: unknown, ...rest: unknown[]) => {
        take(typeof chunk === 'function' ? undefined : chunk);
        if (String(res.getHeader('content-type') ?? '').includes('text/event-stream')) flushSse();
        else {
          try {
            const parsed = JSON.parse(buffer);
            if (parsed.result) log(`${prefix} ← ${describeResult(parsed.result)}`);
            else if (parsed.error) log(`${prefix} ← error ${parsed.error.code} ${parsed.error.message}`);
          } catch { /* not JSON */ }
        }
        return end(chunk, ...rest);
      };
      next();
    });
  };
}
