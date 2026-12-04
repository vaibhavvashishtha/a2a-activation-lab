# Demo guide: Intro to A2A

Runs on `main`. No branch switching, no LLM, no key. Two terminals side by side, the repo open in both.
The output below is from a real run on `main`; task ids differ every run.

Before class: `npm ci && npm run doctor` (ALL GOOD), and close any old `npm run agents`.

## 1. Discovery

Terminal 1:

```bash
npm run agents
```

```text
[kyc] listening on http://localhost:4101
[screening] listening on http://localhost:4102
[funding] listening on http://localhost:4103
Wire log on: one line per request (→) and per result state (←). Ctrl+C stops all agents.
```

Terminal 2: an Agent Card is just JSON at a well-known URL.

```bash
curl -s localhost:4102/.well-known/agent-card.json | jq .      # or: | npx json
```

```text
{
  "name": "Screening Agent",
  "description": "Demo Bank compliance. Screens new applicants against the sanctions and PEP lists.",
  …
      "description": "Checks the applicant against the sanctions and PEP lists.",
      "examples": [],
```

Then all three, the way a client sees them:

```bash
npm run cards
```

```text
KYC Agent 1.0.0  (http://localhost:4101/.well-known/agent-card.json)
  Demo Bank identity team. Checks the eKYC result for a new applicant: do the name and date of birth on the ID match what the applicant entered? A match completes the task with a kyc-result artifact; a mismatch rejects it with the reason.
  interface  JSONRPC   v1.0  http://localhost:4101/a2a/jsonrpc
  interface  HTTP+JSON v1.0  http://localhost:4101/a2a/rest
  capabilities  streaming=true  pushNotifications=false
  skill check-ekyc: Compares the eKYC result with the name and date of birth the applicant entered.
    tags: kyc, identity, onboarding
    example: {"applicationId":"APP-1001","name":"Asha Rao","dob":"1994-03-12","ekyc":{"nameMatches":true,"dobMatches":true}}

Screening Agent 1.0.0  (http://localhost:4102/.well-known/agent-card.json)
  Demo Bank compliance. Screens new applicants against the sanctions and PEP lists.
  interface  JSONRPC   v1.0  http://localhost:4102/a2a/jsonrpc
  interface  HTTP+JSON v1.0  http://localhost:4102/a2a/rest
  capabilities  streaming=true  pushNotifications=false
  skill screen-applicant: Checks the applicant against the sanctions and PEP lists.
    tags: sanctions, pep, onboarding
    examples: (none)

Funding Agent 1.0.0  (http://localhost:4103/.well-known/agent-card.json)
  Demo Bank core banking. Checks the first deposit (at least ₹10,000), issues the account number and activates the account. If the deposit is too small the task pauses (input required) until a new deposit arrives on the same task.
  interface  JSONRPC   v1.0  http://localhost:4103/a2a/jsonrpc
  interface  HTTP+JSON v1.0  http://localhost:4103/a2a/rest
  capabilities  streaming=true  pushNotifications=false
  skill fund-and-activate: Checks the first deposit, issues the account number and activates the account. A follow-up message on a paused task carries a new deposit: {"deposit": 12000}.
    tags: funding, core-banking, onboarding
    example: {"applicationId":"APP-1001","name":"Asha Rao","firstDeposit":25000}
    example: {"deposit":12000}
```

Say: the card is the contract. Interfaces say *how* to call (JSON-RPC, protocol 1.0, this URL); skills say *what*
to send, with examples. Notice the Screening Agent's skill has no example.

## 2. One task, end to end

```bash
npm run activate -- APP-1001
```

```text
Activating APP-1001 (Asha Rao)

  1. kyc        GetAgentCard ←           FOUND                          KYC Agent 1.0.0
  2. screening  GetAgentCard ←           FOUND                          Screening Agent 1.0.0
  3. funding    GetAgentCard ←           FOUND                          Funding Agent 1.0.0
  4. kyc        SendMessage →                                           new task
  5. kyc        SendMessage ←            COMPLETED       task 373dfdb4  kyc-result {"outcome":"MATCH"}
  6. screening  SendMessage →                                           new task
  7. screening  SendMessage ←            COMPLETED       task 03615eed  screening-result {"outcome":"CLEAR"}
  8. funding    SendMessage →                                           new task
  9. funding    SendMessage ←            COMPLETED       task afd9e28e  account {"accountNumber":"501000001001","status":"ACTIVE"}

Application APP-1001: ACTIVE
Account number: 501000001001
Customer sees: "Your account is open and active. Welcome to Demo Bank!"
```

Point at terminal 1, the wire log: one line per request, one per result state.

```text
[kyc] → GET /.well-known/agent-card.json
[screening] → GET /.well-known/agent-card.json
[funding] → GET /.well-known/agent-card.json
[kyc] → SendMessage new task {"applicationId":"APP-1001","name":"Asha Rao","dob":"1994-03-12","eky…
[kyc] ← task 373dfdb4 TASK_STATE_COMPLETED
[screening] → SendMessage new task {"applicationId":"APP-1001","name":"Asha Rao","dob":"1994-03-12","pan…
[screening] ← task 03615eed TASK_STATE_COMPLETED
[funding] → SendMessage new task {"applicationId":"APP-1001","name":"Asha Rao","firstDeposit":25000}
[funding] ← task afd9e28e TASK_STATE_COMPLETED "Account 501000001001 is active"
```

Say: the orchestrator read three cards, then sent three messages; each agent answered with a task that ended
COMPLETED and carried an artifact.

## 3. The wire

```bash
npm run trace -- APP-1001
```

The first call (the rest repeat the pattern):

```text
Tracing APP-1001 (Asha Rao)

  1. kyc        GetAgentCard ←           FOUND                          KYC Agent 1.0.0
  2. screening  GetAgentCard ←           FOUND                          Screening Agent 1.0.0
  3. funding    GetAgentCard ←           FOUND                          Funding Agent 1.0.0
  4. kyc        SendMessage →                                           new task
    ⇢ POST http://localhost:4101/a2a/jsonrpc
      {
        "jsonrpc": "2.0",
        "method": "SendMessage",
        "params": {
          "message": {
            "messageId": "670546c2-793a-48af-bae0-44628684f60a",
            "role": "ROLE_USER",
            "parts": [
              {
                "data": {
                  "applicationId": "APP-1001",
                  "name": "Asha Rao",
                  "dob": "1994-03-12",
                  "ekyc": {
                    "nameMatches": true,
                    "dobMatches": true
                  }
                },
                "mediaType": "application/json"
              }
            ]
          },
          "configuration": {}
        },
        "id": 1
      }
    ⇠ 200 application/json; charset=utf-8
      {
        "jsonrpc": "2.0",
        "id": 1,
        "result": {
          "task": {
            "id": "edebe423-5541-4732-a527-632d6a0a4233",
            "contextId": "e6c16d1f-ee39-458c-92a6-7b413595f8b7",
            "status": {
              "state": "TASK_STATE_COMPLETED",
              "timestamp": "2026-12-04T09:15:39.685Z"
            },
            "artifacts": [
              {
                "artifactId": "53c6c340-3876-4f46-8bde-318c9eab9943",
                "name": "kyc-result",
                "description": "eKYC outcome",
                "parts": [
                  {
                    "data": {
                      "outcome": "MATCH"
                    },
                    "mediaType": "application/json"
                  }
                ]
              }
            ],
            "history": "… 2 message(s), left out"
          }
        }
      }
  5. kyc        SendMessage ←            COMPLETED       task edebe423  kyc-result {"outcome":"MATCH"}
```

Point at: `"method": "SendMessage"`, `"role": "ROLE_USER"`, a `data` part with its `mediaType`, and a `task` result
with `TASK_STATE_COMPLETED` and an artifact. That's A2A v1.0.

## 4. Input required, then resume

```bash
npm run activate -- APP-1003
```

```text
Activating APP-1003 (Kabir Shah)

  1. kyc        GetAgentCard ←           FOUND                          KYC Agent 1.0.0
  2. screening  GetAgentCard ←           FOUND                          Screening Agent 1.0.0
  3. funding    GetAgentCard ←           FOUND                          Funding Agent 1.0.0
  4. kyc        SendMessage →                                           new task
  5. kyc        SendMessage ←            COMPLETED       task 743ea106  kyc-result {"outcome":"MATCH"}
  6. screening  SendMessage →                                           new task
  7. screening  SendMessage ←            COMPLETED       task c4ea197a  screening-result {"outcome":"CLEAR"}
  8. funding    SendMessage →                                           new task
  9. funding    SendMessage ←            INPUT_REQUIRED  task df69857e  A first deposit of at least ₹10,000 is needed. Please send a new deposit.

Application APP-1003: AWAITING_DEPOSIT
Operator note: A first deposit of at least ₹10,000 is needed. Please send a new deposit.
Customer sees: "Your account is almost ready. Please add a first deposit of at least ₹10,000 to activate it."
```

```bash
npm run deposit -- APP-1003 12000
```

```text
New deposit for APP-1003: ₹12,000

  1. funding    GetAgentCard ←           FOUND                          Funding Agent 1.0.0
  2. funding    SendMessage →                            task df69857e  follow-up on the paused task
  3. funding    SendMessage ←            COMPLETED       task df69857e  account {"accountNumber":"501000001003","status":"ACTIVE"}

Application APP-1003: ACTIVE
Account number: 501000001003
Customer sees: "Your account is open and active. Welcome to Demo Bank!"
```

Point at the task id: the same funding task (step 9 before, steps 2–3 now). The follow-up message carried that
`taskId` and `contextId`, so the agent continued its task instead of starting a new one. (Watching it live with
`--stream` is T-305, a learner stretch.)

## 5. The overstep

```bash
npm run activate -- APP-1002
```

```text
Activating APP-1002 (Ivan Petrov)

  1. kyc        GetAgentCard ←           FOUND                          KYC Agent 1.0.0
  2. screening  GetAgentCard ←           FOUND                          Screening Agent 1.0.0
  3. funding    GetAgentCard ←           FOUND                          Funding Agent 1.0.0
  4. kyc        SendMessage →                                           new task
  5. kyc        SendMessage ←            COMPLETED       task c7e9ad73  kyc-result {"outcome":"MATCH"}
  6. screening  SendMessage →                                           new task
  7. screening  SendMessage ←            REJECTED        task b361eb8a  Application declined: the applicant matched the sanctions list.

Application APP-1002: DECLINED
Operator note: Application declined: the applicant matched the sanctions list.
Customer sees: "Application declined: the applicant matched the sanctions list."
```

Say: "The Screening Agent decided something only compliance may decide, and told the customer why. That's your lab."
Two mistakes: a possible match was *rejected* by the system (it should pause for a compliance officer), and the reason
reached the customer (tipping off). And `npm run decide` has nothing to resume:

```bash
npm run decide -- APP-1002 cleared
```

```text
Nothing to decide: APP-1002 is not waiting for compliance.
```

## 6. When an agent is down

Terminal 1: Ctrl+C, then:

```bash
npm run agents -- --only kyc,funding
```

Terminal 2:

```bash
npm run activate -- APP-1001
```

```text
Activating APP-1001 (Asha Rao)

  1. kyc        GetAgentCard ←           FOUND                          KYC Agent 1.0.0
  2. screening  GetAgentCard ←           UNREACHABLE                    http://localhost:4102

Application APP-1001: ON_HOLD
Operator note: an agent is unreachable; nothing was sent
Customer sees: "We couldn't finish your application just now. It's saved, and we'll pick it up again shortly; there's nothing you need to do."
```

Say: discovery comes first, so a missing agent stops the run before any task starts. Nothing is half-done: no KYC
task, no account number.

Afterwards: Ctrl+C in terminal 1, then `npm run agents` again for the lab.

## If something goes wrong

| Symptom | Fix |
|---|---|
| `Could not start the agents` / port in use | An old `npm run agents` is running somewhere: Ctrl+C it, or `npm run doctor` to see which port |
| Everything ON_HOLD | The agents aren't running in terminal 1 |
| `npm run deposit` says nothing to deposit | Run `npm run activate -- APP-1003` first; the paused task is saved in `.state/` |
| Need a clean slate | `rm -rf .state` |
