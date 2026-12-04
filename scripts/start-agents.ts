// npm run agents [-- --only kyc,funding]: starts the agents in this terminal with the wire log on. Ctrl+C stops them.
import { startAgents } from '../src/agents/start.js';
import { AGENT_NAMES, type AgentName } from '../src/shared/ports.js';

const args = process.argv.slice(2);
const i = args.indexOf('--only');
const only = i >= 0 ? (args[i + 1] ?? '').split(',').map((s) => s.trim()).filter(Boolean) : AGENT_NAMES;
const unknown = only.filter((n) => !AGENT_NAMES.includes(n as AgentName));
if (unknown.length) {
  console.error(`✗ Unknown agent(s): ${unknown.join(', ')}. Use: ${AGENT_NAMES.join(', ')}`);
  process.exit(1);
}

let running;
try {
  running = await startAgents({ only: only as AgentName[], wireLog: true });
} catch (error) {
  console.error(`✗ Could not start the agents: ${(error as Error).message}`);
  console.error('  Is another npm run agents still running? Ports 4101–4103 must be free.');
  process.exit(1);
}
for (const agent of Object.values(running.agents)) console.log(`[${agent.name}] listening on ${agent.url}`);
console.log('Wire log on: one line per request (→) and per result state (←). Ctrl+C stops all agents.\n');

process.on('SIGINT', async () => {
  await running.stop();
  console.log('\nAgents stopped.');
  process.exit(0);
});
