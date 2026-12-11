package demo.kyc;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.inject.Produces;

import io.a2a.server.agentexecution.AgentExecutor;
import io.a2a.server.agentexecution.RequestContext;
import io.a2a.server.tasks.AgentEmitter;
import io.a2a.spec.A2AError;
import io.a2a.spec.DataPart;
import io.a2a.spec.Part;
import io.a2a.spec.TaskState;
import io.a2a.spec.TaskStatus;
import io.a2a.spec.TextPart;

/** The KYC Agent: rule-based, like src/agents/kyc/executor.ts. ekyc.nameMatches / ekyc.dobMatches decide. */
@ApplicationScoped
public class KycAgentExecutor {

    static final Map<String, String> REASONS = Map.of(
            "name", "The name on your ID doesn't match the one you entered. Please try the identity check again.",
            "dob", "The date of birth on your ID doesn't match the one you entered. Please try the identity check again.");

    @Produces
    public AgentExecutor agentExecutor() {
        return new AgentExecutor() {
            @Override
            public void execute(RequestContext context, AgentEmitter emitter) throws A2AError {
                // The first event is the Task itself (SUBMITTED), exactly as in the TypeScript agent. A2A clients
                // expect a stream to start with the Task; emitter.submit() would send only a status update.
                if (context.getTask() == null) {
                    emitter.addTask(emitter.taskBuilder()
                            .status(new TaskStatus(TaskState.TASK_STATE_SUBMITTED))
                            .history(List.of(context.getMessage()))
                            .build());
                }
                emitter.startWork(emitter.newAgentMessage(List.of(new TextPart("Checking eKYC")), null));

                Map<String, Object> input = readData(context);
                Map<?, ?> ekyc = input.get("ekyc") instanceof Map<?, ?> m ? m : Map.of();
                String field = !Boolean.TRUE.equals(ekyc.get("nameMatches")) ? "name"
                        : !Boolean.TRUE.equals(ekyc.get("dobMatches")) ? "dob"
                        : null;

                if (field != null) {
                    // Rejected: the reason goes in the status message (text for people, data for programs).
                    emitter.reject(emitter.newAgentMessage(List.of(
                            new TextPart(REASONS.get(field)),
                            new DataPart(Map.of("outcome", "MISMATCH", "field", field))), null));
                } else {
                    emitter.addArtifact(List.of(new DataPart(Map.of("outcome", "MATCH"))), null, "kyc-result", null);
                    emitter.complete();
                }
            }

            @Override
            public void cancel(RequestContext context, AgentEmitter emitter) throws A2AError {
                emitter.cancel();
            }
        };
    }

    /** Merges every data part of the incoming message into one map. */
    static Map<String, Object> readData(RequestContext context) {
        Map<String, Object> data = new HashMap<>();
        if (context.getMessage() == null) {
            return data;
        }
        for (Part<?> part : context.getMessage().parts()) {
            if (part instanceof DataPart dp && dp.data() instanceof Map<?, ?> m) {
                m.forEach((k, v) -> data.put(String.valueOf(k), v));
            }
        }
        return data;
    }
}
