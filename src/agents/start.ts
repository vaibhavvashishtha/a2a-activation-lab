// Starts the three agents in this process (npm run agents, npm run evidence and the tests use it).
import type { AgentCard } from '@a2a-js/sdk';
import type { AgentExecutor } from '@a2a-js/sdk/server';
import { freePort, serveAgent, type RunningAgent } from '../shared/a2a.js';
import { AGENT_NAMES, PORTS, type AgentName } from '../shared/ports.js';
import { fundingCard } from './funding/card.js';
import { FundingExecutor } from './funding/executor.js';
import { kycCard } from './kyc/card.js';
import { KycExecutor } from './kyc/executor.js';
import { screeningCard } from './screening/card.js';
import { ScreeningExecutor } from './screening/executor.js';

const AGENTS: Record<AgentName, { card: (port: number) => AgentCard; executor: () => AgentExecutor }> = {
  kyc: { card: kycCard, executor: () => new KycExecutor() },
  screening: { card: screeningCard, executor: () => new ScreeningExecutor() },
  funding: { card: fundingCard, executor: () => new FundingExecutor() },
};

export interface StartOptions {
  only?: AgentName[];
  freePorts?: boolean; // pick free ports instead of 4101–4103
  ports?: Partial<Record<AgentName, number>>; // fixed ports for some agents (the demo UI restarts an agent on its old port)
  wireLog?: boolean;
  log?: (line: string) => void;
}

export interface RunningAgents {
  agents: Partial<Record<AgentName, RunningAgent>>;
  urls: Record<AgentName, string>; // a stopped or skipped agent gets an address nobody listens on
  stop(name?: AgentName): Promise<void>;
}

export async function startAgents(options: StartOptions = {}): Promise<RunningAgents> {
  const only = options.only ?? AGENT_NAMES;
  const agents: Partial<Record<AgentName, RunningAgent>> = {};
  const urls = {} as Record<AgentName, string>;
  for (const name of AGENT_NAMES) {
    const port = options.ports?.[name] ?? (options.freePorts ? await freePort() : PORTS[name]);
    urls[name] = `http://localhost:${port}`;
    if (!only.includes(name)) continue;
    const { card, executor } = AGENTS[name];
    agents[name] = await serveAgent(card(port), executor(), port, { name, wireLog: options.wireLog, log: options.log });
  }
  return {
    agents, urls,
    async stop(name?: AgentName) {
      for (const n of name ? [name] : AGENT_NAMES) {
        await agents[n]?.close();
        delete agents[n];
      }
    },
  };
}
