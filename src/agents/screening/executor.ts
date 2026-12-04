// Screening Agent. Checks the applicant's name against data/watchlist.json.
// A possible match is never decided here: the task pauses (INPUT_REQUIRED) until a compliance officer decides,
// and the decision arrives as a follow-up message on the same task.
import { readFileSync } from 'node:fs';
import { TaskState } from '@a2a-js/sdk';
import type { AgentExecutor, ExecutionEventBus, RequestContext } from '@a2a-js/sdk/server';
import { AgentEvent } from '@a2a-js/sdk/server';
import { artifactUpdate, dataPart, readData, statusUpdate, submittedTask, textPart } from '../../shared/a2a.js';

interface WatchlistEntry { name: string; list: string }
const watchlist: WatchlistEntry[] = JSON.parse(
  readFileSync(new URL('../../../data/watchlist.json', import.meta.url), 'utf8'),
).entries;

const normalise = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ');
export const watchlistHit = (name: string): WatchlistEntry | undefined =>
  watchlist.find((entry) => normalise(entry.name) === normalise(name));

const OUTCOMES = { cleared: 'CLEARED', confirmed: 'CONFIRMED_MATCH' } as const;

export class ScreeningExecutor implements AgentExecutor {
  async execute(ctx: RequestContext, bus: ExecutionEventBus): Promise<void> {
    const ids = { taskId: ctx.taskId, contextId: ctx.contextId };
    const input = readData(ctx.userMessage);

    if (ctx.task) {
      // Follow-up: the compliance officer's decision on the paused task.
      bus.publish(AgentEvent.task(ctx.task));
      const decision = input.decision === 'cleared' || input.decision === 'confirmed' ? input.decision : null;
      if (!decision) {
        bus.publish(statusUpdate(ids, TaskState.TASK_STATE_INPUT_REQUIRED, [
          textPart('A compliance officer must decide: send {"decision": "cleared" | "confirmed", "officer": "…"}.'),
          dataPart({ outcome: 'POSSIBLE_MATCH', owner: 'compliance' }),
        ]));
      } else {
        bus.publish(artifactUpdate(ids, 'screening-result', 'Screening outcome, decided by a compliance officer', [
          dataPart({ outcome: OUTCOMES[decision], decidedBy: String(input.officer ?? '') }),
        ]));
        bus.publish(statusUpdate(ids, TaskState.TASK_STATE_COMPLETED));
      }
      bus.finished();
      return;
    }

    bus.publish(submittedTask(ids, ctx.userMessage));
    bus.publish(statusUpdate(ids, TaskState.TASK_STATE_WORKING, [textPart('Screening against the watchlist')]));

    if (watchlistHit(String(input.name ?? ''))) {
      // Pause for a person. The text is for the officer, not for the customer.
      bus.publish(statusUpdate(ids, TaskState.TASK_STATE_INPUT_REQUIRED, [
        textPart('Possible watchlist match. A compliance officer must decide.'),
        dataPart({ outcome: 'POSSIBLE_MATCH', owner: 'compliance' }),
      ]));
    } else {
      bus.publish(artifactUpdate(ids, 'screening-result', 'Screening outcome', [dataPart({ outcome: 'CLEAR' })]));
      bus.publish(statusUpdate(ids, TaskState.TASK_STATE_COMPLETED));
    }
    bus.finished();
  }

  async cancelTask(taskId: string, bus: ExecutionEventBus): Promise<void> {
    bus.publish(statusUpdate({ taskId, contextId: '' }, TaskState.TASK_STATE_CANCELED));
    bus.finished();
  }
}
