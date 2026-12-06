import { log } from '@template/errors/log';
interface SseFrame {
	id?: string | number;
	event?: string;
	data: unknown;
}

interface SseOptions {
	event: string;
	fields?: Record<string, unknown>;
	onDone?: () => unknown;
}

export function sseResponse(
	pump: (send: (frame: SseFrame) => void, open: () => boolean) => Promise<void> | void,
	{ event, fields, onDone }: SseOptions
): Response {
	const encoder = new TextEncoder();
	const started = Date.now();
	let cancelled = false;
	let frames = 0;

	const stream = new ReadableStream({
		async start(controller) {
			const send = (frame: SseFrame) => {
				let out = '';
				if (frame.id !== undefined) out += `id: ${frame.id}\n`;
				if (frame.event) out += `event: ${frame.event}\n`;
				controller.enqueue(encoder.encode(`${out}data: ${JSON.stringify(frame.data)}\n\n`));
				frames++;
			};
			log.info(`${event}_open`, { ...fields });
			try {
				await pump(send, () => !cancelled);
			} catch (error) {
				log.warn(`${event}_error`, { ...fields, error });
			} finally {
				// close() throws after cancel; swallowing it keeps onDone reachable.
				try {
					controller.close();
				} catch {
					cancelled = true;
				}
				log.info(`${event}_close`, { ...fields, frames, ms: Date.now() - started, cancelled });
				await onDone?.();
			}
		},
		cancel() {
			cancelled = true;
		}
	});

	return new Response(stream, {
		headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-cache, no-transform' }
	});
}
