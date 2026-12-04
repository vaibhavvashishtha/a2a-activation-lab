// Runs the KYC Agent on its own: tsx src/agents/kyc/server.ts (npm run agents starts all three).
import { serveAgent } from '../../shared/a2a.js';
import { PORTS } from '../../shared/ports.js';
import { kycCard } from './card.js';
import { KycExecutor } from './executor.js';

const agent = await serveAgent(kycCard(PORTS.kyc), new KycExecutor(), PORTS.kyc, { name: 'kyc' });
console.log(`[kyc] KYC Agent on ${agent.url}`);
