type LogLevel = 'info' | 'warn' | 'error';
export type LogFields = Record<string, unknown>;
export type LogRecord = { time: string; level: LogLevel; event: string } & LogFields;

type Sink = (level: LogLevel, record: LogRecord) => void;

const consoleSink: Sink = (level, record) => {
	console[level](record);
};

let sink: Sink = consoleSink;
let context: () => LogFields = () => ({});

export function configureLog(options: { sink?: Sink; context?: () => LogFields }): void {
	sink = options.sink ?? consoleSink;
	context = options.context ?? (() => ({}));
}

export function logContext(): LogFields {
	return context();
}

function serialize(value: unknown): unknown {
	if (!(value instanceof Error)) return value;
	return {
		name: value.name,
		message: value.message,
		...('code' in value ? { code: value.code } : {}),
		stack: value.stack,
		...(value.cause === undefined ? {} : { cause: serialize(value.cause) })
	};
}

// A client's IP address or user agent never reaches a log line.
const CLIENT_FIELDS = new Set(['ip', 'ipAddress', 'userAgent', 'user_agent']);

function write(level: LogLevel, event: string, fields: LogFields = {}): void {
	const record: LogRecord = { time: new Date().toISOString(), level, event, ...context() };
	for (const [key, value] of Object.entries(fields)) {
		if (!CLIENT_FIELDS.has(key)) record[key] = serialize(value);
	}
	sink(level, record);
}

export const log = {
	info: (event: string, fields?: LogFields) => {
		write('info', event, fields);
	},
	warn: (event: string, fields?: LogFields) => {
		write('warn', event, fields);
	},
	error: (event: string, fields?: LogFields) => {
		write('error', event, fields);
	}
};
