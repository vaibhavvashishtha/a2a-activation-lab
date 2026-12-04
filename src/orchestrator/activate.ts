// npm run activate -- APP-1001 [--stream] [--kyc URL] [--screening URL] [--funding URL]
// Runs one application end to end against the running agents (npm run agents) and prints the timeline.
import { activate } from './orchestrator.js';
import { formatStep, loadApplicant, positional, printResult, urlsFromArgs } from './cli.js';

const args = process.argv.slice(2);
const applicant = loadApplicant(positional(args)[0]);

if (args.includes('--stream')) console.log('(--stream is not wired up yet: that is tasks/T-305.md. Running without it.)');

console.log(`Activating ${applicant.applicationId} (${applicant.name})\n`);
const result = await activate(applicant, urlsFromArgs(args), { onStep: (e) => console.log(formatStep(e)) });
printResult(result);
