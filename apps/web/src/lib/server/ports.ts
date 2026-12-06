import type { AccountPorts } from '@template/core/accounts/ports';
import type { Analytics } from '@template/core/analytics/ports';
import type { BillingPorts } from '@template/core/billing/ports';
import { rolloutFlags } from '@template/core/flags/domain';
import type { FlagPorts } from '@template/core/flags/ports';
import type { Mailer } from '@template/core/mailers/ports';
import type { MaintenancePorts } from '@template/core/maintenance/ports';
import type { NewsletterPorts } from '@template/core/newsletter/ports';
import type { NotePorts } from '@template/core/notes/ports';
import type { NotificationPorts } from '@template/core/notifications/ports';
import type { OrganizationPorts } from '@template/core/organizations/ports';
import type { RealtimePorts } from '@template/core/realtime/ports';
import type { TodoPorts } from '@template/core/todos/ports';
import { log } from '@template/errors/log';
import { posthogAnalytics } from './adapters/analytics';
import { creemProducts, creemProvider } from './adapters/creem';
import { workerMailer } from './adapters/mailer';
import { r2Storage } from './adapters/r2-storage';
import { rateLimiter } from './adapters/rate-limit';
import { realtimeTokens } from './adapters/realtime-token';
import { turnstile } from './adapters/turnstile';
import { connect, type Databases } from './db/client';
import { repositories } from './db/repo';

export interface Ports {
	mailer: Mailer;
	organizations: OrganizationPorts;
	notes: NotePorts;
	notifications: NotificationPorts;
	realtime: RealtimePorts;
	flags: FlagPorts;
	maintenance: MaintenancePorts;
	accounts: AccountPorts;
	newsletter: NewsletterPorts;
	analytics: Analytics;
	billing: BillingPorts;
	todos: TodoPorts;
}

export interface Composition extends Databases {
	ports: Ports;
}

function logFailure(task: Promise<unknown>): void {
	task.catch((error: unknown) => {
		log.error('waituntil_failed', { error });
	});
}

export function buildPorts(bindings: Env, defer = logFailure): Composition {
	const databases = connect(bindings);
	const repos = repositories(databases.db);
	const organizations = { organizations: repos.organizations };
	const notifications = { notifications: repos.notifications, organizations };
	const mailer = workerMailer(bindings);
	const analytics = posthogAnalytics(bindings, defer);
	const billing: BillingPorts = {
		billing: repos.billing,
		products: creemProducts(bindings),
		provider: creemProvider(bindings),
		organizations,
		mailer,
		analytics,
		defer
	};
	return {
		...databases,
		ports: {
			mailer,
			organizations,
			notes: { notes: repos.notes, organizations, notifications, defer },
			notifications,
			realtime: {
				tokens: bindings.REALTIME_SECRET ? realtimeTokens(bindings.REALTIME_SECRET) : null,
				url: bindings.PUBLIC_REALTIME_URL ?? null,
				organizations
			},
			flags: { flags: { resolve: rolloutFlags } },
			maintenance: { maintenance: repos.maintenance },
			accounts: { accounts: repos.accounts, files: r2Storage(bindings), billing },
			newsletter: {
				newsletter: repos.newsletter,
				mailer,
				captcha: turnstile(bindings),
				rateLimit: rateLimiter(bindings.RATE_LIMITER),
				defer
			},
			analytics,
			billing,
			todos: { todos: repos.todos, billing, organizations }
		}
	};
}
