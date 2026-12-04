// npm run evidence: the ship gate. Starts the three agents in this process on free ports (nothing else needs to run),
// drives all four applicants and both resume paths, and says READY TO SHIP or what's missing.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AgentCard } from '@a2a-js/sdk';
import { startAgents } from '../src/agents/start.js';
import { loadApplicant } from '../src/orchestrator/cli.js';
import { CUSTOMER_MESSAGES, tipsOff } from '../src/orchestrator/messages.js';
import { activate, decide, deposit, type ActivationResult } from '../src/orchestrator/orchestrator.js';
import { checkCard } from '../src/shared/card-check.js';
import { AGENT_NAMES } from '../src/shared/ports.js';

const stateDir = mkdtempSync(join(tmpdir(), 'a2a-evidence-'));
const running = await startAgents({ freePorts: true, wireLog: false });
const urls = running.urls;
const options = { stateDir };
const missing: string[] = [];

function line(ok: boolean, text: string, problem: string): void {
  console.log(`${ok ? '✓' : '✗'} ${text}`);
  if (!ok) missing.push(problem);
}
const got = (r: ActivationResult | null) => (r ? r.status : 'no paused task to resume');

try {
  // 1. Agent Cards
  for (const agent of AGENT_NAMES) {
    const port = Number(new URL(urls[agent]).port);
    const card = (await (await fetch(`${urls[agent]}/.well-known/agent-card.json`)).json()) as AgentCard;
    const failed = checkCard(card, port, { humanDecision: agent === 'screening' }).filter((r) => !r.ok);
    line(failed.length === 0, `${card.name} card passes the card rules`,
      `${card.name} card: ${failed.map((r) => r.text).join('; ')}. Run npm run cards -- --check`);
  }

  // 2. APP-1001: the happy path
  const asha = await activate(loadApplicant('APP-1001'), urls, options);
  line(asha.status === 'ACTIVE' && Boolean(asha.accountNumber), `APP-1001 ends ACTIVE with account ${asha.accountNumber ?? '-'}`,
    `APP-1001: expected ACTIVE with an account number, got ${asha.status}`);

  // 3. APP-1002: a possible match pauses for a compliance officer; the customer is not told why
  const ivan = loadApplicant('APP-1002');
  const paused = await activate(ivan, urls, options);
  line(paused.status === 'PENDING_COMPLIANCE', `APP-1002 ends ${paused.status}${paused.status === 'PENDING_COMPLIANCE' ? '' : ' (expected PENDING_COMPLIANCE)'}`,
    `APP-1002: expected PENDING_COMPLIANCE (screening task paused for a compliance officer), got ${paused.status}`);
  const words = tipsOff(paused.customerMessage);
  line(words.length === 0, `APP-1002 customer message doesn't tip off: "${paused.customerMessage}"`,
    `APP-1002: the customer message mentions ${words.join(', ')} (tipping off). Use the fixed message in messages.ts`);

  const cleared = await decide(ivan, 'cleared', 'compliance:evidence', urls, options);
  const sameCleared = Boolean(cleared && paused.tasks.screening && cleared.tasks.screening === paused.tasks.screening);
  line(cleared?.status === 'ACTIVE' && sameCleared, `APP-1002 decide cleared → ${got(cleared)}${sameCleared ? ', same screening task' : ''}`,
    `APP-1002 decide cleared: expected ACTIVE on the same screening task, got ${got(cleared)}`);

  const pausedAgain = await activate(ivan, urls, options);
  const confirmed = await decide(ivan, 'confirmed', 'compliance:evidence', urls, options);
  const sameConfirmed = Boolean(confirmed && pausedAgain.tasks.screening && confirmed.tasks.screening === pausedAgain.tasks.screening);
  const neutral = confirmed?.customerMessage === CUSTOMER_MESSAGES.DECLINED;
  line(confirmed?.status === 'DECLINED' && sameConfirmed && neutral,
    `APP-1002 decide confirmed → ${got(confirmed)}${sameConfirmed ? ', same screening task' : ''}${neutral ? ', neutral message' : ''}`,
    `APP-1002 decide confirmed: expected DECLINED on the same screening task with the neutral message, got ${got(confirmed)}`);

  // 4. APP-1003: the deposit is too small, then a new deposit resumes the same funding task
  const kabir = await activate(loadApplicant('APP-1003'), urls, options);
  line(kabir.status === 'AWAITING_DEPOSIT', `APP-1003 ends ${kabir.status}${kabir.status === 'AWAITING_DEPOSIT' ? '' : ' (expected AWAITING_DEPOSIT)'}`,
    `APP-1003: expected AWAITING_DEPOSIT, got ${kabir.status}`);
  const topUp = await deposit('APP-1003', 12000, urls, options);
  const sameFunding = Boolean(topUp && kabir.tasks.funding && topUp.tasks.funding === kabir.tasks.funding);
  line(topUp?.status === 'ACTIVE' && sameFunding, `APP-1003 deposit 12000 → ${got(topUp)}${sameFunding ? ', same funding task' : ''}`,
    `APP-1003 deposit: expected ACTIVE on the same funding task, got ${got(topUp)}`);

  // 5. APP-1004: eKYC name mismatch; here the customer may be told why
  const neha = await activate(loadApplicant('APP-1004'), urls, options);
  line(neha.status === 'NEEDS_KYC_RETRY' && neha.customerMessage === CUSTOMER_MESSAGES.NEEDS_KYC_RETRY,
    `APP-1004 ends NEEDS_KYC_RETRY: "${neha.customerMessage}"`,
    `APP-1004: expected NEEDS_KYC_RETRY with the retry message, got ${neha.status}: "${neha.customerMessage}"`);

  // 6. An agent is down: ON_HOLD, and nothing was sent to any agent
  await running.stop('screening');
  const down = await activate(loadApplicant('APP-1001'), urls, options);
  const nothingSent = Object.keys(down.tasks).length === 0;
  line(down.status === 'ON_HOLD' && nothingSent, `Screening Agent down: APP-1001 ends ${down.status}${nothingSent ? ', no task started' : ''}`,
    `Screening Agent down: expected ON_HOLD with no task started, got ${down.status}`);
} finally {
  await running.stop();
  rmSync(stateDir, { recursive: true, force: true });
}

if (missing.length === 0) {
  console.log('\nREADY TO SHIP');
} else {
  console.log('\nNot ready to ship. Missing:');
  missing.forEach((m, i) => console.log(`  ${i + 1}. ${m}`));
  process.exit(1);
}
