# CLAUDE.md

Lab repo for "Intro to A2A (Agent2Agent)". Demo Bank's online account opening (OCA-1): activating a new customer.
Node 22, TypeScript (ESM) run with `tsx`, vitest, express 5, `@a2a-js/sdk` 1.3.0. No database, no LLM in the agents.

## The system

- Three A2A agents, rule-based: **KYC** (4101, identity), **Screening** (4102, compliance: sanctions and PEP),
  **Funding** (4103, core banking: first deposit ≥ ₹10,000, account number).
- The **orchestrator** (`src/orchestrator/orchestrator.ts`) is an A2A client: it reads the Agent Cards, then drives
  KYC → Screening → Funding.
- Application statuses: `ACTIVE`, `PENDING_COMPLIANCE`, `AWAITING_DEPOSIT`, `NEEDS_KYC_RETRY`, `DECLINED`, `ON_HOLD`.
- Paused tasks (agent, `taskId`, `contextId`) live in `.state/<applicationId>.json`; `decide` and `deposit` send a
  follow-up message to the same task.

## Rules

- A possible sanctions or PEP match is a **compliance officer's** decision. The agent pauses the task
  (`TASK_STATE_INPUT_REQUIRED`); code never decides it.
- **No tipping off.** For `PENDING_COMPLIANCE` and `DECLINED` the customer sees only the fixed strings in
  `src/orchestrator/messages.ts`: never a word about sanctions, screening, PEP, watchlists or compliance. (A KYC
  mismatch may tell the customer why.)
- **A2A v1.0 names only**: `SendMessage`, `SendStreamingMessage`, `TaskState.TASK_STATE_*`, `Role.ROLE_*`, parts as
  `{ content: { $case: 'text' | 'data', value } }`, `supportedInterfaces` in the card. Never v0.3 names
  (`message/send`, `tasks/get`, `kind: "text"`, `TextPart`, `DataPart`, `final: true`, a top-level card `url`,
  `A2AExpressApp`). If unsure of an SDK call, read `node_modules/@a2a-js/sdk/dist/*.d.ts`, not your memory.
- `data/` is fake data. Never edit it.

## House rules

- One task card at a time. Run `npm run task -- <id>` first; change only the files in its `scope:`.
- Tests first: write the card's "Checked by" tests, then the code.
- Before you commit: `npm test` and `npm run scope` must pass.
- Done means `npm run evidence` prints READY TO SHIP.
- Imports use `.js` suffixes.
