"""The KYC Agent, written with the A2A *Python* SDK (a2a-sdk 1.3.0, protocol v1.0).

Same card shape, same skill, same task states and artifact as src/agents/kyc/ (TypeScript), on port 4111.
The TypeScript orchestrator talks to it unchanged:

    npm run activate -- APP-1001 --kyc http://localhost:4111
"""

import os

import uvicorn
from starlette.applications import Starlette

from a2a.helpers import get_data_parts, new_data_part, new_text_part
from a2a.server.agent_execution import AgentExecutor, RequestContext
from a2a.server.events import EventQueue
from a2a.server.request_handlers import DefaultRequestHandler
from a2a.server.routes import create_agent_card_routes, create_jsonrpc_routes
from a2a.server.tasks import InMemoryTaskStore, TaskUpdater
from a2a.types import AgentCapabilities, AgentCard, AgentInterface, AgentProvider, AgentSkill
from a2a.helpers import new_task_from_user_message

PORT = int(os.environ.get('KYC_PY_PORT', '4111'))

REASONS = {
    'name': "The name on your ID doesn't match the one you entered. Please try the identity check again.",
    'dob': "The date of birth on your ID doesn't match the one you entered. Please try the identity check again.",
}

card = AgentCard(
    name='KYC Agent',
    description=(
        'Demo Bank identity team (Python edition). Checks the eKYC result for a new applicant: do the name and date '
        'of birth on the ID match what the applicant entered? A match completes the task with a kyc-result artifact; '
        'a mismatch rejects it with the reason.'
    ),
    version='1.0.0',
    supported_interfaces=[
        AgentInterface(url=f'http://localhost:{PORT}/a2a/jsonrpc', protocol_binding='JSONRPC', protocol_version='1.0'),
    ],
    provider=AgentProvider(organization='Demo Bank · Identity', url='https://example.com'),
    capabilities=AgentCapabilities(streaming=True, push_notifications=False),
    default_input_modes=['application/json'],
    default_output_modes=['application/json', 'text/plain'],
    skills=[
        AgentSkill(
            id='check-ekyc',
            name='Check eKYC',
            description='Compares the eKYC result with the name and date of birth the applicant entered.',
            tags=['kyc', 'identity', 'onboarding'],
            examples=[
                '{"applicationId":"APP-1001","name":"Asha Rao","dob":"1994-03-12","ekyc":{"nameMatches":true,"dobMatches":true}}'
            ],
            input_modes=['application/json'],
            output_modes=['application/json', 'text/plain'],
        )
    ],
)


class KycExecutor(AgentExecutor):
    async def execute(self, context: RequestContext, event_queue: EventQueue) -> None:
        # The first event is the task (SUBMITTED), exactly as in the TypeScript agent.
        task = context.current_task or new_task_from_user_message(context.message)
        if not context.current_task:
            await event_queue.enqueue_event(task)
        updater = TaskUpdater(event_queue, task.id, task.context_id)
        await updater.start_work(updater.new_agent_message([new_text_part('Checking eKYC', 'text/plain')]))

        data: dict = {}
        for part in get_data_parts(context.message.parts):
            if isinstance(part, dict):
                data.update(part)
        ekyc = data.get('ekyc') or {}
        field = 'name' if ekyc.get('nameMatches') is not True else 'dob' if ekyc.get('dobMatches') is not True else None

        if field:
            await updater.reject(updater.new_agent_message([
                new_text_part(REASONS[field], 'text/plain'),
                new_data_part({'outcome': 'MISMATCH', 'field': field}, 'application/json'),
            ]))
        else:
            await updater.add_artifact(
                [new_data_part({'outcome': 'MATCH'}, 'application/json')],
                name='kyc-result',
            )
            await updater.complete()

    async def cancel(self, context: RequestContext, event_queue: EventQueue) -> None:
        task = context.current_task
        if task:
            await TaskUpdater(event_queue, task.id, task.context_id).cancel()


handler = DefaultRequestHandler(agent_executor=KycExecutor(), task_store=InMemoryTaskStore(), agent_card=card)
app = Starlette(routes=[*create_agent_card_routes(card), *create_jsonrpc_routes(handler, '/a2a/jsonrpc')])

if __name__ == '__main__':
    print(f'[kyc-py] KYC Agent (Python) on http://localhost:{PORT}', flush=True)
    uvicorn.run(app, host='127.0.0.1', port=PORT, log_level='warning')
