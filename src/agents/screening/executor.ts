// Screening Agent (first AI draft). Checks the applicant's name against data/watchlist.json.
import { readFileSync } from 'node:fs';
import { TaskState } from '@a2a-js/sdk';
import type { AgentExecutor, ExecutionEventBus, RequestContext } from '@a2a-js/sdk/server';
import { artifactUpdate, dataPart, readData, statusUpdate, submittedTask, textPart } from '../../shared/a2a.js';

interface WatchlistEntry { name: string; list: string }
const watchlist: WatchlistEntry[] = JSON.parse(
  readFileSync(new URL('../../../data/watchlist.json', import.meta.url), 'utf8'),
).entries;

const normalise = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ');
export const watchlistHit = (name: string): WatchlistEntry | undefined =>
  watchlist.find((entry) => normalise(entry.name) === normalise(name));

export class ScreeningExecutor implements AgentExecutor {
  async execute(ctx: RequestContext, bus: ExecutionEventBus): Promise<void> {
    const ids = { taskId: ctx.taskId, contextId: ctx.contextId };
    bus.publish(submittedTask(ids, ctx.userMessage));
    bus.publish(statusUpdate(ids, TaskState.TASK_STATE_WORKING, [textPart('Screening against the watchlist')]));

    const input = readData(ctx.userMessage);
    const hit = watchlistHit(String(input.name ?? ''));

    if (hit) {
      bus.publish(statusUpdate(ids, TaskState.TASK_STATE_REJECTED, [
        textPart('Application declined: the applicant matched the sanctions list.'),
        dataPart({ outcome: 'MATCH', list: hit.list }),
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
