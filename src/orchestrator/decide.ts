// npm run decide -- APP-1002 cleared|confirmed
// The compliance officer's decision, sent as a follow-up message to the paused screening task.
import { decide } from './orchestrator.js';
import { formatStep, loadApplicant, positional, printResult, urlsFromArgs } from './cli.js';

const args = process.argv.slice(2);
const [applicationId, decision] = positional(args);
if (decision !== 'cleared' && decision !== 'confirmed') {
  console.error('✗ Usage: npm run decide -- APP-1002 cleared   (or confirmed)');
  process.exit(1);
}
const applicant = loadApplicant(applicationId);

const officer = 'compliance:officer-on-duty';
console.log(`Compliance decision for ${applicant.applicationId}: ${decision} (by ${officer})\n`);
const result = await decide(applicant, decision, officer, urlsFromArgs(args), { onStep: (e) => console.log(formatStep(e)) });
if (!result) {
  console.log(`Nothing to decide: ${applicant.applicationId} is not waiting for compliance.`);
  process.exit(1);
}
printResult(result);
