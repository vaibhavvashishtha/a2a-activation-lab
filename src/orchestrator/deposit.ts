// npm run deposit -- APP-1003 12000
// Sends a new deposit to the application's paused funding task (same taskId and contextId), then continues.
import { deposit } from './orchestrator.js';
import { formatStep, positional, printResult, urlsFromArgs } from './cli.js';

const args = process.argv.slice(2);
const [applicationId, amountText] = positional(args);
const amount = Number(amountText);
if (!applicationId || !Number.isFinite(amount) || amount <= 0) {
  console.error('✗ Usage: npm run deposit -- APP-1003 12000');
  process.exit(1);
}

console.log(`New deposit for ${applicationId}: ₹${amount.toLocaleString('en-IN')}\n`);
const result = await deposit(applicationId, amount, urlsFromArgs(args), { onStep: (e) => console.log(formatStep(e)) });
if (!result) {
  console.log(`Nothing to deposit: ${applicationId} is not waiting for a deposit.`);
  process.exit(1);
}
printResult(result);
