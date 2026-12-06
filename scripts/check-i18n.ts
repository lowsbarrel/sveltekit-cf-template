import { posix } from 'node:path';
import type { Ctx } from './lib/context';
import type { Files } from './lib/files';
import type { Violation } from './lib/report';
import { parseSvelte, str, type Node } from './svelte-check/ast';

type Message = string | { match: Record<string, string> }[];
interface Settings {
	baseLocale: string;
	locales: string[];
	'plugin.inlang.messageFormat': { pathPattern: string | string[] };
}

const texts = (m: Message) =>
	typeof m === 'string' ? [m] : m.flatMap((variant) => Object.values(variant.match));
const USER_FACING =
	/^(?:alt|title|placeholder|label|aria-(?:label|description|placeholder|roledescription|valuetext))$|(?:Label|Title|Placeholder|Description)$/;
const TECHNICAL = /^(?:\s*[a-z0-9_.:/@-]+\s*)+$/;
const VERBATIM: Record<string, true> = { kbd: true, Kbd: true, code: true, pre: true, style: true };
const SKIP: Record<string, true> = {
	instance: true,
	module: true,
	css: true,
	expression: true,
	metadata: true
};
const SRC = /^(?:apps|packages)\/[^/]+\/src\//;
const IMPORTS_MESSAGES = /from\s+['"][^'"]*paraglide\/messages(?:\.js)?['"]/;

function baseMessages(files: Files): Map<string, Record<string, Message>> {
	const out = new Map<string, Record<string, Message>>();
	for (const settingsFile of files.list) {
		if (!/^apps\/[^/]+\/project\.inlang\/settings\.json$/.test(settingsFile)) continue;
		const settings = JSON.parse(files.read(settingsFile)) as Settings;
		const app = posix.dirname(posix.dirname(settingsFile));
		for (const pattern of [settings['plugin.inlang.messageFormat'].pathPattern].flat()) {
			const base = posix.join(app, pattern.replace('{locale}', settings.baseLocale));
			const messages = JSON.parse(files.read(base)) as Record<string, Message>;
			delete messages['$schema'];
			out.set(base, messages);
		}
	}
	return out;
}

function hardCoded(source: string, fail: (msg: string, line: number) => void) {
	const visit = (value: unknown, context: 'text' | 'attribute' | 'verbatim'): void => {
		if (Array.isArray(value)) {
			for (const item of value) visit(item, context);
			return;
		}
		if (typeof value !== 'object' || value === null) return;
		const node = value as Node;
		const name = str(node, 'name') ?? '';
		const data = str(node, 'data') ?? '';
		if (
			node.type === 'Text' &&
			context !== 'verbatim' &&
			/\p{L}{2,}/u.test(data) &&
			!(context === 'attribute' && TECHNICAL.test(data))
		)
			fail(
				`"${data.trim()}" is hard-coded: use a Paraglide message`,
				source.slice(0, node.start).split('\n').length
			);
		if (node.type === 'StyleDirective') return;
		if (node.type === 'Attribute' && !USER_FACING.test(name)) return;
		const inner =
			context === 'verbatim' || VERBATIM[name]
				? 'verbatim'
				: node.type === 'Attribute'
					? 'attribute'
					: context;
		for (const [key, child] of Object.entries(value)) if (!SKIP[key]) visit(child, inner);
	};
	visit(parseSvelte(source)['fragment'], 'text');
}

export function i18nRule({ files }: Ctx): Violation[] {
	const violations: Violation[] = [];
	const fail = (file: string, msg: string, line = 0) => violations.push({ file, line, msg });
	const sources = files.sources('', '.ts', '.svelte').filter((p) => SRC.test(p));
	const bases = baseMessages(files);
	const keys = new Map<string, string>();
	for (const [file, messages] of bases)
		for (const [key, message] of Object.entries(messages)) {
			keys.set(key, file);
			if (texts(message).some((text) => !text.trim())) fail(file, `${key} is empty`);
		}

	const code = sources.map((p) => files.read(p)).join('\n');
	const referenced = new Set([...code.matchAll(/\.(\w+)|['"](\w+)['"]/g)].map((m) => m[1] ?? m[2]));
	const prefixes = [...code.matchAll(/`(\w+_)\$\{/g)].map((m) => m[1] ?? '');
	for (const [key, file] of keys)
		if (!referenced.has(key) && !prefixes.some((prefix) => key.startsWith(prefix)))
			fail(file, `${key} is never used: delete it`);

	for (const file of sources) {
		const source = files.read(file);
		if (bases.size > 0 && IMPORTS_MESSAGES.test(source))
			for (const m of source.matchAll(/\bm\.(\w+)\(/g))
				if (!keys.has(m[1] ?? ''))
					fail(
						file,
						`m.${m[1]}() is not a message key`,
						source.slice(0, m.index).split('\n').length
					);
		if (file.endsWith('.svelte')) hardCoded(source, (msg, line) => fail(file, msg, line));
	}
	return violations;
}
