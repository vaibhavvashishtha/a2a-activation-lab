// The Funding Agent's Agent Card.
import type { AgentCard } from '@a2a-js/sdk';
import { PORTS } from '../../shared/ports.js';

export function fundingCard(port: number = PORTS.funding): AgentCard {
  return {
    name: 'Funding Agent',
    description:
      'Demo Bank core banking. Checks the first deposit (at least ₹10,000), issues the account number and activates the account. ' +
      'If the deposit is too small the task pauses (input required) until a new deposit arrives on the same task.',
    version: '1.0.0',
    supportedInterfaces: [
      { url: `http://localhost:${port}/a2a/jsonrpc`, protocolBinding: 'JSONRPC', protocolVersion: '1.0', tenant: '' },
      { url: `http://localhost:${port}/a2a/rest`, protocolBinding: 'HTTP+JSON', protocolVersion: '1.0', tenant: '' },
    ],
    provider: { organization: 'Demo Bank · Core banking', url: 'https://example.com' },
    capabilities: { streaming: true, pushNotifications: false, extensions: [] },
    securitySchemes: {},
    securityRequirements: [],
    defaultInputModes: ['application/json'],
    defaultOutputModes: ['application/json', 'text/plain'],
    skills: [
      {
        id: 'fund-and-activate',
        name: 'Fund and activate an account',
        description:
          'Checks the first deposit, issues the account number and activates the account. A follow-up message on a paused task ' +
          'carries a new deposit: {"deposit": 12000}.',
        tags: ['funding', 'core-banking', 'onboarding'],
        examples: [
          '{"applicationId":"APP-1001","name":"Asha Rao","firstDeposit":25000}',
          '{"deposit":12000}',
        ],
        inputModes: ['application/json'],
        outputModes: ['application/json', 'text/plain'],
        securityRequirements: [],
      },
    ],
    signatures: [],
  };
}
