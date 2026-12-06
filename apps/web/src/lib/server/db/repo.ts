import type { Db } from './client';
import { accountRepository } from './repositories/accounts';
import { billingRepository } from './repositories/billing';
import { maintenanceRepository } from './repositories/maintenance';
import { noteRepository } from './repositories/notes';
import { notificationRepository } from './repositories/notifications';
import { newsletterRepository } from './repositories/newsletter';
import { organizationRepository } from './repositories/organizations';
import { todoRepository } from './repositories/todos';

export function repositories(db: Db) {
	return {
		organizations: organizationRepository(db),
		notes: noteRepository(db),
		notifications: notificationRepository(db),
		maintenance: maintenanceRepository(db),
		accounts: accountRepository(db),
		newsletter: newsletterRepository(db),
		billing: billingRepository(db),
		todos: todoRepository(db)
	};
}
