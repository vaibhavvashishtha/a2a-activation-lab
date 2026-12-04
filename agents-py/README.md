# KYC Agent in Python (branch `extra/python-kyc`)

The same KYC Agent as `src/agents/kyc/`, written with the official A2A **Python** SDK (`a2a-sdk==1.3.0`, protocol
v1.0). It serves the same Agent Card shape on port **4111**. The point: the TypeScript orchestrator talks to it
without a single change, because both sides speak A2A.

Needs Python 3.10 or later.

```bash
python3 -m venv .venv
.venv/bin/pip install -r agents-py/requirements.txt
.venv/bin/python agents-py/kyc_agent.py
```

(With `uv`: `uv venv --python 3.12 .venv && uv pip install --python .venv/bin/python -r agents-py/requirements.txt`.
Use 3.12 or 3.13 if your newest Python has no wheels for the SDK's dependencies yet.)

Then, in other terminals:

```bash
npm run agents -- --only screening,funding
npm run activate -- APP-1001 --kyc http://localhost:4111
```

What to compare with `src/agents/kyc/executor.ts`:

| TypeScript (`@a2a-js/sdk`) | Python (`a2a-sdk`) |
|---|---|
| `bus.publish(AgentEvent.task(…))` | `await event_queue.enqueue_event(task)` |
| `statusUpdate(ids, TASK_STATE_WORKING, …)` | `await updater.start_work(message)` |
| `statusUpdate(ids, TASK_STATE_REJECTED, …)` | `await updater.reject(message)` |
| `artifactUpdate(ids, 'kyc-result', …)` + COMPLETED | `await updater.add_artifact(parts, name='kyc-result')` + `await updater.complete()` |
| `dataPart({...})` / `textPart('…')` | `new_data_part({...})` / `new_text_part('…')` |
| express + `jsonRpcHandler` | Starlette + `create_jsonrpc_routes` |
