// The rules npm run cards -- --check applies to each Agent Card (README › "Agent Card rules").
import type { AgentCard } from '@a2a-js/sdk';

export interface CardRule { ok: boolean; text: string }

const parsesAsJson = (s: string) => { try { JSON.parse(s); return true; } catch { return false; } };

export function checkCard(card: AgentCard, port: number, opts: { humanDecision?: boolean } = {}): CardRule[] {
  const rules: CardRule[] = [];
  const rule = (ok: boolean, text: string) => rules.push({ ok, text });

  rule(Boolean(card.name && card.description && card.version), 'name, description and version are set');
  const jsonrpc = (card.supportedInterfaces ?? []).find((i) => i.protocolBinding === 'JSONRPC' && i.protocolVersion === '1.0');
  rule(Boolean(jsonrpc), 'has a JSONRPC interface for protocol version 1.0');
  rule(Boolean(jsonrpc && new URL(jsonrpc.url).port === String(port)), `the JSONRPC URL is on the agent's own port (${port})`);
  rule(card.capabilities?.streaming === true, 'capabilities.streaming is true');
  rule((card.skills ?? []).length > 0, 'has at least one skill');
  for (const s of card.skills ?? []) {
    rule(Boolean(s.id && s.description), `skill ${s.id || '?'}: id and description are set`);
    rule((s.tags ?? []).length > 0, `skill ${s.id}: has at least one tag`);
    rule((s.examples ?? []).length > 0 && (s.examples ?? []).every(parsesAsJson), `skill ${s.id}: has at least one example, and every example is JSON`);
  }
  if (opts.humanDecision) {
    const text = [card.description, ...(card.skills ?? []).map((s) => s.description)].join(' ').toLowerCase();
    rule(text.includes('compliance officer') || text.includes('human'), 'says a possible match is decided by a person (compliance officer)');
  }
  return rules;
}
