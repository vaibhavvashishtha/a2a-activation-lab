# A2A in one page

A2A (Agent2Agent) is an open protocol that lets agents built by different teams, in different languages, discover
each other and hand each other work. This repo uses protocol **v1.0** through the official JavaScript SDK
`@a2a-js/sdk` 1.3.0. Line numbers are for `main`.

| Concept | In one line | Where to see it |
|---|---|---|
| **Agent Card** | A JSON "business card" at `/.well-known/agent-card.json`: who the agent is, how to call it, what it can do | `src/agents/kyc/card.ts:5`; served by `src/shared/a2a.ts:101`; read by the client in `src/orchestrator/orchestrator.ts:97`. Try `npm run cards` |
| **Interface** | Where and how to call the agent: binding (`JSONRPC`, `HTTP+JSON`), protocol version, URL | `src/agents/kyc/card.ts:12`; mounted at `src/shared/a2a.ts:102` (JSON-RPC) and `:103` (REST) |
| **Skill** | One thing the agent can do, with tags and example inputs, so a client knows what to send | `src/agents/kyc/card.ts:22`, examples at `:28`. The Screening Agent's skill has none: that's T-301 |
| **Task** | One unit of work, with an id, a state, a history of messages and its results (artifacts). Every call here creates or continues one | first event of every call: `src/agents/funding/executor.ts:26` (new) and `:22` (follow-up) |
| **Task states** | `SUBMITTED → WORKING →` one of `COMPLETED`, `REJECTED`, `FAILED`, `CANCELED`, or a pause: `INPUT_REQUIRED`, `AUTH_REQUIRED` | `COMPLETED`: `src/agents/funding/executor.ts:45`; `REJECTED`: `src/agents/kyc/executor.ts:27`; `INPUT_REQUIRED`: `src/agents/funding/executor.ts:34` |
| **Message** | One turn of the conversation, from `ROLE_USER` (the client) or `ROLE_AGENT`, made of parts | `src/shared/a2a.ts:37` (user) and `:41` (agent). A status can carry a message: the reason for a rejection at `src/agents/kyc/executor.ts:27` |
| **Part** | A piece of content in a message or artifact: `text`, `data` (JSON), `url` or `raw` | `src/shared/a2a.ts:16` (text) and `:19` (data). The KYC rejection uses both: text for people, data for programs (`src/agents/kyc/executor.ts:28`) |
| **Artifact** | A result the task produced, with a name and parts | `src/agents/kyc/executor.ts:32` (`kyc-result`), `src/agents/funding/executor.ts:44` (`account`) |
| **contextId / follow-up** | A message that carries an existing `taskId` and `contextId` continues that task instead of starting a new one. That's how a paused task resumes | sent by `src/orchestrator/orchestrator.ts:115`; saved between commands by `src/orchestrator/orchestrator.ts:158` into `.state/`; handled by the agent at `src/agents/funding/executor.ts:20`. Try `npm run deposit -- APP-1003 12000` |
| **SendMessage** | The JSON-RPC method that sends a message and waits until the task stops (finishes or pauses) | `src/orchestrator/orchestrator.ts:130`. See it raw: `npm run trace -- APP-1001` |
| **Streaming** | `SendStreamingMessage` returns every event as it happens (server-sent events): the task, each status update, each artifact | client side `src/orchestrator/orchestrator.ts:121`; the card must say `capabilities.streaming: true` (`src/agents/kyc/card.ts:17`). Printing it live is T-305 |
| **Push notifications** | Instead of keeping a connection open, the agent calls a webhook the client registered when the task changes. For long tasks (hours, days) | Not used here: every card says `pushNotifications: false` (`src/agents/kyc/card.ts:17`). A compliance review that takes 2 days would be a good candidate |

## A2A vs MCP

| | MCP (Model Context Protocol) | A2A (Agent2Agent) |
|---|---|---|
| Connects | an agent to its **tools and data** | an agent to **another agent** |
| The other side is | a function: you call it and get a result | a peer with its own judgement, owner and lifecycle |
| Unit of work | a tool call | a task with states, that can pause and ask for input |
| Here | (not used) | KYC, Screening and Funding are owned by three teams; the orchestrator can't see inside them, only their cards |

Rule of thumb: if the other side is a capability you control, make it a tool (MCP). If it's owned by someone else
and decides things on its own, talk to it as an agent (A2A).

## On the wire

`npm run trace -- APP-1001` prints it. One call:

```json
{ "jsonrpc": "2.0", "id": 1, "method": "SendMessage",
  "params": { "message": { "messageId": "…", "role": "ROLE_USER",
              "parts": [ { "data": { "applicationId": "APP-1001", "name": "Asha Rao", … }, "mediaType": "application/json" } ] } } }
```

and its result:

```json
{ "jsonrpc": "2.0", "id": 1,
  "result": { "task": { "id": "…", "contextId": "…", "status": { "state": "TASK_STATE_COMPLETED" },
                        "artifacts": [ { "name": "kyc-result", "parts": [ { "data": { "outcome": "MATCH" } } ] } ] } } }
```

v1.0 names only. If you see `message/send`, `kind: "text"` or `final: true` in an example online, it's the older v0.3.
