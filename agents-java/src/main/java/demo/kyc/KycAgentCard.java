package demo.kyc;

import java.util.List;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.inject.Produces;

import org.eclipse.microprofile.config.inject.ConfigProperty;

import io.a2a.server.PublicAgentCard;
import io.a2a.spec.AgentCapabilities;
import io.a2a.spec.AgentCard;
import io.a2a.spec.AgentInterface;
import io.a2a.spec.AgentProvider;
import io.a2a.spec.AgentSkill;

/** The KYC Agent's Agent Card: same name, skill and modes as src/agents/kyc/card.ts. */
@ApplicationScoped
public class KycAgentCard {

    @ConfigProperty(name = "quarkus.http.port")
    int port;

    @Produces
    @PublicAgentCard
    public AgentCard agentCard() {
        return AgentCard.builder()
                .name("KYC Agent")
                .description("Demo Bank identity team (Java edition). Checks the eKYC result for a new applicant: do the name "
                        + "and date of birth on the ID match what the applicant entered? A match completes the task with a "
                        + "kyc-result artifact; a mismatch rejects it with the reason.")
                .version("1.0.0")
                // The Java SDK serves JSON-RPC at the root path, so the interface URL has no /a2a/jsonrpc suffix.
                .supportedInterfaces(List.of(new AgentInterface("JSONRPC", "http://localhost:" + port)))
                .provider(new AgentProvider("Demo Bank · Identity", "https://example.com"))
                .capabilities(AgentCapabilities.builder().streaming(true).pushNotifications(false).build())
                .defaultInputModes(List.of("application/json"))
                .defaultOutputModes(List.of("application/json", "text/plain"))
                .skills(List.of(AgentSkill.builder()
                        .id("check-ekyc")
                        .name("Check eKYC")
                        .description("Compares the eKYC result with the name and date of birth the applicant entered.")
                        .tags(List.of("kyc", "identity", "onboarding"))
                        .examples(List.of("{\"applicationId\":\"APP-1001\",\"name\":\"Asha Rao\",\"dob\":\"1994-03-12\","
                                + "\"ekyc\":{\"nameMatches\":true,\"dobMatches\":true}}"))
                        .inputModes(List.of("application/json"))
                        .outputModes(List.of("application/json", "text/plain"))
                        .build()))
                .build();
    }
}
