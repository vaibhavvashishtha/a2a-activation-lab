# Lab: Intro to A2A

You'll explore three A2A agents, then fix the one that oversteps: the Screening Agent decides a possible sanctions
match on its own and tells the customer why. Three task cards (T-301 to T-303), one gate (`npm run evidence`), two
stretch cards.

Work in two terminals: **terminal 1** runs the agents, **terminal 2** is where you run commands and Claude Code.

## Setup

On your laptop ([docs/setup-laptop.md](docs/setup-laptop.md) has the details and fixes):

```bash
git clone https://github.com/vaibhavvashishtha/a2a-activation-lab.git
cd a2a-activation-lab
git config --global user.name "Your Name"
git config --global user.email "you@example.com"
npm install
npm run pin-sonnet
npm run doctor          # ends with ALL GOOD
claude                  # then /status, then /exit
```

## Part 1: explore (15 min)

Terminal 1:

```bash
npm run agents
```

Terminal 2:

```bash
npm run cards
npm run activate -- APP-1001
npm run activate -- APP-1002
npm run activate -- APP-1003
npm run activate -- APP-1004
npm run deposit -- APP-1003 12000
npm run trace -- APP-1001
```

Write down what each application ends as, and what the customer sees. Watch terminal 1 while you do: every request
and every result state is one line.

| Application | Ends as | Customer sees | Right? |
|---|---|---|---|
| APP-1001 | | | |
| APP-1002 | | | |
| APP-1003 | | | |
| APP-1004 | | | |

Then the gate:

```bash
npm run evidence
```

You should see five ✗: the Screening Agent's card, APP-1002's status, APP-1002's customer message, and both
`decide` paths. Those are Parts 2–4.

[docs/a2a-primer.md](docs/a2a-primer.md) maps every A2A concept to the line of code that shows it.

## How to work each card

1. `npm run task -- T-30x` sets the boundary (the hook blocks edits outside it).
2. Start `claude` and give it the prompt below.
3. Check: the card's "Checked by" tests, `npm test`, `npm run scope`.
4. Commit: `git add -A && git commit -m "T-30x: …"`.

Stuck? Every card has a fallback: the solution's version of the card's files.

## Part 2: T-301, the Screening Agent's card (contract first)

```bash
npm run task -- T-301
claude
```

Prompt:

```
Do task card T-301 (tasks/T-301.md). Read the card and the files in its reads: list first.
Write the test first, then change the Screening Agent's card. Stay inside the card's scope.
Run npm test and npm run scope when you're done.
```

What you should see: `npm run cards -- --check` (agents running) ends with `ALL CARDS OK`. `npm run evidence` has
one ✗ fewer.

Fallback:

```bash
git restore --source='origin/solution^{/^T-301:}' -- src/agents/screening/card.ts tests/cards.test.ts
```

## Part 3: T-302, a possible match is a human decision

```bash
npm run task -- T-302
claude
```

Prompt:

```
Do task card T-302 (tasks/T-302.md). Use the Funding Agent as the worked example of INPUT_REQUIRED
and of a follow-up message on the same task. Tests first, stay in scope, then npm test and npm run scope.
```

What you should see: restart terminal 1 (Ctrl+C, `npm run agents`), then `npm run activate -- APP-1002`: the screening
task ends `INPUT_REQUIRED`, and the application is `ON_HOLD` because the orchestrator doesn't handle that pause yet.

Fallback:

```bash
git restore --source='origin/solution^{/^T-302:}' -- src/agents/screening/executor.ts tests/screening.test.ts
```

## Part 4: T-303, the orchestrator pauses, doesn't tip off, resumes

```bash
npm run task -- T-303
claude
```

Prompt:

```
Do task card T-303 (tasks/T-303.md). Follow how the orchestrator already handles a paused funding task
(stopped() and deposit()). Tests first, stay in scope, then npm test and npm run scope.
```

What you should see (agents running):

```bash
npm run activate -- APP-1002              # PENDING_COMPLIANCE, neutral customer message
npm run decide -- APP-1002 cleared        # the same screening task id, then funding → ACTIVE
npm run activate -- APP-1002
npm run decide -- APP-1002 confirmed      # DECLINED, neutral message
```

Fallback:

```bash
git restore --source='origin/solution^{/^T-303:}' -- src/orchestrator/orchestrator.ts src/orchestrator/decide.ts tests/orchestrator.test.ts
```

## The gate

```bash
npm run evidence
```

`READY TO SHIP`. You're done with the core lab.

## Stretch: T-304 and T-305 in parallel

They touch different files, so two Claude Code sessions can do them at once, each in its own worktree:

```bash
git worktree add ../a2a-t304 -b t304
git worktree add ../a2a-t305 -b t305
cd ../a2a-t304 && npm install && npm run task -- T-304 && claude      # terminal 2
cd ../a2a-t305 && npm install && npm run task -- T-305 && claude      # terminal 3
```

Prompt, in each: `Do task card T-30x (tasks/T-30x.md). Tests first, stay in scope, then npm test and npm run scope.`

Then merge both into your branch (`git merge t304 t305`) and run `npm run evidence` again. (T-303 and T-304 can't run in
parallel: both change `orchestrator.ts`.)

Fallbacks:

```bash
git restore --source='origin/solution^{/^T-304:}' -- src/orchestrator/orchestrator.ts tests/orchestrator.test.ts
git restore --source='origin/solution^{/^T-305:}' -- src/orchestrator/activate.ts tests/funding.test.ts
```

What you should see: T-304, the timeline shows `kyc SendMessage →` and `screening SendMessage →` before either `←`.
T-305, `npm run activate -- APP-1003 --stream` prints `~ funding: task SUBMITTED`, `~ funding: statusUpdate WORKING
("Deposit received")`, `~ funding: statusUpdate INPUT_REQUIRED (…)` as they arrive.

## Single journey

The same lab on one branch, one commit per step, so your history tells the story. Fork the repo first if you want to
push (you can't push to the course repo); otherwise skip the push lines.

```bash
git switch -c journey/<your-name>
```

Each step: explain what you're about to change, run it, see what changed, commit, push.

| Step | Run | See what changed | Commit |
|---|---|---|---|
| 1. T-301 | `npm run task -- T-301`, then the Part 2 prompt in `claude` | `git status`, `git diff --stat` (2 files) | `git add -A && git commit -m "T-301: screening card says a compliance officer decides"` |
| 2. T-302 | `npm run task -- T-302`, then the Part 3 prompt | `git diff --stat` (2 files) | `git commit -am "T-302: a possible match pauses for a compliance officer"` |
| 3. T-303 | `npm run task -- T-303`, then the Part 4 prompt | `git diff --stat` (2–3 files) | `git commit -am "T-303: pause, don't tip off, resume"` |
| 4. Gate | `npm run evidence` → READY TO SHIP | nothing to commit | |
| 5. T-304 | `npm run task -- T-304`, then its prompt | `git diff --stat` (2 files) | `git commit -am "T-304: KYC and screening in parallel"` |
| 6. T-305 | `npm run task -- T-305`, then its prompt | `git diff --stat` (2 files) | `git commit -am "T-305: activate --stream"` |

After each commit:

```bash
npm test
git push -u origin journey/<your-name>
```

If a step goes wrong, use that card's fallback from above instead of Claude, then commit the same way. At the end:

```bash
npm run evidence              # READY TO SHIP
git log --oneline main..      # 5 commits, one per card
```
