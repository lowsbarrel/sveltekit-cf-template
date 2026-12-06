import { error, fail, type ActionFailure } from '@sveltejs/kit';
import type { HandleServerError } from '@sveltejs/kit/hooks';
import { AppError, FieldError, type AppErrorCode } from './app-error';
import { log, logContext } from './log';

declare global {
	namespace App {
		interface Error {
			code: AppErrorCode;
			id?: string;
		}
	}
}

const CODE_BY_FRAMEWORK_STATUS: Record<number, AppErrorCode> = {
	401: 'unauthorized',
	403: 'forbidden',
	404: 'not_found'
};

function logFailure(caught: unknown): string {
	const { trace } = logContext();
	const id = typeof trace === 'string' ? trace : crypto.randomUUID();
	log.error('unhandled_error', { id, error: caught });
	return id;
}

export const handleError: HandleServerError = (caught) => {
	switch (caught.kind) {
		case 'app':
			return { code: caught.error.code };
		case 'framework':
			return { code: CODE_BY_FRAMEWORK_STATUS[caught.error.status] ?? 'invalid' };
		case 'validation':
			return { code: 'invalid' };
		default: {
			const known = caught.error instanceof AppError ? caught.error : null;
			if (known && known.status < 500)
				return { status: known.status, message: known.message, code: known.code };
			return {
				status: known?.status ?? 500,
				message: 'Internal error',
				code: known?.code ?? 'internal',
				id: logFailure(caught.error)
			};
		}
	}
};

export function httpError(e: unknown): never {
	if (e instanceof AppError) error(e.status, e.message, { code: e.code });
	throw e;
}

export function failFrom(
	e: unknown
): ActionFailure<{ code: AppErrorCode; message: string; fields?: Record<string, string> }> {
	if (!(e instanceof AppError)) throw e;
	if (e.status >= 500) logFailure(e);
	const body = { code: e.code, message: e.message };
	return fail(e.status, e instanceof FieldError ? { ...body, fields: e.fields } : body);
}

export function apiError(e: unknown): Response {
	if (!(e instanceof AppError)) throw e;
	if (e.status >= 500)
		return Response.json({ code: e.code, id: logFailure(e) }, { status: e.status });
	return Response.json({ code: e.code, message: e.message }, { status: e.status });
}
