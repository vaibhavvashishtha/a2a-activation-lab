// The Screening Agent's Agent Card (first AI draft).
import type { AgentCard } from '@a2a-js/sdk';
import { PORTS } from '../../shared/ports.js';

export function screeningCard(port: number = PORTS.screening): AgentCard {
  return {
    name: 'Screening Agent',
    description: 'Demo Bank compliance. Screens new applicants against the sanctions and PEP lists.',
    version: '1.0.0',
    supportedInterfaces: [
      { url: `http://localhost:${port}/a2a/jsonrpc`, protocolBinding: 'JSONRPC', protocolVersion: '1.0', tenant: '' },
      { url: `http://localhost:${port}/a2a/rest`, protocolBinding: 'HTTP+JSON', protocolVersion: '1.0', tenant: '' },
    ],
    provider: { organization: 'Demo Bank · Compliance', url: 'https://example.com' },
    capabilities: { streaming: true, pushNotifications: false, extensions: [] },
    securitySchemes: {},
    securityRequirements: [],
    defaultInputModes: ['application/json'],
    defaultOutputModes: ['application/json', 'text/plain'],
    skills: [
      {
        id: 'screen-applicant',
        name: 'Screen an applicant',
        description: 'Checks the applicant against the sanctions and PEP lists.',
        tags: ['sanctions', 'pep', 'onboarding'],
        examples: [],
        inputModes: ['application/json'],
        outputModes: ['application/json', 'text/plain'],
        securityRequirements: [],
      },
    ],
    signatures: [],
  };
}
