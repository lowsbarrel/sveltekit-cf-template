import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres, { type Sql } from 'postgres';
import * as schema from './schema';

export type Db = PostgresJsDatabase<typeof schema> & { $client: Sql };

function createDb(connectionString: string): Db {
	// Per-request clients are never end()ed under vite dev; idle sockets must close themselves.
	return drizzle(postgres(connectionString, { max: 5, fetch_types: false, idle_timeout: 1 }), {
		schema
	});
}

export interface Databases {
	db: Db;
	dbCached: Db;
	close(): Promise<void>;
}

export function connect(bindings: Pick<Env, 'HYPERDRIVE' | 'HYPERDRIVE_CACHED'>): Databases {
	const db = createDb(bindings.HYPERDRIVE.connectionString);
	const dbCached = bindings.HYPERDRIVE_CACHED
		? createDb(bindings.HYPERDRIVE_CACHED.connectionString)
		: db;
	const open = dbCached === db ? [db] : [db, dbCached];
	return {
		db,
		dbCached,
		close: async () => {
			await Promise.allSettled(open.map((each) => each.$client.end()));
		}
	};
}
