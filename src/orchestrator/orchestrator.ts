// Activation Orchestrator: an A2A *client*. It discovers the three agents by their Agent Cards, then drives one
// application through KYC → Screening → Funding and decides the application's status.
// No CLI code here: activate.ts, decide.ts, deposit.ts and trace.ts call these functions and print the result.
import { TaskState } from '@a2a-js/sdk';
import type { Part, SendMessageRequest, StreamResponse, Task } from '@a2a-js/sdk';
import { Client, ClientFactory, ClientFactoryOptions, DefaultAgentCardResolver, JsonRpcTransportFactory } from '@a2a-js/sdk/client';
import { artifactData, dataPart, isTask, readText, shortState, userMessage } from '../shared/a2a.js';
import { AGENT_NAMES, PORTS, type AgentName } from '../shared/ports.js';
import { CUSTOMER_MESSAGES, type ApplicationStatus } from './messages.js';
import { clearPaused, loadPaused, savePaused } from './state.js';

export interface Applicant {
  applicationId: string;
  name: string;
  dob: string;
  pan: string;
  mobile: string;
  ekyc: { nameMatches: boolean; dobMatches: boolean };
  firstDeposit: number;
}

export type AgentUrls = Record<AgentName, string>;
export const DEFAULT_URLS: AgentUrls = {
  kyc: `http://localhost:${PORTS.kyc}`,
  screening: `http://localhost:${PORTS.screening}`,
  funding: `http://localhost:${PORTS.funding}`,
};

export interface TimelineEntry {
  n: number;
  agent: AgentName;
  method: string; // GetAgentCard | SendMessage | SendStreamingMessage
  direction: '→' | '←';
  state: string; // short task state (COMPLETED, INPUT_REQUIRED…), FOUND / UNREACHABLE for cards, '' for a request
  taskId: string;
  detail: string;
}

export interface ActivationResult {
  applicationId: string;
  status: ApplicationStatus;
  customerMessage: string;
  accountNumber?: string;
  reason?: string; // for the operator, never shown to the customer
  tasks: Partial<Record<AgentName, string>>; // A2A task id per agent
  timeline: TimelineEntry[];
}

export interface RunOptions {
  stream?: boolean; // SendStreamingMessage instead of SendMessage
  onUpdate?: (agent: AgentName, event: NonNullable<StreamResponse['payload']>) => void; // each streamed event
  onStep?: (entry: TimelineEntry) => void; // each timeline entry, as it happens
  stateDir?: string; // where paused tasks are saved (default .state/)
  fetchImpl?: typeof fetch; // npm run trace passes a fetch that prints the raw JSON-RPC
}

type Clients = Record<AgentName, Client>;

class Run {
  readonly timeline: TimelineEntry[] = [];
  readonly tasks: Partial<Record<AgentName, string>> = {};
  constructor(readonly applicationId: string, readonly options: RunOptions) {}

  record(entry: Omit<TimelineEntry, 'n'>): void {
    const full = { n: this.timeline.length + 1, ...entry };
    this.timeline.push(full);
    this.options.onStep?.(full);
  }

  finish(status: ApplicationStatus, extra: { customerMessage?: string; accountNumber?: string; reason?: string } = {}): ActivationResult {
    return {
      applicationId: this.applicationId,
      status,
      customerMessage: extra.customerMessage || CUSTOMER_MESSAGES[status],
      ...(extra.accountNumber ? { accountNumber: extra.accountNumber } : {}),
      ...(extra.reason ? { reason: extra.reason } : {}),
      tasks: this.tasks,
      timeline: this.timeline,
    };
  }
}

function clientFactory(fetchImpl?: typeof fetch): ClientFactory {
  return new ClientFactory(ClientFactoryOptions.createFrom(ClientFactoryOptions.default, {
    transports: [new JsonRpcTransportFactory(fetchImpl ? { fetchImpl } : undefined)],
    cardResolver: new DefaultAgentCardResolver(fetchImpl ? { fetchImpl } : undefined),
    preferredTransports: ['JSONRPC'],
  }));
}

// Discovery: fetch every agent's card before sending anything, so a missing agent stops the run with nothing half-done.
async function discover(urls: AgentUrls, run: Run, names: AgentName[] = AGENT_NAMES): Promise<Clients | null> {
  const factory = clientFactory(run.options.fetchImpl);
  const clients = {} as Clients;
  for (const agent of names) {
    try {
      clients[agent] = await factory.createFromUrl(urls[agent]);
      const card = await clients[agent].getAgentCard();
      run.record({ agent, method: 'GetAgentCard', direction: '←', state: 'FOUND', taskId: '', detail: `${card.name} ${card.version}` });
    } catch {
      run.record({ agent, method: 'GetAgentCard', direction: '←', state: 'UNREACHABLE', taskId: '', detail: urls[agent] });
      return null;
    }
  }
  return clients;
}

// One A2A call. A follow-up passes the paused task's ids, so the agent continues the SAME task.
async function send(clients: Clients, agent: AgentName, data: Record<string, unknown>, run: Run, followUp?: { taskId: string; contextId: string }): Promise<Task> {
  const { stream, onUpdate } = run.options;
  const method = stream ? 'SendStreamingMessage' : 'SendMessage';
  const parts: Part[] = [dataPart(data)];
  const request: SendMessageRequest = {
    tenant: '', configuration: undefined, metadata: undefined,
    message: userMessage(parts, followUp?.taskId ?? '', followUp?.contextId ?? ''),
  };
  run.record({ agent, method, direction: '→', state: '', taskId: followUp?.taskId ?? '', detail: followUp ? 'follow-up on the paused task' : 'new task' });

  let task: Task | undefined;
  if (stream) {
    for await (const event of clients[agent].sendMessageStream(request)) {
      const p = event.payload;
      if (!p) continue;
      onUpdate?.(agent, p);
      if (p.$case === 'task') task = { ...p.value, artifacts: [...p.value.artifacts] };
      else if (p.$case === 'statusUpdate' && task) task.status = p.value.status;
      else if (p.$case === 'artifactUpdate' && task && p.value.artifact) task.artifacts.push(p.value.artifact);
    }
  } else {
    const result = await clients[agent].sendMessage(request);
    if (isTask(result)) task = result;
  }
  if (!task) throw new Error(`${agent} answered without a task`);

  run.tasks[agent] = task.id;
  const reason = readText(task.status?.message);
  run.record({ agent, method, direction: '←', state: shortState(task.status?.state), taskId: task.id, detail: describeTask(task) || reason });
  return task;
}

function describeTask(task: Task): string {
  return task.artifacts
    .map((a) => `${a.name} ${JSON.stringify(artifactData(task, a.name) ?? {})}`)
    .join(', ');
}

const stateOf = (task: Task) => task.status?.state ?? TaskState.TASK_STATE_UNSPECIFIED;

// Any state other than COMPLETED stops the run here.
function stopped(run: Run, agent: AgentName, task: Task, stateDir?: string): ActivationResult {
  const reason = readText(task.status?.message);
  switch (stateOf(task)) {
    case TaskState.TASK_STATE_REJECTED:
      // Only a KYC mismatch may tell the customer why. Anything else gets the fixed message (no tipping off).
      if (agent === 'kyc') return run.finish('NEEDS_KYC_RETRY', { customerMessage: reason, reason });
      return run.finish('DECLINED', { reason });
    case TaskState.TASK_STATE_INPUT_REQUIRED: {
      const status = agent === 'funding' ? 'AWAITING_DEPOSIT' : agent === 'screening' ? 'PENDING_COMPLIANCE' : null;
      if (!status) return run.finish('ON_HOLD', { reason: `${agent} asked for input, and the orchestrator doesn't handle that: ${reason}` });
      savePaused({ applicationId: run.applicationId, agent, taskId: task.id, contextId: task.contextId, status, pausedAt: new Date().toISOString() }, stateDir);
      return run.finish(status, { reason });
    }
    default:
      return run.finish('ON_HOLD', { reason: `${agent} ended in ${shortState(stateOf(task))}` });
  }
}

async function fund(clients: Clients, run: Run, data: Record<string, unknown>, followUp?: { taskId: string; contextId: string }): Promise<ActivationResult> {
  const task = await send(clients, 'funding', data, run, followUp);
  if (stateOf(task) !== TaskState.TASK_STATE_COMPLETED) return stopped(run, 'funding', task, run.options.stateDir);
  const account = artifactData(task, 'account');
  return run.finish('ACTIVE', { accountNumber: String(account?.accountNumber ?? '') });
}

const fundingInput = (a: Applicant) => ({ applicationId: a.applicationId, name: a.name, firstDeposit: a.firstDeposit });

// KYC → Screening → Funding for one applicant.
export async function activate(applicant: Applicant, urls: AgentUrls = DEFAULT_URLS, options: RunOptions = {}): Promise<ActivationResult> {
  const run = new Run(applicant.applicationId, options);
  clearPaused(applicant.applicationId, options.stateDir);
  const clients = await discover(urls, run);
  if (!clients) return run.finish('ON_HOLD', { reason: 'an agent is unreachable; nothing was sent' });
  try {
    // KYC and screening don't depend on each other: start both, wait for both. KYC's answer wins if both stop.
    const [kyc, screening] = await Promise.all([
      send(clients, 'kyc', { applicationId: applicant.applicationId, name: applicant.name, dob: applicant.dob, ekyc: applicant.ekyc }, run),
      send(clients, 'screening', { applicationId: applicant.applicationId, name: applicant.name, dob: applicant.dob, pan: applicant.pan }, run),
    ]);
    if (stateOf(kyc) !== TaskState.TASK_STATE_COMPLETED) return stopped(run, 'kyc', kyc, options.stateDir);
    if (stateOf(screening) !== TaskState.TASK_STATE_COMPLETED) return stopped(run, 'screening', screening, options.stateDir);

    return await fund(clients, run, fundingInput(applicant));
  } catch (error) {
    return run.finish('ON_HOLD', { reason: `an agent call failed: ${(error as Error).message}` });
  }
}

// npm run deposit: a new deposit for an application whose funding task is paused. null = nothing is waiting for one.
export async function deposit(applicationId: string, amount: number, urls: AgentUrls = DEFAULT_URLS, options: RunOptions = {}): Promise<ActivationResult | null> {
  const paused = loadPaused(applicationId, options.stateDir);
  if (paused?.agent !== 'funding') return null;
  const run = new Run(applicationId, options);
  const clients = await discover(urls, run, ['funding']);
  if (!clients) return run.finish('ON_HOLD', { reason: 'the Funding Agent is unreachable; nothing was sent' });
  try {
    clearPaused(applicationId, options.stateDir);
    return await fund(clients, run, { deposit: amount }, paused);
  } catch (error) {
    savePaused(paused, options.stateDir);
    return run.finish('ON_HOLD', { reason: `the funding call failed: ${(error as Error).message}` });
  }
}

// npm run decide: a compliance officer's decision on a paused screening task. null = nothing is waiting for one.
// The decision goes to the SAME screening task; cleared → funding, confirmed → DECLINED (neutral message).
export async function decide(applicant: Applicant, decision: 'cleared' | 'confirmed', officer: string, urls: AgentUrls = DEFAULT_URLS, options: RunOptions = {}): Promise<ActivationResult | null> {
  const paused = loadPaused(applicant.applicationId, options.stateDir);
  if (paused?.agent !== 'screening') return null;
  const run = new Run(applicant.applicationId, options);
  const clients = await discover(urls, run, ['screening', 'funding']);
  if (!clients) return run.finish('ON_HOLD', { reason: 'an agent is unreachable; nothing was sent' });
  try {
    clearPaused(applicant.applicationId, options.stateDir);
    const screening = await send(clients, 'screening', { decision, officer }, run, paused);
    if (stateOf(screening) !== TaskState.TASK_STATE_COMPLETED) return stopped(run, 'screening', screening, options.stateDir);
    const outcome = artifactData(screening, 'screening-result')?.outcome;
    if (outcome !== 'CLEARED') return run.finish('DECLINED', { reason: `compliance decided ${String(outcome)} (${officer})` });
    return await fund(clients, run, fundingInput(applicant));
  } catch (error) {
    savePaused(paused, options.stateDir);
    return run.finish('ON_HOLD', { reason: `an agent call failed: ${(error as Error).message}` });
  }
}
