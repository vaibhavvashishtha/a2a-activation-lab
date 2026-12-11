// Shared by the orchestrator's command-line tools: load an applicant, read --kyc/--screening/--funding, print a run.
import { readFileSync } from 'node:fs';
import type { StreamResponse } from '@a2a-js/sdk';
import { readText, shortState } from '../shared/a2a.js';
import { AGENT_NAMES } from '../shared/ports.js';
import { DEFAULT_URLS, type ActivationResult, type AgentUrls, type Applicant, type TimelineEntry } from './orchestrator.js';

export function loadApplicants(): Applicant[] {
  return JSON.parse(readFileSync(new URL('../../data/applicants.json', import.meta.url), 'utf8')) as Applicant[];
}

export function loadApplicant(applicationId: string | undefined): Applicant {
  const all = loadApplicants();
  const found = all.find((a) => a.applicationId === applicationId);
  if (!found) {
    console.error(`✗ Unknown application ${applicationId ?? '(none)'}. Try one of: ${all.map((a) => a.applicationId).join(', ')}`);
    process.exit(1);
  }
  return found;
}

// --kyc http://localhost:4111 points one agent somewhere else (e.g. the Python KYC Agent; the Java one is on 4112).
export function urlsFromArgs(args: string[]): AgentUrls {
  const urls = { ...DEFAULT_URLS };
  for (const agent of AGENT_NAMES) {
    const i = args.indexOf(`--${agent}`);
    const value = i >= 0 ? args[i + 1] : undefined;
    if (value) urls[agent] = value.replace(/\/$/, '');
  }
  return urls;
}

// Positional arguments only (drops --flags and their values).
export function positional(args: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i] ?? '';
    if (a.startsWith('--')) { if (AGENT_NAMES.includes(a.slice(2) as never)) i++; continue; }
    out.push(a);
  }
  return out;
}

const pad = (s: string, n: number) => s.padEnd(n);

export function formatStep(e: TimelineEntry): string {
  const id = e.taskId ? `task ${e.taskId.slice(0, 8)}` : '';
  const state = e.direction === '→' ? '' : e.state;
  return `${String(e.n).padStart(3)}. ${pad(e.agent, 10)} ${pad(`${e.method} ${e.direction}`, 24)} ${pad(state, 15)} ${pad(id, 14)} ${e.detail}`.trimEnd();
}

export function formatUpdate(agent: string, p: NonNullable<StreamResponse['payload']>): string {
  switch (p.$case) {
    case 'task': return `     ~ ${agent}: task ${shortState(p.value.status?.state)}`;
    case 'statusUpdate': {
      const text = readText(p.value.status?.message);
      return `     ~ ${agent}: statusUpdate ${shortState(p.value.status?.state)}${text ? ` ("${text}")` : ''}`;
    }
    case 'artifactUpdate': return `     ~ ${agent}: artifactUpdate ${p.value.artifact?.name ?? ''}`;
    case 'message': return `     ~ ${agent}: message ${readText(p.value)}`;
  }
}

export function printResult(result: ActivationResult): void {
  console.log('');
  console.log(`Application ${result.applicationId}: ${result.status}`);
  if (result.accountNumber) console.log(`Account number: ${result.accountNumber}`);
  if (result.reason) console.log(`Operator note: ${result.reason}`);
  console.log(`Customer sees: "${result.customerMessage}"`);
}
