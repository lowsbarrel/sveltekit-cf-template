import { notify } from '@template/core/notifications/service';
import { describe, expect, it, vi } from 'vitest';
import { ports, seededUserId } from '../../../../../tests/seed-users';
import { GET } from './+server';

vi.mock('$app/server', () => ({}));

const userId = seededUserId();

async function seed(count: number) {
	const ids: number[] = [];
	for (let i = 0; i < count; i++) {
		ids.push((await notify(ports.notifications, userId(), { params: { i } })).id);
	}
	return ids;
}

function request(path: string, lastEventId?: string) {
	const url = new URL(`http://x${path}`);
	return {
		locals: { user: { id: userId() }, ctx: ports },
		url,
		request: new Request(url, lastEventId ? { headers: { 'last-event-id': lastEventId } } : {})
	} as unknown as Parameters<typeof GET>[0];
}

async function collect(res: Response, want: number, timeoutMs = 1000) {
	const reader: ReadableStreamDefaultReader<Uint8Array> | undefined = res.body?.getReader();
	if (!reader) throw new Error('no body');
	const decoder = new TextDecoder();
	const frames: string[] = [];
	let buffer = '';
	const timeout = new Promise<null>((resolve) => {
		setTimeout(() => {
			resolve(null);
		}, timeoutMs);
	});
	try {
		while (frames.length < want) {
			const next = await Promise.race([reader.read(), timeout]);
			if (!next || next.done) break;
			buffer += decoder.decode(next.value, { stream: true });
			const parts = buffer.split('\n\n');
			buffer = parts.pop() ?? '';
			frames.push(...parts);
		}
	} finally {
		await reader.cancel().catch(() => undefined);
	}
	return frames;
}

const idLines = (frames: string[]) => frames.map((f) => f.split('\n')[0]);

describe('GET /app/notifications/stream cursor', () => {
	it('prefers Last-Event-ID over ?since', async () => {
		const [a, b, c] = await seed(3);

		const frames = await collect(
			await GET(request(`/app/notifications/stream?since=${c}`, String(a))),
			2
		);

		expect(idLines(frames)).toEqual([`id: ${b}`, `id: ${c}`]);
	});

	it('uses ?since when there is no Last-Event-ID', async () => {
		const [, b, c] = await seed(3);

		const frames = await collect(await GET(request(`/app/notifications/stream?since=${b}`)), 1);

		expect(idLines(frames)).toEqual([`id: ${c}`]);
	});

	it('falls back to the newest id when the cursor is not a number', async () => {
		await seed(3);

		const frames = await collect(
			await GET(request('/app/notifications/stream?since=nope')),
			1,
			300
		);

		expect(frames).toEqual([]);
	});

	it('drains a backlog larger than one batch across connections', async () => {
		const ids = await seed(35);

		const first = await collect(await GET(request('/app/notifications/stream?since=0')), 30);
		expect(first).toHaveLength(30);
		const last = idLines(first).at(-1)?.slice(4) ?? '';

		const rest = await collect(await GET(request(`/app/notifications/stream?since=${last}`)), 5);
		expect(idLines(rest)).toEqual(ids.slice(30).map((id) => `id: ${id}`));
	});
});
