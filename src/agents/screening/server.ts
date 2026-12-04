// Runs the Screening Agent on its own: tsx src/agents/screening/server.ts (npm run agents starts all three).
import { serveAgent } from '../../shared/a2a.js';
import { PORTS } from '../../shared/ports.js';
import { screeningCard } from './card.js';
import { ScreeningExecutor } from './executor.js';

const agent = await serveAgent(screeningCard(PORTS.screening), new ScreeningExecutor(), PORTS.screening, { name: 'screening' });
console.log(`[screening] Screening Agent on ${agent.url}`);
