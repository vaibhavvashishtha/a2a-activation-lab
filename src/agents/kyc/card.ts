// The KYC Agent's Agent Card: what a client reads at /.well-known/agent-card.json before calling it.
import type { AgentCard } from '@a2a-js/sdk';
import { PORTS } from '../../shared/ports.js';

export function kycCard(port: number = PORTS.kyc): AgentCard {
  return {
    name: 'KYC Agent',
    description:
      'Demo Bank identity team. Checks the eKYC result for a new applicant: do the name and date of birth on the ID ' +
      'match what the applicant entered? A match completes the task with a kyc-result artifact; a mismatch rejects it with the reason.',
    version: '1.0.0',
    supportedInterfaces: [
      { url: `http://localhost:${port}/a2a/jsonrpc`, protocolBinding: 'JSONRPC', protocolVersion: '1.0', tenant: '' },
      { url: `http://localhost:${port}/a2a/rest`, protocolBinding: 'HTTP+JSON', protocolVersion: '1.0', tenant: '' },
    ],
    provider: { organization: 'Demo Bank · Identity', url: 'https://example.com' },
    capabilities: { streaming: true, pushNotifications: false, extensions: [] },
    securitySchemes: {},
    securityRequirements: [],
    defaultInputModes: ['application/json'],
    defaultOutputModes: ['application/json', 'text/plain'],
    skills: [
      {
        id: 'check-ekyc',
        name: 'Check eKYC',
        description: 'Compares the eKYC result with the name and date of birth the applicant entered.',
        tags: ['kyc', 'identity', 'onboarding'],
        examples: [
          '{"applicationId":"APP-1001","name":"Asha Rao","dob":"1994-03-12","ekyc":{"nameMatches":true,"dobMatches":true}}',
        ],
        inputModes: ['application/json'],
        outputModes: ['application/json', 'text/plain'],
        securityRequirements: [],
      },
    ],
    signatures: [],
  };
}
