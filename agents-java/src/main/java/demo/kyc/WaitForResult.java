package demo.kyc;

import jakarta.annotation.Priority;
import jakarta.decorator.Decorator;
import jakarta.decorator.Delegate;
import jakarta.inject.Inject;

import io.a2a.server.ServerCallContext;
import io.a2a.server.requesthandlers.RequestHandler;
import io.a2a.spec.A2AError;
import io.a2a.spec.EventKind;
import io.a2a.spec.MessageSendConfiguration;
import io.a2a.spec.MessageSendParams;

/**
 * Interop fix between SDKs. In A2A v1.0 a SendMessage waits for the task to finish unless the client sets
 * {@code returnImmediately}. The Java SDK's 1.0.0.Alpha3 build still reads the draft field name {@code blocking},
 * which defaults to false, so a call from the JS or Python client (which send no {@code blocking}) would come back
 * as soon as the task is SUBMITTED. This decorator makes every SendMessage wait, as v1.0 specifies.
 * SendStreamingMessage is not affected. Remove this class once the Java SDK reads {@code returnImmediately}.
 */
@Decorator
@Priority(10)
public abstract class WaitForResult implements RequestHandler {

    @Inject
    @Delegate
    RequestHandler delegate;

    @Override
    public EventKind onMessageSend(MessageSendParams params, ServerCallContext context) throws A2AError {
        MessageSendConfiguration in = params.configuration();
        MessageSendConfiguration.Builder config = MessageSendConfiguration.builder().blocking(true);
        if (in != null) {
            if (in.acceptedOutputModes() != null) config.acceptedOutputModes(in.acceptedOutputModes());
            config.historyLength(in.historyLength());
            config.pushNotificationConfig(in.pushNotificationConfig());
        }
        MessageSendParams waiting = MessageSendParams.builder()
                .message(params.message())
                .configuration(config.build())
                .metadata(params.metadata())
                .tenant(params.tenant())
                .build();
        return delegate.onMessageSend(waiting, context);
    }
}
