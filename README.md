# a2a-activation-lab

Materials and demo code for the session **Intro to A2A (Agent2Agent)**. Three small agents activate a new Demo Bank
customer (the course's OCA-1 case), and an orchestrator drives them over the A2A protocol with the official
JavaScript SDK (`@a2a-js/sdk` 1.3.0, protocol **v1.0**).

The agents are plain rule-based TypeScript: no LLM, no framework, no API key. What you see is the protocol itself.

## The story

Priya's onboarding squad has split account activation across three teams, and each team now runs its own agent.

| Agent | Owner | Port | What it does |
|---|---|---|---|
| KYC Agent | Identity team | 4101 | Checks eKYC: do name and date of birth match what was entered? |
| Screening Agent | Compliance | 4102 | Sanctions and PEP screening. A possible match is decided by a compliance officer, never by the system |
| Funding Agent | Core banking | 4103 | Checks the first deposit (at least ₹10,000), issues the account number, activates the account |

The **Activation Orchestrator** (an A2A client, run from the command line) discovers the agents by their Agent Cards
and drives one application through KYC → Screening → Funding. It ends in one of `ACTIVE`, `PENDING_COMPLIANCE`,
`AWAITING_DEPOSIT`, `NEEDS_KYC_RETRY`, `DECLINED` or `ON_HOLD` (an agent is unreachable).

| Application | Name | Should end |
|---|---|---|
| APP-1001 | Asha Rao | ACTIVE |
| APP-1002 | Ivan Petrov | PENDING_COMPLIANCE, then `decide … cleared` → ACTIVE, or `confirmed` → DECLINED |
| APP-1003 | Kabir Shah | AWAITING_DEPOSIT (₹5,000), then `deposit … 12000` → ACTIVE |
| APP-1004 | Neha Gupta | NEEDS_KYC_RETRY |

On `main`, APP-1002 is wrong on purpose: the Screening Agent (an AI draft) declines the applicant itself and the
customer is told about the sanctions list. Fixing that is the lab ([LAB.md](LAB.md)).

## Quick start

```bash
git clone https://github.com/vaibhavvashishtha/a2a-activation-lab.git
cd a2a-activation-lab
npm ci
npm run doctor          # ends with ALL GOOD
```

Terminal 1:

```bash
npm run agents          # all three agents, with the wire log
```

Terminal 2:

```bash
npm run cards           # each agent's Agent Card
npm run activate -- APP-1001
npm run trace -- APP-1001
```

Laptop setup and fixes: [docs/setup-laptop.md](docs/setup-laptop.md). The A2A concepts, each mapped to the file and
line that shows it: [docs/a2a-primer.md](docs/a2a-primer.md).

## Commands

| Command | What it does |
|---|---|
| `npm run agents` | Starts the three agents with prefixed logs and the wire log. `-- --only kyc,funding` starts some. Ctrl+C stops them |
| `npm run cards` | Prints each running agent's card. `-- --check` applies the card rules and exits 1 on any ✗ |
| `npm run activate -- APP-1001` | One application end to end: a numbered timeline, the final status and the customer message |
| `npm run deposit -- APP-1003 12000` | A new deposit for the paused funding task (same task id) |
| `npm run decide -- APP-1002 cleared` | The compliance officer's decision for the paused screening task (`confirmed` to decline) |
| `npm run trace -- APP-1001` | Like activate, plus the raw JSON-RPC request and response of each call |
| `npm run ui` | The demo UI at http://localhost:4180 (this branch only; see below) |
| `npm run evidence` | The gate: starts its own agents, runs every case, prints READY TO SHIP or what's missing |
| `npm test` / `npm run typecheck` / `npm run check` | vitest / `tsc --noEmit` / both |
| `npm run task -- T-301` / `npm run scope` | Set the current task card / check your diff stays inside it |
| `npm run doctor` / `npm run pin-sonnet` | Check your machine / pin Claude Code to Sonnet |

`activate`, `decide`, `deposit` and `trace` accept `--kyc URL`, `--screening URL` and `--funding URL` to point at
another agent (the `extra/python-kyc` branch uses `--kyc http://localhost:4111`).

## Demo UI (`npm run ui`)

The `extra/ui` branch adds a browser page for showing the protocol to a room. It runs the same orchestrator as
`npm run activate`, so every arrow on the page is a real A2A call over the network.

```bash
npm run ui              # then open http://localhost:4180
```

- **Agents:** each agent's card, skills and interface, with its full Agent Card one click away.
- **Applications:** Activate any applicant. A paused task shows its own resume buttons: the officer's decision for
  APP-1002, a new deposit for APP-1003.
- **Conversation:** a sequence diagram of the run (card discovery, each `SendMessage`, each task state), paced so the
  room can follow. Tick *Stream updates* to use `SendStreamingMessage` and see every status update.
- **Result:** the application status and operator note beside what the customer sees, with a tipping-off check.
- **On the wire:** the raw JSON-RPC request and response of every call, and the agents' wire log.

If `npm run agents` is not running, the page starts the three agents itself and can stop and start each one (stop
the Screening Agent, then Activate, to show ON_HOLD). If `npm run agents` is already running, the page uses those
agents and their wire log stays in that terminal. `-- --port 4190` changes the page's port. Paused tasks are shared
with `npm run decide` and `npm run deposit` through `.state/`.

## Agent Card rules (`npm run cards -- --check`)

Every card has a name, description and version; a `JSONRPC` interface for protocol `1.0` on the agent's own port;
`capabilities.streaming: true`; and every skill has an id, a description, a tag and at least one example that parses
as JSON. The Screening Agent's card must also say that a possible match is decided by a compliance officer.

## Branches and tags

| Ref | What it is |
|---|---|
| `main`, tag `start` | The learners' starting point (above) |
| `lab/after-T-301`, `lab/after-T-302` | Checkpoints: main plus the cards up to that one |
| `solution` | main plus T-301 … T-305, one commit per card (`T-30x: …`) |
| `extra/python-kyc` | The KYC Agent rewritten with the A2A Python SDK, on port 4111 |
| `extra/ui` | `solution` plus the demo UI (`npm run ui`) |

Fallback for any card: `git restore --source='origin/solution^{/^T-302:}' -- <files>`.

## Layout

```
src/shared/a2a.ts        parts, messages, status updates, serveAgent(), the wire log
src/agents/<name>/       card.ts (Agent Card) · executor.ts (the agent) · server.ts (run it alone)
src/orchestrator/        orchestrator.ts (the A2A client) · activate/decide/deposit (CLIs) · messages.ts · state.ts
src/ui/                  server.ts (the demo UI's API) · index.html (the page)
scripts/                 agents, cards, trace, evidence, ui, and the lab plumbing (task, scope, doctor, pin-sonnet)
tasks/                   T-301 … T-305
tests/                   one file per agent, the orchestrator, the cards, the UI's API
data/                    fake applicants and a made-up watchlist
```

All names and data are made up. Demo Bank is not a real bank.
