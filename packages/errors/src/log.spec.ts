import { afterEach, expect, it } from 'vitest';
import { configureLog, log, type LogRecord } from './log';

afterEach(() => {
	configureLog({});
});

function capture(context: Record<string, unknown> = {}): LogRecord[] {
	const records: LogRecord[] = [];
	configureLog({ sink: (_level, record) => void records.push(record), context: () => context });
	return records;
}

it('stamps the trace context on every line, letting the call site win', () => {
	const records = capture({ trace: 'ray-1', cron: 'from-context' });
	log.info('cron_purge', { cron: '0 3 * * *', purged: 2 });
	log.warn('webhook_rejected');

	expect(records[0]).toMatchObject({
		level: 'info',
		event: 'cron_purge',
		trace: 'ray-1',
		cron: '0 3 * * *',
		purged: 2
	});
	expect(records[1]).toMatchObject({ level: 'warn', trace: 'ray-1', cron: 'from-context' });
});

it('drops client identifiers and serializes errors with their cause', () => {
	const records = capture();
	const cause = Object.assign(new Error('socket closed'), { code: 'ECONNRESET' });
	log.error('upload_failed', {
		ip: '203.0.113.7',
		userAgent: 'curl',
		error: new Error('upload failed', { cause })
	});

	expect(records[0]).not.toHaveProperty('ip');
	expect(records[0]).not.toHaveProperty('userAgent');
	expect(records[0]?.['error']).toMatchObject({
		message: 'upload failed',
		cause: { message: 'socket closed', code: 'ECONNRESET' }
	});
});
