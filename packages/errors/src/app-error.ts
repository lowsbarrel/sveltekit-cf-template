export type AppErrorCode =
	| 'unauthorized'
	| 'forbidden'
	| 'not_found'
	| 'conflict'
	| 'invalid'
	| 'rate_limited'
	| 'limit_reached'
	| 'unavailable'
	| 'internal';

const STATUS: Record<AppErrorCode, number> = {
	unauthorized: 401,
	forbidden: 403,
	not_found: 404,
	conflict: 409,
	invalid: 400,
	rate_limited: 429,
	limit_reached: 402,
	unavailable: 503,
	internal: 500
};

export class AppError extends Error {
	readonly code: AppErrorCode;
	readonly status: number;

	constructor(code: AppErrorCode, message: string) {
		super(message);
		this.code = code;
		this.status = STATUS[code];
	}
}

export class FieldError extends AppError {
	readonly fields: Record<string, string>;

	constructor(fields: Record<string, string>) {
		super(
			'invalid',
			Object.entries(fields)
				.map(([name, message]) => `${name}: ${message}`)
				.join('; ')
		);
		this.fields = fields;
	}
}
