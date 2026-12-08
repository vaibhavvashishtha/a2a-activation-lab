// npm run ui [-- --port 4180] [-- --free-ports]: the demo UI in the browser at http://localhost:4180.
// If npm run agents is already running, the page uses those agents (their wire log stays in that terminal).
// Otherwise it starts the three agents itself, shows their wire log on the page, and can stop and start them.
import { startAgents } from '../src/agents/start.js';
import { DEFAULT_URLS } from '../src/orchestrator/orchestrator.js';
import { AGENT_NAMES } from '../src/shared/ports.js';
import { createUiServer } from '../src/ui/server.js';

const args = process.argv.slice(2);
const portArg = args.indexOf('--port');
const port = portArg >= 0 ? Number(args[portArg + 1]) : 4180;
const freePorts = args.includes('--free-ports');

async function answers(url: string): Promise<boolean> {
  try {
    const res = await fetch(`${url}/.well-known/agent-card.json`, { signal: AbortSignal.timeout(800) });
    return res.ok;
  } catch { return false; }
}

const running = freePorts ? [] : (await Promise.all(AGENT_NAMES.map((a) => answers(DEFAULT_URLS[a])))).flatMap((up, i) => (up ? [AGENT_NAMES[i]] : []));

let ui: ReturnType<typeof createUiServer>;
if (running.length === AGENT_NAMES.length) {
  ui = createUiServer({ urls: DEFAULT_URLS });
  console.log('Using the agents from npm run agents (4101–4103). Their wire log stays in that terminal.');
} else if (running.length > 0) {
  console.error(`✗ Only some agents are running (${running.join(', ')}). Stop npm run agents (Ctrl+C) and run npm run ui again,`);
  console.error('  or start all three with npm run agents first.');
  process.exit(1);
} else {
  // Start the agents here. The wire log goes to the page and to this terminal.
  let log: (line: string) => void = (line) => console.log(line);
  const started = await startAgents({ freePorts, wireLog: true, log: (line) => log(line) });
  ui = createUiServer({ urls: started.urls, owned: started.agents, wireLog: true });
  log = ui.log;
  for (const agent of Object.values(started.agents)) console.log(`[${agent.name}] listening on ${agent.url}`);
}

const server = ui.app.listen(port, (err?: Error) => {
  if (err) {
    console.error(`✗ Could not start the UI on port ${port}: ${err.message}. Try npm run ui -- --port 4190`);
    process.exit(1);
  }
  console.log(`\nDemo UI: http://localhost:${port}   (Ctrl+C stops it)\n`);
});

process.on('SIGINT', async () => {
  await ui.stopAll();
  server.closeAllConnections();
  server.close();
  console.log('\nUI stopped.');
  process.exit(0);
});
