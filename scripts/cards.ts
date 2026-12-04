// npm run cards [-- --check]: fetches each running agent's Agent Card and prints it; --check applies the card rules.
import type { AgentCard } from '@a2a-js/sdk';
import { checkCard } from '../src/shared/card-check.js';
import { AGENT_NAMES, PORTS } from '../src/shared/ports.js';

const check = process.argv.includes('--check');
let failed = 0;

for (const agent of AGENT_NAMES) {
  const port = PORTS[agent];
  const url = `http://localhost:${port}/.well-known/agent-card.json`;
  let card: AgentCard;
  try {
    const res = await fetch(url);
    card = (await res.json()) as AgentCard;
  } catch {
    console.log(`✗ ${agent}: no card at ${url}. Is npm run agents running?\n`);
    failed++;
    continue;
  }

  console.log(`${card.name} ${card.version}  (${url})`);
  console.log(`  ${card.description}`);
  for (const i of card.supportedInterfaces ?? []) console.log(`  interface  ${i.protocolBinding.padEnd(9)} v${i.protocolVersion}  ${i.url}`);
  const caps = card.capabilities ?? { streaming: false, pushNotifications: false };
  console.log(`  capabilities  streaming=${Boolean(caps.streaming)}  pushNotifications=${Boolean(caps.pushNotifications)}`);
  for (const s of card.skills ?? []) {
    console.log(`  skill ${s.id}: ${s.description}`);
    console.log(`    tags: ${(s.tags ?? []).join(', ') || '(none)'}`);
    if (!s.examples?.length) console.log('    examples: (none)');
    for (const e of s.examples ?? []) console.log(`    example: ${e}`);
  }
  if (check) {
    for (const r of checkCard(card, port, { humanDecision: agent === 'screening' })) {
      console.log(`  ${r.ok ? '✓' : '✗'} ${r.text}`);
      if (!r.ok) failed++;
    }
  }
  console.log('');
}

if (check) {
  console.log(failed === 0 ? 'ALL CARDS OK' : `${failed} problem(s). Fix the card(s) above.`);
  process.exit(failed === 0 ? 0 : 1);
}
