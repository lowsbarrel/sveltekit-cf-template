import { AsyncLocalStorage } from 'node:async_hooks';
import { configureLog, type LogFields } from '@template/errors/log';

const store = new AsyncLocalStorage<LogFields>();

export function installTrace(): void {
	configureLog({ context: () => store.getStore() ?? {} });
}

// A request's trace is its cf-ray, the id Cloudflare shows on error pages and indexes in Workers Logs.
export function withTrace<T>(trace: string | null, fields: LogFields, run: () => T): T {
	return store.run({ trace: trace ?? crypto.randomUUID(), ...fields }, run);
}
