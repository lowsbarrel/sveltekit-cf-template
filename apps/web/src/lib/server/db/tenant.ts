import { sql } from 'drizzle-orm';
import type { Db } from './client';

type TenantTx = Parameters<Parameters<Db['transaction']>[0]>[0];

export function withTenant<T>(db: Db, orgId: string, fn: (tx: TenantTx) => Promise<T>): Promise<T> {
	return db.transaction(async (tx) => {
		await tx.execute(sql`select set_config('app.current_org_id', ${orgId}, true)`);
		return fn(tx);
	});
}
