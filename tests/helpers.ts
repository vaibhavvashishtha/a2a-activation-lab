// Test helpers: start agents on free ports and talk to them with the official A2A client.
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { SendMessageRequest, Task } from '@a2a-js/sdk';
import { ClientFactory, type Client } from '@a2a-js/sdk/client';
import { startAgents, type RunningAgents } from '../src/agents/start.js';
import { dataPart, isTask, userMessage } from '../src/shared/a2a.js';
import type { AgentName } from '../src/shared/ports.js';

export { startAgents, type RunningAgents };

export const tempStateDir = () => mkdtempSync(join(tmpdir(), 'a2a-test-'));

export const connect = (running: RunningAgents, agent: AgentName): Promise<Client> =>
  new ClientFactory().createFromUrl(running.urls[agent]);

export function request(data: Record<string, unknown>, followUp?: { taskId: string; contextId: string }): SendMessageRequest {
  return { tenant: '', configuration: undefined, metadata: undefined, message: userMessage([dataPart(data)], followUp?.taskId, followUp?.contextId) };
}

export async function sendTask(client: Client, data: Record<string, unknown>, followUp?: { taskId: string; contextId: string }): Promise<Task> {
  const result = await client.sendMessage(request(data, followUp));
  if (!isTask(result)) throw new Error('expected a task, got a message');
  return result;
}
