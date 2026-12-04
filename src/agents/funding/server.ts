// Runs the Funding Agent on its own: tsx src/agents/funding/server.ts (npm run agents starts all three).
import { serveAgent } from '../../shared/a2a.js';
import { PORTS } from '../../shared/ports.js';
import { fundingCard } from './card.js';
import { FundingExecutor } from './executor.js';

const agent = await serveAgent(fundingCard(PORTS.funding), new FundingExecutor(), PORTS.funding, { name: 'funding' });
console.log(`[funding] Funding Agent on ${agent.url}`);
