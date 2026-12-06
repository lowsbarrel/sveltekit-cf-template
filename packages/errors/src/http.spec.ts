import { isHttpError } from '@sveltejs/kit';
import { afterEach, expect, it, vi } from 'vitest';
import { AppError, FieldError } from './app-error';
import { apiError, failFrom, handleError, httpError } from './http';
import { configureLog, type LogRecord } from './log';

type Caught = Parameters<typeof handleError>[0];
const unexpected = (error: unknown) =>
	handleError({ kind: 'unknown', error, event: {} } as unknown as Caught);

it('turns an AppError into a kit error with its status and code', () => {
	try {
		httpError(new AppError('forbidden', 'nope'));
	} catch (error) {
		expect(isHttpError(error, 403)).toBe(true);
		expect((error as { body: App.Error }).body).toMatchObject({
			message: 'nope',
			code: 'forbidden'
		});
	}
});

it('rethrows anything that is not an AppError', () => {
	const boom = new Error('boom');
	expect(() => httpError(boom)).toThrow(boom);
	expect(() => failFrom(boom)).toThrow(boom);
});

it('fails an action with the code, message and fields', () => {
	const failure = failFrom(new FieldError({ title: 'Required' }));
	expect(failure.status).toBe(400);
	expect(failure.data).toEqual({
		code: 'invalid',
		message: 'title: Required',
		fields: { title: 'Required' }
	});
});

it('answers an API client with JSON', async () => {
	const response = apiError(new AppError('limit_reached', 'Upgrade'));
	expect(response.status).toBe(402);
	expect(await response.json()).toEqual({ code: 'limit_reached', message: 'Upgrade' });
});

it('keeps a known client error visible and masks and logs a crash', () => {
	const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
	expect(unexpected(new AppError('conflict', 'taken'))).toEqual({
		status: 409,
		message: 'taken',
		code: 'conflict'
	});
	expect(unexpected(new Error('secret detail'))).toMatchObject({
		status: 500,
		message: 'Internal error',
		code: 'internal'
	});
	expect(spy).toHaveBeenCalledWith(expect.objectContaining({ event: 'unhandled_error' }));
	spy.mockRestore();
});

afterEach(() => {
	configureLog({});
});

it('returns the request trace as the crash id, so the error page finds the log line', () => {
	const records: LogRecord[] = [];
	configureLog({
		sink: (_level, record) => void records.push(record),
		context: () => ({ trace: 'ray-42' })
	});
	expect(unexpected(new Error('boom'))).toMatchObject({ code: 'internal', id: 'ray-42' });
	expect(records[0]).toMatchObject({ event: 'unhandled_error', id: 'ray-42', trace: 'ray-42' });
});
