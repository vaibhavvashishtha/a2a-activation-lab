// npm run trace -- APP-1001: like activate, but also prints the raw JSON-RPC request and response of each call
// (long strings and lists shortened), so you can see the A2A v1.0 wire format.
import { activate } from '../src/orchestrator/orchestrator.js';
import { formatStep, loadApplicant, positional, printResult, urlsFromArgs } from '../src/orchestrator/cli.js';

const args = process.argv.slice(2);
const applicant = loadApplicant(positional(args)[0]);

function shorten(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') return value.length > 60 ? `${value.slice(0, 57)}…` : value;
  if (Array.isArray(value)) {
    const head = value.slice(0, 2).map((v) => shorten(v, depth + 1));
    return value.length > 2 ? [...head, `… ${value.length - 2} more`] : head;
  }
  if (value && typeof value === 'object') {
    if (depth > 12) return '{…}';
    return Object.fromEntries(Object.entries(value).map(([k, v]) =>
      // The task's history repeats every message so far: show only how long it is.
      k === 'history' && Array.isArray(v) ? [k, `… ${v.length} message(s), left out`] : [k, shorten(v, depth + 1)]));
  }
  return value;
}

const show = (label: string, text: string) => {
  try { console.log(`${label}\n${JSON.stringify(shorten(JSON.parse(text)), null, 2).replace(/^/gm, '      ')}`); }
  catch { console.log(`${label}\n      ${text.slice(0, 200)}`); }
};

// Wraps fetch: prints JSON-RPC bodies (card fetches are shown in the timeline, not here).
const tracingFetch: typeof fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const isRpc = init?.method === 'POST' && url.includes('/a2a/jsonrpc');
  if (isRpc && typeof init?.body === 'string') show(`    ⇢ POST ${url}`, init.body);
  const response = await fetch(input, init);
  if (isRpc) show(`    ⇠ ${response.status} ${response.headers.get('content-type') ?? ''}`, await response.clone().text());
  return response;
};

console.log(`Tracing ${applicant.applicationId} (${applicant.name})\n`);
const result = await activate(applicant, urlsFromArgs(args), { fetchImpl: tracingFetch, onStep: (e) => console.log(formatStep(e)) });
printResult(result);
