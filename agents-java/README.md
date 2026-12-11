# KYC Agent in Java (branch `extra/java-kyc`)

The same KYC Agent as `src/agents/kyc/`, written with the official A2A **Java** SDK
(`io.github.a2asdk:a2a-java-sdk-reference-jsonrpc:1.0.0.Alpha3`, protocol v1.0) on Quarkus. It serves the same
Agent Card shape on port **4112**. The TypeScript orchestrator talks to it without a single change, because both
sides speak A2A.

Needs Java 17 or later. You don't need Maven: `./mvnw` downloads it the first time (Windows: `mvnw.cmd`).

```bash
cd agents-java
./mvnw package -DskipTests
java -jar target/quarkus-app/quarkus-run.jar
```

The first build downloads Quarkus and the SDK (a few minutes on a slow connection). Later builds take seconds.
To change the port: `KYC_JAVA_PORT=4122 java -jar target/quarkus-app/quarkus-run.jar`.

Then, in other terminals from the repo root:

```bash
npm run agents -- --only screening,funding
npm run activate -- APP-1001 --kyc http://localhost:4112
npm run activate -- APP-1004 --stream --kyc http://localhost:4112
```

APP-1001 ends `ACTIVE` and APP-1004 ends `NEEDS_KYC_RETRY`, exactly as with the TypeScript KYC Agent. With
`--stream` you see the same events too: task `SUBMITTED`, `WORKING ("Checking eKYC")`, the `kyc-result` artifact,
then `COMPLETED` or `REJECTED`.

## The files

| File | What it is |
|---|---|
| `KycAgentCard.java` | The Agent Card, produced as a CDI bean (`@PublicAgentCard`) |
| `KycAgentExecutor.java` | The rules: read the data part, then complete with a `kyc-result` artifact or reject with the reason |
| `WaitForResult.java` | An interop fix between SDK versions (below) |
| `pom.xml` | The SDK, Quarkus 3.30.6 (the version the SDK is built with) and a protobuf pin (below) |

## What to compare with `src/agents/kyc/executor.ts`

| TypeScript (`@a2a-js/sdk`) | Java (`a2a-java`) |
|---|---|
| `bus.publish(AgentEvent.task(…))` | `emitter.addTask(emitter.taskBuilder()….build())` |
| `statusUpdate(ids, TASK_STATE_WORKING, …)` | `emitter.startWork(message)` |
| `statusUpdate(ids, TASK_STATE_REJECTED, …)` | `emitter.reject(message)` |
| `artifactUpdate(ids, 'kyc-result', …)` + COMPLETED | `emitter.addArtifact(parts, null, "kyc-result", null)` + `emitter.complete()` |
| `dataPart({...})` / `textPart('…')` | `new DataPart(Map.of(…))` / `new TextPart("…")` |
| express + `jsonRpcHandler` | Quarkus; the SDK registers the routes itself |
| card URL `…/a2a/jsonrpc` | card URL is the server root: the Java SDK serves JSON-RPC at `/` |

## Two things that are worth teaching

Both came up while building this agent. They show what interop between SDKs looks like in real life.

**1. The SDKs disagree on one field name.** In A2A v1.0, `SendMessage` waits for the task to finish unless the
client sets `returnImmediately`. The Java SDK's `1.0.0.Alpha3` build still reads the draft name, `blocking`, which
defaults to *false*. The JS client sends no `blocking`, so without a fix the Java agent answers as soon as the task
is `SUBMITTED`, and the orchestrator puts the application `ON_HOLD` ("kyc ended in SUBMITTED"). `WaitForResult`
is a CDI decorator that makes every `SendMessage` wait, as v1.0 says. Streaming isn't affected. Delete the class
once the Java SDK reads `returnImmediately`.

To show it in class: delete `WaitForResult.java`, rebuild, and run APP-1001 without `--stream` (`ON_HOLD`), then
with `--stream` (`ACTIVE`). Then put the file back.

**2. The task must come first.** `emitter.submit()` sends only a status update. A2A clients expect a stream to start
with the Task itself (the orchestrator says "kyc answered without a task"), so the executor sends a real Task with
`emitter.addTask(…)`, as the TypeScript and Python agents do.

There's also a build detail you don't need to teach: Quarkus's own BOM would pick protobuf 4.32.1, but the SDK's
generated classes need 4.33.x, so every call fails with "Could not initialize class io.a2a.grpc.SendMessageRequest".
The pom pins protobuf to 4.33.1.
