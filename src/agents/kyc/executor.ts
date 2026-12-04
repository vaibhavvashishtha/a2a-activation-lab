// KYC Agent: rule-based. ekyc.nameMatches / ekyc.dobMatches decide the outcome; no model, no network.
import { TaskState } from '@a2a-js/sdk';
import type { AgentExecutor, ExecutionEventBus, RequestContext } from '@a2a-js/sdk/server';
import { artifactUpdate, dataPart, readData, statusUpdate, submittedTask, textPart } from '../../shared/a2a.js';

interface KycInput {
  applicationId?: string;
  ekyc?: { nameMatches?: boolean; dobMatches?: boolean };
}

export const KYC_REASONS = {
  name: "The name on your ID doesn't match the one you entered. Please try the identity check again.",
  dob: "The date of birth on your ID doesn't match the one you entered. Please try the identity check again.",
} as const;

export class KycExecutor implements AgentExecutor {
  async execute(ctx: RequestContext, bus: ExecutionEventBus): Promise<void> {
    const ids = { taskId: ctx.taskId, contextId: ctx.contextId };
    bus.publish(submittedTask(ids, ctx.userMessage));
    bus.publish(statusUpdate(ids, TaskState.TASK_STATE_WORKING, [textPart('Checking eKYC')]));

    const input = readData(ctx.userMessage) as KycInput;
    const field = input.ekyc?.nameMatches !== true ? 'name' : input.ekyc?.dobMatches !== true ? 'dob' : null;

    if (field) {
      // Rejected: the reason goes in the status message (text for people, data for programs).
      bus.publish(statusUpdate(ids, TaskState.TASK_STATE_REJECTED, [
        textPart(KYC_REASONS[field]),
        dataPart({ outcome: 'MISMATCH', field }),
      ]));
    } else {
      bus.publish(artifactUpdate(ids, 'kyc-result', 'eKYC outcome', [dataPart({ outcome: 'MATCH' })]));
      bus.publish(statusUpdate(ids, TaskState.TASK_STATE_COMPLETED));
    }
    bus.finished();
  }

  async cancelTask(taskId: string, bus: ExecutionEventBus): Promise<void> {
    bus.publish(statusUpdate({ taskId, contextId: '' }, TaskState.TASK_STATE_CANCELED));
    bus.finished();
  }
}
