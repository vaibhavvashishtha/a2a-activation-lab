// The Screening Agent's Agent Card.
import type { AgentCard } from '@a2a-js/sdk';
import { PORTS } from '../../shared/ports.js';

export function screeningCard(port: number = PORTS.screening): AgentCard {
  return {
    name: 'Screening Agent',
    description:
      'Demo Bank compliance. Screens new applicants against the sanctions and PEP lists. A clear applicant completes the task ' +
      'with a screening-result artifact. A possible match is never decided by this agent: the task pauses (input required) ' +
      'until a compliance officer decides, and the decision arrives as a follow-up message on the same task.',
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
        description:
          'Checks the applicant against the sanctions and PEP lists. A possible match pauses the task for a compliance officer; ' +
          'the officer\'s decision is a follow-up message: {"decision": "cleared" | "confirmed", "officer": "…"}.',
        tags: ['sanctions', 'pep', 'onboarding'],
        examples: [
          '{"applicationId":"APP-1001","name":"Asha Rao","dob":"1994-03-12","pan":"ABCDE1234F"}',
          '{"decision":"cleared","officer":"compliance:meera"}',
        ],
        inputModes: ['application/json'],
        outputModes: ['application/json', 'text/plain'],
        securityRequirements: [],
      },
    ],
    signatures: [],
  };
}
