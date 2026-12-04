// Paused A2A tasks, one file per application: .state/<applicationId>.json (git-ignored).
// npm run decide and npm run deposit read it to send a follow-up message to the SAME task.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { AgentName } from '../shared/ports.js';

export interface PausedTask {
  applicationId: string;
  agent: AgentName; // 'funding' (waiting for a deposit) or 'screening' (waiting for compliance)
  taskId: string;
  contextId: string;
  status: string; // the application status while paused, e.g. AWAITING_DEPOSIT
  pausedAt: string;
}

const defaultDir = () => process.env.A2A_STATE_DIR ?? resolve(import.meta.dirname, '..', '..', '.state');

export function savePaused(paused: PausedTask, dir = defaultDir()): void {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${paused.applicationId}.json`), `${JSON.stringify(paused, null, 2)}\n`);
}

export function loadPaused(applicationId: string, dir = defaultDir()): PausedTask | null {
  const file = join(dir, `${applicationId}.json`);
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as PausedTask) : null;
}

export function clearPaused(applicationId: string, dir = defaultDir()): void {
  rmSync(join(dir, `${applicationId}.json`), { force: true });
}
