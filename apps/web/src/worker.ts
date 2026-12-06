import kit from '#kit-worker';
import { purgeExpired } from '@template/core/maintenance/service';
import { log } from '@template/errors/log';
import { installTrace, withTrace } from './lib/server/adapters/trace';
import { buildPorts } from './lib/server/ports';

export { ExampleWorkflow } from './lib/server/workflows/example';

installTrace();

async function runCron(cron: string, env: Env, executionCtx: ExecutionContext): Promise<void> {
	const composition = buildPorts(env, (promise) => {
		executionCtx.waitUntil(promise);
	});
	try {
		const purged = await purgeExpired(composition.ports.maintenance);
		log.info('cron_purge', { cron, ...purged });
	} finally {
		await composition.close();
	}
}

export default {
	fetch: kit.fetch,
	scheduled: (controller, env, ctx) =>
		withTrace(null, { cron: controller.cron }, () =>
			runCron(controller.cron, env, ctx).catch((error: unknown) => {
				log.error('cron_failed', { error });
				throw error;
			})
		)
} satisfies ExportedHandler<Env>;
