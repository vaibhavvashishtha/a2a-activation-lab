// Funding Agent: the worked example of INPUT_REQUIRED.
// Deposit < ₹10,000 → the task pauses and asks for more. A follow-up message on the SAME task ({ deposit }) resumes it.
import { TaskState } from '@a2a-js/sdk';
import type { AgentExecutor, ExecutionEventBus, RequestContext } from '@a2a-js/sdk/server';
import { AgentEvent } from '@a2a-js/sdk/server';
import { artifactUpdate, dataPart, readData, statusUpdate, submittedTask, textPart } from '../../shared/a2a.js';

export const MIN_FIRST_DEPOSIT = 10_000; // rupees

// Fake but stable: APP-1001 → 5010 0000 1001.
export const accountNumberFor = (applicationId: string): string => `5010${applicationId.replace(/\D/g, '').padStart(8, '0')}`;

export class FundingExecutor implements AgentExecutor {
  async execute(ctx: RequestContext, bus: ExecutionEventBus): Promise<void> {
    const ids = { taskId: ctx.taskId, contextId: ctx.contextId };
    const input = readData(ctx.userMessage);
    let applicationId: string;
    let deposit: number;

    if (ctx.task) {
      // Follow-up on a paused task. The first event must still be the task itself.
      bus.publish(AgentEvent.task(ctx.task));
      applicationId = String(readData(ctx.task.history[0]).applicationId ?? '');
      deposit = Number(input.deposit ?? 0);
    } else {
      bus.publish(submittedTask(ids, ctx.userMessage));
      applicationId = String(input.applicationId ?? '');
      deposit = Number(input.firstDeposit ?? 0);
    }

    bus.publish(statusUpdate(ids, TaskState.TASK_STATE_WORKING, [textPart('Deposit received'), dataPart({ received: deposit })]));

    if (deposit < MIN_FIRST_DEPOSIT) {
      bus.publish(statusUpdate(ids, TaskState.TASK_STATE_INPUT_REQUIRED, [
        textPart(`A first deposit of at least ₹${MIN_FIRST_DEPOSIT.toLocaleString('en-IN')} is needed. Please send a new deposit.`),
        dataPart({ needed: MIN_FIRST_DEPOSIT, received: deposit }),
      ]));
      bus.finished();
      return;
    }

    bus.publish(statusUpdate(ids, TaskState.TASK_STATE_WORKING, [textPart('Issuing account number')]));
    const accountNumber = accountNumberFor(applicationId);
    bus.publish(artifactUpdate(ids, 'account', 'The new account', [dataPart({ accountNumber, status: 'ACTIVE' })]));
    bus.publish(statusUpdate(ids, TaskState.TASK_STATE_COMPLETED, [textPart(`Account ${accountNumber} is active`)]));
    bus.finished();
  }

  async cancelTask(taskId: string, bus: ExecutionEventBus): Promise<void> {
    bus.publish(statusUpdate({ taskId, contextId: '' }, TaskState.TASK_STATE_CANCELED));
    bus.finished();
  }
}
