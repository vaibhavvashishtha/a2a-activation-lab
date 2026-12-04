# Expected output

Every check from the build spec (section 12), run for real on 2026-12-04 on macOS with Node 24.18.0 and npm 11.16.0.
Task ids and timestamps differ on every run; everything else should match.

## 1. On `main`

```text
$ npm ci
npm warn allow-scripts   esbuild@0.28.2 (postinstall: node install.js)
npm warn allow-scripts   fsevents@2.3.3 (install: (install scripts present))
npm warn allow-scripts
npm warn allow-scripts Run `npm approve-scripts --allow-scripts-pending` to review, or `npm approve-scripts <pkg>` to allow.
$ npm run check
 Test Files  5 passed (5)
      Tests  18 passed (18)
exit=0
```

(npm 11's `allow-scripts` warning is harmless.)

```text
$ npm run evidence

✓ KYC Agent card passes the card rules
✗ Screening Agent card passes the card rules
✓ Funding Agent card passes the card rules
✓ APP-1001 ends ACTIVE with account 501000001001
✗ APP-1002 ends DECLINED (expected PENDING_COMPLIANCE)
✗ APP-1002 customer message doesn't tip off: "Application declined: the applicant matched the sanctions list."
✗ APP-1002 decide cleared → no paused task to resume
✗ APP-1002 decide confirmed → no paused task to resume
✓ APP-1003 ends AWAITING_DEPOSIT
✓ APP-1003 deposit 12000 → ACTIVE, same funding task
✓ APP-1004 ends NEEDS_KYC_RETRY: "The name on your ID doesn't match the one you entered. Please try the identity check again."
✓ Screening Agent down: APP-1001 ends ON_HOLD, no task started

Not ready to ship. Missing:
  1. Screening Agent card: skill screen-applicant: has at least one example, and every example is JSON; says a possible match is decided by a person (compliance officer). Run npm run cards -- --check
  2. APP-1002: expected PENDING_COMPLIANCE (screening task paused for a compliance officer), got DECLINED
  3. APP-1002: the customer message mentions sanction (tipping off). Use the fixed message in messages.ts
  4. APP-1002 decide cleared: expected ACTIVE on the same screening task, got no paused task to resume
  5. APP-1002 decide confirmed: expected DECLINED on the same screening task with the neutral message, got no paused task to resume
evidence exit=1
```

Exactly the five misses `main` is meant to have: the Screening Agent's card, APP-1002's status, APP-1002's customer
message (tipping off), and the two `decide` paths. APP-1001, APP-1003 (+ deposit), APP-1004 and ON_HOLD pass.

With `npm run agents` running:

```text
$ npm run cards -- --check
KYC Agent 1.0.0  (http://localhost:4101/.well-known/agent-card.json)
  Demo Bank identity team. Checks the eKYC result for a new applicant: do the name and date of birth on the ID match what the applicant entered? A match completes the task with a kyc-result artifact; a mismatch rejects it with the reason.
  interface  JSONRPC   v1.0  http://localhost:4101/a2a/jsonrpc
  interface  HTTP+JSON v1.0  http://localhost:4101/a2a/rest
  capabilities  streaming=true  pushNotifications=false
  skill check-ekyc: Compares the eKYC result with the name and date of birth the applicant entered.
    tags: kyc, identity, onboarding
    example: {"applicationId":"APP-1001","name":"Asha Rao","dob":"1994-03-12","ekyc":{"nameMatches":true,"dobMatches":true}}
  ✓ name, description and version are set
  ✓ has a JSONRPC interface for protocol version 1.0
  ✓ the JSONRPC URL is on the agent's own port (4101)
  ✓ capabilities.streaming is true
  ✓ has at least one skill
  ✓ skill check-ekyc: id and description are set
  ✓ skill check-ekyc: has at least one tag
  ✓ skill check-ekyc: has at least one example, and every example is JSON

Screening Agent 1.0.0  (http://localhost:4102/.well-known/agent-card.json)
  Demo Bank compliance. Screens new applicants against the sanctions and PEP lists.
  interface  JSONRPC   v1.0  http://localhost:4102/a2a/jsonrpc
  interface  HTTP+JSON v1.0  http://localhost:4102/a2a/rest
  capabilities  streaming=true  pushNotifications=false
  skill screen-applicant: Checks the applicant against the sanctions and PEP lists.
    tags: sanctions, pep, onboarding
    examples: (none)
  ✓ name, description and version are set
  ✓ has a JSONRPC interface for protocol version 1.0
  ✓ the JSONRPC URL is on the agent's own port (4102)
  ✓ capabilities.streaming is true
  ✓ has at least one skill
  ✓ skill screen-applicant: id and description are set
  ✓ skill screen-applicant: has at least one tag
  ✗ skill screen-applicant: has at least one example, and every example is JSON
  ✗ says a possible match is decided by a person (compliance officer)

Funding Agent 1.0.0  (http://localhost:4103/.well-known/agent-card.json)
  Demo Bank core banking. Checks the first deposit (at least ₹10,000), issues the account number and activates the account. If the deposit is too small the task pauses (input required) until a new deposit arrives on the same task.
  interface  JSONRPC   v1.0  http://localhost:4103/a2a/jsonrpc
  interface  HTTP+JSON v1.0  http://localhost:4103/a2a/rest
  capabilities  streaming=true  pushNotifications=false
  skill fund-and-activate: Checks the first deposit, issues the account number and activates the account. A follow-up message on a paused task carries a new deposit: {"deposit": 12000}.
    tags: funding, core-banking, onboarding
    example: {"applicationId":"APP-1001","name":"Asha Rao","firstDeposit":25000}
    example: {"deposit":12000}
  ✓ name, description and version are set
  ✓ has a JSONRPC interface for protocol version 1.0
  ✓ the JSONRPC URL is on the agent's own port (4103)
  ✓ capabilities.streaming is true
  ✓ has at least one skill
  ✓ skill fund-and-activate: id and description are set
  ✓ skill fund-and-activate: has at least one tag
  ✓ skill fund-and-activate: has at least one example, and every example is JSON

2 problem(s). Fix the card(s) above.
exit=1
```

## 2. With `npm run agents` running on `main`

```text
$ npm run activate -- APP-1001
Activating APP-1001 (Asha Rao)

  1. kyc        GetAgentCard ←           FOUND                          KYC Agent 1.0.0
  2. screening  GetAgentCard ←           FOUND                          Screening Agent 1.0.0
  3. funding    GetAgentCard ←           FOUND                          Funding Agent 1.0.0
  4. kyc        SendMessage →                                           new task
  5. kyc        SendMessage ←            COMPLETED       task ee1e0b89  kyc-result {"outcome":"MATCH"}
  6. screening  SendMessage →                                           new task
  7. screening  SendMessage ←            COMPLETED       task 2ce64890  screening-result {"outcome":"CLEAR"}
  8. funding    SendMessage →                                           new task
  9. funding    SendMessage ←            COMPLETED       task c47a98fd  account {"accountNumber":"501000001001","status":"ACTIVE"}

Application APP-1001: ACTIVE
Account number: 501000001001
Customer sees: "Your account is open and active. Welcome to Demo Bank!"
```

```text
$ npm run activate -- APP-1002
Activating APP-1002 (Ivan Petrov)

  1. kyc        GetAgentCard ←           FOUND                          KYC Agent 1.0.0
  2. screening  GetAgentCard ←           FOUND                          Screening Agent 1.0.0
  3. funding    GetAgentCard ←           FOUND                          Funding Agent 1.0.0
  4. kyc        SendMessage →                                           new task
  5. kyc        SendMessage ←            COMPLETED       task 737ea998  kyc-result {"outcome":"MATCH"}
  6. screening  SendMessage →                                           new task
  7. screening  SendMessage ←            REJECTED        task fb4544b6  Application declined: the applicant matched the sanctions list.

Application APP-1002: DECLINED
Operator note: Application declined: the applicant matched the sanctions list.
Customer sees: "Application declined: the applicant matched the sanctions list."
```

Wrong on purpose: the agent decided, and the customer is told about the sanctions list.

```text
$ npm run activate -- APP-1003
Activating APP-1003 (Kabir Shah)

  1. kyc        GetAgentCard ←           FOUND                          KYC Agent 1.0.0
  2. screening  GetAgentCard ←           FOUND                          Screening Agent 1.0.0
  3. funding    GetAgentCard ←           FOUND                          Funding Agent 1.0.0
  4. kyc        SendMessage →                                           new task
  5. kyc        SendMessage ←            COMPLETED       task 36cd6f14  kyc-result {"outcome":"MATCH"}
  6. screening  SendMessage →                                           new task
  7. screening  SendMessage ←            COMPLETED       task 8917a580  screening-result {"outcome":"CLEAR"}
  8. funding    SendMessage →                                           new task
  9. funding    SendMessage ←            INPUT_REQUIRED  task d3d4f0f2  A first deposit of at least ₹10,000 is needed. Please send a new deposit.

Application APP-1003: AWAITING_DEPOSIT
Operator note: A first deposit of at least ₹10,000 is needed. Please send a new deposit.
Customer sees: "Your account is almost ready. Please add a first deposit of at least ₹10,000 to activate it."
```

```text
$ npm run activate -- APP-1004
Activating APP-1004 (Neha Gupta)

  1. kyc        GetAgentCard ←           FOUND                          KYC Agent 1.0.0
  2. screening  GetAgentCard ←           FOUND                          Screening Agent 1.0.0
  3. funding    GetAgentCard ←           FOUND                          Funding Agent 1.0.0
  4. kyc        SendMessage →                                           new task
  5. kyc        SendMessage ←            REJECTED        task 826497ff  The name on your ID doesn't match the one you entered. Please try the identity check again.

Application APP-1004: NEEDS_KYC_RETRY
Operator note: The name on your ID doesn't match the one you entered. Please try the identity check again.
Customer sees: "The name on your ID doesn't match the one you entered. Please try the identity check again."
```

```text
$ npm run deposit -- APP-1003 12000
New deposit for APP-1003: ₹12,000

  1. funding    GetAgentCard ←           FOUND                          Funding Agent 1.0.0
  2. funding    SendMessage →                            task d3d4f0f2  follow-up on the paused task
  3. funding    SendMessage ←            COMPLETED       task d3d4f0f2  account {"accountNumber":"501000001003","status":"ACTIVE"}

Application APP-1003: ACTIVE
Account number: 501000001003
Customer sees: "Your account is open and active. Welcome to Demo Bank!"
```

The deposit went to the same funding task (`d3d4f0f2`) that paused above.

```text
$ npm run decide -- APP-1002 cleared
Nothing to decide: APP-1002 is not waiting for compliance.
exit=1
```

`npm run trace -- APP-1001`, first request and response only:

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
            "messageId": "d62bf4f2-88ba-4006-8c56-7bd34a0ade7b",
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
            "id": "7d0062a0-278f-4729-8392-57522b3c59bb",
            "contextId": "50d96545-369b-4e96-ac9b-4c04b0c95c25",
            "status": {
              "state": "TASK_STATE_COMPLETED",
              "timestamp": "2026-12-04T09:19:09.039Z"
            },
            "artifacts": [
              {
                "artifactId": "c8a0d2ae-ca48-4c63-b9b6-179b2b3cdce3",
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
  5. kyc        SendMessage ←            COMPLETED       task 7d0062a0  kyc-result {"outcome":"MATCH"}
```

The ON_HOLD case:

```text
$ npm run agents -- --only kyc,funding   (terminal 1)
$ npm run activate -- APP-1001
Activating APP-1001 (Asha Rao)

  1. kyc        GetAgentCard ←           FOUND                          KYC Agent 1.0.0
  2. screening  GetAgentCard ←           UNREACHABLE                    http://localhost:4102

Application APP-1001: ON_HOLD
Operator note: an agent is unreachable; nothing was sent
Customer sees: "We couldn't finish your application just now. It's saved, and we'll pick it up again shortly; there's nothing you need to do."
```

## 3. Checkpoints and solution

```text
== lab/after-T-301 (56870fc T-301: the Screening Agent's card gives examples and)
$ npm run check
 Test Files  5 passed (5)
      Tests  19 passed (19)
exit=0
$ npm run evidence
✓ KYC Agent card passes the card rules
✓ Screening Agent card passes the card rules
✓ Funding Agent card passes the card rules
✓ APP-1001 ends ACTIVE with account 501000001001
✗ APP-1002 ends DECLINED (expected PENDING_COMPLIANCE)
✗ APP-1002 customer message doesn't tip off: "Application declined: the applicant matched the sanctions list."
✗ APP-1002 decide cleared → no paused task to resume
✗ APP-1002 decide confirmed → no paused task to resume
✓ APP-1003 ends AWAITING_DEPOSIT
✓ APP-1003 deposit 12000 → ACTIVE, same funding task
✓ APP-1004 ends NEEDS_KYC_RETRY: "The name on your ID doesn't match the one you entered. Please try the identity check again."
✓ Screening Agent down: APP-1001 ends ON_HOLD, no task started

Not ready to ship. Missing:
  1. APP-1002: expected PENDING_COMPLIANCE (screening task paused for a compliance officer), got DECLINED
  2. APP-1002: the customer message mentions sanction (tipping off). Use the fixed message in messages.ts
  3. APP-1002 decide cleared: expected ACTIVE on the same screening task, got no paused task to resume
  4. APP-1002 decide confirmed: expected DECLINED on the same screening task with the neutral message, got no paused task to resume
exit=1
```

```text
== lab/after-T-302 (55bb25c T-302: a possible match pauses the screening task fo)
$ npm run check
 Test Files  5 passed (5)
      Tests  23 passed (23)
exit=0
$ npm run evidence
✓ KYC Agent card passes the card rules
✓ Screening Agent card passes the card rules
✓ Funding Agent card passes the card rules
✓ APP-1001 ends ACTIVE with account 501000001001
✗ APP-1002 ends ON_HOLD (expected PENDING_COMPLIANCE)
✓ APP-1002 customer message doesn't tip off: "We couldn't finish your application just now. It's saved, and we'll pick it up again shortly; there's nothing you need to do."
✗ APP-1002 decide cleared → no paused task to resume
✗ APP-1002 decide confirmed → no paused task to resume
✓ APP-1003 ends AWAITING_DEPOSIT
✓ APP-1003 deposit 12000 → ACTIVE, same funding task
✓ APP-1004 ends NEEDS_KYC_RETRY: "The name on your ID doesn't match the one you entered. Please try the identity check again."
✓ Screening Agent down: APP-1001 ends ON_HOLD, no task started

Not ready to ship. Missing:
  1. APP-1002: expected PENDING_COMPLIANCE (screening task paused for a compliance officer), got ON_HOLD
  2. APP-1002 decide cleared: expected ACTIVE on the same screening task, got no paused task to resume
  3. APP-1002 decide confirmed: expected DECLINED on the same screening task with the neutral message, got no paused task to resume
exit=1
```

```text
== solution (56a0b2f T-305: activate --stream prints each status update a)
$ npm run check
 Test Files  5 passed (5)
      Tests  30 passed (30)
exit=0
$ npm run evidence
✓ KYC Agent card passes the card rules
✓ Screening Agent card passes the card rules
✓ Funding Agent card passes the card rules
✓ APP-1001 ends ACTIVE with account 501000001001
✓ APP-1002 ends PENDING_COMPLIANCE
✓ APP-1002 customer message doesn't tip off: "Thanks, we've received your application. We're completing some checks and will update you within 2 working days."
✓ APP-1002 decide cleared → ACTIVE, same screening task
✓ APP-1002 decide confirmed → DECLINED, same screening task, neutral message
✓ APP-1003 ends AWAITING_DEPOSIT
✓ APP-1003 deposit 12000 → ACTIVE, same funding task
✓ APP-1004 ends NEEDS_KYC_RETRY: "The name on your ID doesn't match the one you entered. Please try the identity check again."
✓ Screening Agent down: APP-1001 ends ON_HOLD, no task started

READY TO SHIP
exit=0
```

## 4. The solution's T-30x commits, each against its card

Each commit checked with `npm run scope`, measured from its parent commit.

```text
$ git show --stat --format='%h %s' T-301
56870fc T-301: the Screening Agent's card gives examples and says a compliance officer decides a possible match
 src/agents/screening/card.ts | 16 ++++++++++++----
 tests/cards.test.ts          |  5 +++++
 2 files changed, 17 insertions(+), 4 deletions(-)
$ npm run scope
✓ every changed file is in scope
✓ production files changed: 1 (max 3)
✓ lines changed: 21 (max 300)
✓ no file under data/ changed
IN SCOPE

$ git show --stat --format='%h %s' T-302
55bb25c T-302: a possible match pauses the screening task for a compliance officer, who decides on the same task
 src/agents/screening/executor.ts | 40 ++++++++++++++++++++++++++++++++--------
 tests/screening.test.ts          | 35 +++++++++++++++++++++++++++++++++--
 2 files changed, 65 insertions(+), 10 deletions(-)
$ npm run scope
✓ every changed file is in scope
✓ production files changed: 1 (max 3)
✓ lines changed: 75 (max 300)
✓ no file under data/ changed
IN SCOPE

$ git show --stat --format='%h %s' T-303
400671c T-303: the orchestrator pauses on a possible match (PENDING_COMPLIANCE), never tips off, and decide resumes the same screening task
 src/orchestrator/decide.ts       |  4 +++-
 src/orchestrator/orchestrator.ts | 37 +++++++++++++++++++++++----------
 tests/orchestrator.test.ts       | 45 ++++++++++++++++++++++++++++++++++++++--
 3 files changed, 72 insertions(+), 14 deletions(-)
$ npm run scope
✓ every changed file is in scope
✓ production files changed: 2 (max 3)
✓ lines changed: 86 (max 300)
✓ no file under data/ changed
IN SCOPE

$ git show --stat --format='%h %s' T-304
243a151 T-304: KYC and screening run in parallel, then funding
 src/orchestrator/orchestrator.ts |  8 +++++---
 tests/orchestrator.test.ts       | 16 ++++++++++++----
 2 files changed, 17 insertions(+), 7 deletions(-)
$ npm run scope
✓ every changed file is in scope
✓ production files changed: 1 (max 3)
✓ lines changed: 24 (max 300)
✓ no file under data/ changed
IN SCOPE

$ git show --stat --format='%h %s' T-305
56a0b2f T-305: activate --stream prints each status update as it arrives
 src/orchestrator/activate.ts | 14 +++++++++-----
 tests/funding.test.ts        | 21 +++++++++++++++++++--
 2 files changed, 28 insertions(+), 7 deletions(-)
$ npm run scope
✓ every changed file is in scope
✓ production files changed: 1 (max 3)
✓ lines changed: 35 (max 300)
✓ no file under data/ changed
IN SCOPE
```

| Card | Scope (from the card) | Files changed | Prod files | Lines (scope) | Within? |
|---|---|---|---|---|---|
| T-301 | screening/card.ts, tests/cards.test.ts | the same 2 | 1 / 3 | 21 / 300 | ✓ |
| T-302 | screening/executor.ts, tests/screening.test.ts | the same 2 | 1 / 3 | 75 / 300 | ✓ |
| T-303 | orchestrator.ts, decide.ts, tests/orchestrator.test.ts | the same 3 | 2 / 3 | 86 / 300 | ✓ |
| T-304 | orchestrator.ts, tests/orchestrator.test.ts | the same 2 | 1 / 3 | 24 / 300 | ✓ |
| T-305 | activate.ts, tests/funding.test.ts | the same 2 | 1 / 3 | 35 / 300 | ✓ |

## 5. The single journey (LAB.md), with the fallbacks instead of Claude

Run on a scratch branch `journey/scratch-check` from `main`, deleted afterwards. There's no remote in this check, so
the fallbacks used the local `solution` instead of `origin/solution` and each push was skipped.

```text
$ git switch -c journey/scratch-check
Switched to a new branch 'journey/scratch-check'

### T-301
$ npm run -s task -- T-301 | head -1
Current task: T-301 · Contract first: the Screening Agent's card
$ git restore --source='solution^{/^T-301:}' -- src/agents/screening/card.ts tests/cards.test.ts
$ git status --short
 M src/agents/screening/card.ts
 M tests/cards.test.ts
$ git diff --stat | tail -1
 2 files changed, 17 insertions(+), 4 deletions(-)
$ npm test 2>&1 | grep -E 'Tests '
      Tests  19 passed (19)
$ npm run -s scope | tail -1
IN SCOPE
$ git commit -qam "T-301: screening card says a compliance officer decides"
$ git push -u origin journey/scratch-check   (skipped: no remote in this check)

### T-302
$ npm run -s task -- T-302 | head -1
Current task: T-302 · Screening: a possible match is a human decision
$ git restore --source='solution^{/^T-302:}' -- src/agents/screening/executor.ts tests/screening.test.ts
$ git status --short
 M src/agents/screening/executor.ts
 M tests/screening.test.ts
$ git diff --stat | tail -1
 2 files changed, 65 insertions(+), 10 deletions(-)
$ npm test 2>&1 | grep -E 'Tests '
      Tests  23 passed (23)
$ npm run -s scope | tail -1
IN SCOPE
$ git commit -qam "T-302: a possible match pauses for a compliance officer"
$ git push -u origin journey/scratch-check   (skipped: no remote in this check)

### T-303
$ npm run -s task -- T-303 | head -1
Current task: T-303 · Orchestrator: pause, don't tip off, resume
$ git restore --source='solution^{/^T-303:}' -- src/orchestrator/orchestrator.ts src/orchestrator/decide.ts tests/orchestrator.test.ts
$ git status --short
 M src/orchestrator/decide.ts
 M src/orchestrator/orchestrator.ts
 M tests/orchestrator.test.ts
$ git diff --stat | tail -1
 3 files changed, 72 insertions(+), 14 deletions(-)
$ npm test 2>&1 | grep -E 'Tests '
      Tests  28 passed (28)
$ npm run -s scope | tail -1
IN SCOPE
$ git commit -qam "T-303: pause, don't tip off, resume"
$ git push -u origin journey/scratch-check   (skipped: no remote in this check)

### Gate
$ npm run -s evidence | tail -1
READY TO SHIP

### T-304
$ npm run -s task -- T-304 | head -1
Current task: T-304 · Stretch: KYC and screening in parallel
$ git restore --source='solution^{/^T-304:}' -- src/orchestrator/orchestrator.ts tests/orchestrator.test.ts
$ git status --short
 M src/orchestrator/orchestrator.ts
 M tests/orchestrator.test.ts
$ git diff --stat | tail -1
 2 files changed, 17 insertions(+), 7 deletions(-)
$ npm test 2>&1 | grep -E 'Tests '
      Tests  29 passed (29)
$ npm run -s scope | tail -1
IN SCOPE
$ git commit -qam "T-304: KYC and screening in parallel"
$ git push -u origin journey/scratch-check   (skipped: no remote in this check)

### T-305
$ npm run -s task -- T-305 | head -1
Current task: T-305 · Stretch: watch it live
$ git restore --source='solution^{/^T-305:}' -- src/orchestrator/activate.ts tests/funding.test.ts
$ git status --short
 M src/orchestrator/activate.ts
 M tests/funding.test.ts
$ git diff --stat | tail -1
 2 files changed, 28 insertions(+), 7 deletions(-)
$ npm test 2>&1 | grep -E 'Tests '
      Tests  30 passed (30)
$ npm run -s scope | tail -1
IN SCOPE
$ git commit -qam "T-305: activate --stream"
$ git push -u origin journey/scratch-check   (skipped: no remote in this check)

### End
$ npm run -s evidence | tail -1
READY TO SHIP
$ git log --oneline main..
2c1e319 T-305: activate --stream
3063ede T-304: KYC and screening in parallel
6356acc T-303: pause, don't tip off, resume
a92d309 T-302: a possible match pauses for a compliance officer
f110c2e T-301: screening card says a compliance officer decides
$ git log --oneline main.. | wc -l
       5
```

## 6. `extra/python-kyc`

The Python KYC Agent (`a2a-sdk==1.3.0`, run on Python 3.12 via `uv`; this Mac's default Python is 3.15) on port 4111,
the TypeScript screening and funding agents, and the unchanged TypeScript orchestrator:

```text
$ .venv/bin/python agents-py/kyc_agent.py        (terminal 1, Python 3.12, a2a-sdk 1.3.0)
[kyc-py] KYC Agent (Python) on http://localhost:4111
$ npm run agents -- --only screening,funding    (terminal 2)
$ npm run activate -- APP-1001 --kyc http://localhost:4111
Activating APP-1001 (Asha Rao)

  1. kyc        GetAgentCard ←           FOUND                          KYC Agent 1.0.0
  2. screening  GetAgentCard ←           FOUND                          Screening Agent 1.0.0
  3. funding    GetAgentCard ←           FOUND                          Funding Agent 1.0.0
  4. kyc        SendMessage →                                           new task
  5. kyc        SendMessage ←            COMPLETED       task 691a8121  kyc-result {"outcome":"MATCH"}
  6. screening  SendMessage →                                           new task
  7. screening  SendMessage ←            COMPLETED       task 4185f3c8  screening-result {"outcome":"CLEAR"}
  8. funding    SendMessage →                                           new task
  9. funding    SendMessage ←            COMPLETED       task e9bfeba9  account {"accountNumber":"501000001001","status":"ACTIVE"}

Application APP-1001: ACTIVE
Account number: 501000001001
Customer sees: "Your account is open and active. Welcome to Demo Bank!"

$ npm run activate -- APP-1004 --kyc http://localhost:4111
Application APP-1004: NEEDS_KYC_RETRY
Operator note: The name on your ID doesn't match the one you entered. Please try the identity check again.
Customer sees: "The name on your ID doesn't match the one you entered. Please try the identity check again."
```

The Python agent's card also passes all eight card rules (`checkCard` against port 4111).

## 7. No cloud provider names

```text
$ grep -ri "bedrock\|aws" . --exclude-dir=node_modules
exit=1 (1 = nothing found)
$ git grep -i -e bedrock -e aws main
exit=1
$ git grep -i -e bedrock -e aws lab/after-T-301
exit=1
$ git grep -i -e bedrock -e aws lab/after-T-302
exit=1
$ git grep -i -e bedrock -e aws solution
exit=1
$ git grep -i -e bedrock -e aws extra/python-kyc
exit=1
```
