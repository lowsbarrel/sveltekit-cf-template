import { emailForUser } from '@template/core/accounts/service';
import { purgeExpired } from '@template/core/maintenance/service';
import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from 'cloudflare:workers';
import { withTrace } from '../adapters/trace';
import { buildPorts, type Ports } from '../ports';

export interface ExamplePayload {
	userId: string;
}

function withPorts<T>(env: Env, trace: string, run: (ports: Ports) => Promise<T>): Promise<T> {
	return withTrace(trace, { workflow: 'example' }, async () => {
		const composition = buildPorts(env);
		try {
			return await run(composition.ports);
		} finally {
			await composition.close();
		}
	});
}

export class ExampleWorkflow extends WorkflowEntrypoint<Env, ExamplePayload> {
	override async run(event: Readonly<WorkflowEvent<ExamplePayload>>, step: WorkflowStep) {
		const email = await step.do('load user', () =>
			withPorts(this.env, event.instanceId, (ports) =>
				emailForUser(ports.accounts, event.payload.userId)
			)
		);
		if (!email) return { skipped: true };

		await step.sleep('let the account settle', '1 day');

		const purged = await step.do('auth-table maintenance', () =>
			withPorts(this.env, event.instanceId, (ports) => purgeExpired(ports.maintenance))
		);
		return { email, ...purged };
	}
}
