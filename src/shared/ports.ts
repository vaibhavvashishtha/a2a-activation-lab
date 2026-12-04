// Where each agent listens by default (npm run agents).
export const PORTS = { kyc: 4101, screening: 4102, funding: 4103 } as const;
export type AgentName = keyof typeof PORTS;
export const AGENT_NAMES: AgentName[] = ['kyc', 'screening', 'funding'];
