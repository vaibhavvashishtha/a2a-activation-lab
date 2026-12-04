// Agent Cards: the rules npm run cards -- --check applies.
import { describe, expect, it } from 'vitest';
import { fundingCard } from '../src/agents/funding/card.js';
import { kycCard } from '../src/agents/kyc/card.js';
import { screeningCard } from '../src/agents/screening/card.js';
import { checkCard } from '../src/shared/card-check.js';

const failures = (rules: { ok: boolean; text: string }[]) => rules.filter((r) => !r.ok).map((r) => r.text);

describe('Agent Cards', () => {
  it('the KYC Agent card passes every rule', () => {
    expect(failures(checkCard(kycCard(4101), 4101))).toEqual([]);
  });

  it('the Funding Agent card passes every rule', () => {
    expect(failures(checkCard(fundingCard(4103), 4103))).toEqual([]);
  });

  it('the Screening Agent card passes every rule', () => {
    expect(failures(checkCard(screeningCard(4102), 4102, { humanDecision: true }))).toEqual([]);
  });

  it('a skill without examples fails', () => {
    const card = kycCard(4101);
    card.skills[0]!.examples = [];
    expect(failures(checkCard(card, 4101))).toEqual(['skill check-ekyc: has at least one example, and every example is JSON']);
  });

  it('an interface on another port fails', () => {
    expect(failures(checkCard(kycCard(5000), 4101))).toEqual(["the JSONRPC URL is on the agent's own port (4101)"]);
  });
});
