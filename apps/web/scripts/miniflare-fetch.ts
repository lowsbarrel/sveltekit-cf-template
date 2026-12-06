import { createRequire } from 'node:module';

interface RuntimeDispatcher {
	addHeaders(headers: Headers, path: string): void;
	rewriteOrigin(url: URL): void;
}
type Fetch = (input: Request | URL | string, init?: { dispatcher?: unknown }) => Promise<Response>;

const undici = createRequire(import.meta.url)('undici') as { fetch: Fetch };
const { fetch } = undici;
// ponytail: Bun's builtin undici ignores `dispatcher` (Miniflare then resolves its placeholder host); drop once it does not.
undici.fetch = (input, init) => {
	const dispatcher = init?.dispatcher as Partial<RuntimeDispatcher> | undefined;
	if (!dispatcher?.addHeaders || !dispatcher.rewriteOrigin) return fetch(input, init);
	const request = new Request(input);
	const url = new URL(request.url);
	const headers = new Headers(request.headers);
	dispatcher.addHeaders(headers, url.pathname + url.search);
	dispatcher.rewriteOrigin(url);
	return globalThis.fetch(url, { method: request.method, headers, body: request.body });
};
