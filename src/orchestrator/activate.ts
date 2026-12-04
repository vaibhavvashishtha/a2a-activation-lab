// npm run activate -- APP-1001 [--stream] [--kyc URL] [--screening URL] [--funding URL]
// Runs one application end to end against the running agents (npm run agents) and prints the timeline.
// --stream uses SendStreamingMessage and prints every update (~ lines) the moment it arrives.
import { activate } from './orchestrator.js';
import { formatStep, formatUpdate, loadApplicant, positional, printResult, urlsFromArgs } from './cli.js';

const args = process.argv.slice(2);
const applicant = loadApplicant(positional(args)[0]);
const stream = args.includes('--stream');

console.log(`Activating ${applicant.applicationId} (${applicant.name})${stream ? ', streaming' : ''}\n`);
const result = await activate(applicant, urlsFromArgs(args), {
  stream,
  onStep: (e) => console.log(formatStep(e)),
  onUpdate: (agent, event) => console.log(formatUpdate(agent, event)),
});
printResult(result);
