import { compile } from 'svelte/compiler';
import {
	type Node,
	type Report,
	ELEMENTS,
	children,
	findAttr,
	kid,
	kids,
	programs,
	str,
	walk
} from './ast';

interface Ignore {
	token: Node;
	code: string | null;
	v5: string;
	start: number;
	end: number;
}

const PATTERN = /^\s*svelte-ignore\s+/;
const NOTE = /\([^)]*\)/gu;
const V5: Record<string, string> = {
	'non-top-level-reactive-declaration': 'reactive_declaration_invalid_placement',
	'module-script-reactive-declaration': 'reactive_declaration_module_script',
	'empty-block': 'block_empty',
	'avoid-is': 'attribute_avoid_is',
	'invalid-html-attribute': 'attribute_invalid_property_name',
	'a11y-structure': 'a11y_figcaption_parent',
	'illegal-attribute-character': 'attribute_illegal_colon',
	'invalid-rest-eachblock-binding': 'bind_invalid_each_rest',
	'unused-export-let': 'export_let_unused'
};
const BLOCKS = /^(IfBlock|KeyBlock|EachBlock|AwaitBlock)$/;

function ignoreItems(token: Node, text: string, offset: number): Ignore[] {
	const match = PATTERN.exec(text);
	if (!match) return [];
	const list = text.slice(match[0].length);
	if (!list.replace(NOTE, '').trim())
		return [{ token, code: null, v5: '', start: token.start, end: token.end }];
	const base = token.start + offset + match[0].length;
	const processed = list.replace(NOTE, (m) => ' '.repeat(m.length));
	const items: Ignore[] = [];
	const add = (code: string, from: number) => {
		const v5 = V5[code] ?? code.replace(/-/g, '_');
		items.push({ token, code, v5, start: base + from, end: base + from + code.length });
	};
	let last = 0;
	for (const sep of processed.matchAll(/\s*[\s,]\s*/g)) {
		if (sep.index > last) add(processed.slice(last, sep.index), last);
		last = sep.index + sep[0].length;
	}
	if (items.length === 0) add(processed, 0);
	return items;
}

function compileWarnings(text: string, root: Node, report: Report) {
	const customElement = kid(root, 'options')?.['customElement'] !== undefined;
	try {
		return compile(text, { generate: false, ...(customElement ? { customElement } : {}) }).warnings;
	} catch (e) {
		const code = e && typeof e === 'object' && 'code' in e ? String(e.code) : '';
		const position = e && typeof e === 'object' && 'position' in e ? e.position : undefined;
		const at = Array.isArray(position) ? Number(position[0]) : 0;
		const message = e instanceof Error ? e.message : String(e);
		report('valid-compile', { start: at, end: at }, `${message}${code ? `(${code})` : ''}`);
		return null;
	}
}

export function compileRules(
	source: string,
	root: Node,
	parent: WeakMap<Node, Node>,
	report: Report
) {
	const fragment = kid(root, 'fragment');
	const comments = kids(root, 'comments');
	const ignores: Ignore[] = comments.flatMap((c) => ignoreItems(c, str(c, 'value') ?? '', 2));
	walk(fragment ?? root, (n) => {
		if (n.type === 'Comment') ignores.push(...ignoreItems(n, str(n, 'data') ?? '', 4));
	});
	ignores.sort((a, b) => b.start - a.start);
	for (const i of ignores)
		if (i.code === null)
			report('no-unused-svelte-ignore', i, 'svelte-ignore comment must include the code');
	const active = ignores.filter((i) => i.code !== null);
	let text = source;
	for (const { start, end } of new Set(active.map((i) => i.token)))
		text =
			text.slice(0, start) + text.slice(start, end).replace(/[^\t\n\r ]/g, ' ') + text.slice(end);
	const warnings = compileWarnings(text, root, report);
	if (!warnings) return;

	const css = kid(root, 'css');
	const barriers = [kid(root, 'instance'), kid(root, 'module'), css].flatMap((b) => (b ? [b] : []));
	const global = css && findAttr(css, 'global', source) ? css : undefined;
	const deepest = (n: Node, index: number): Node | undefined => {
		for (const c of children(n)) {
			if (c.type === 'Fragment') {
				const d = deepest(c, index);
				if (d) return d;
			} else if (c.start <= index && index < c.end) return deepest(c, index) ?? c;
		}
		return undefined;
	};
	const targetAt = (index: number): Node | undefined => {
		for (const program of programs(root))
			if (program.start <= index && index < program.end)
				return (
					kids(program, 'body').find((s) => s.start <= index && index < s.end) ??
					parent.get(program)
				);
		const barrier = barriers.find((b) => b.start <= index && index < b.end);
		if (barrier) return barrier;
		for (let n = fragment && deepest(fragment, index); n; n = parent.get(n))
			if (ELEMENTS[n.type] || parent.get(n) === fragment) return n;
		return undefined;
	};
	const leading = (node: Node): Node[] => {
		const program = programs(root).find((p) => kids(p, 'body').includes(node));
		if (program) {
			const body = kids(program, 'body');
			const prev = body[body.indexOf(node) - 1]?.end ?? program.start;
			return comments.filter((c) => prev <= c.start && c.end <= node.start).reverse();
		}
		const holder = parent.get(node);
		const siblings =
			holder?.type === 'Fragment' ? kids(holder, 'nodes') : kids(fragment ?? root, 'nodes');
		const barrier = Math.max(0, ...barriers.filter((b) => b.end <= node.start).map((b) => b.end));
		const out: Node[] = [];
		for (const s of siblings.filter((x) => x.end <= node.start).reverse()) {
			if (s.start < barrier || (s.type !== 'Text' && s.type !== 'Comment')) break;
			if (s.type === 'Comment') out.push(s);
		}
		return out;
	};
	const ignoreParent = (node: Node): Node | undefined => {
		if (!ELEMENTS[node.type] && !BLOCKS.test(node.type)) return undefined;
		const holder = parent.get(node);
		const owner = holder?.type === 'Fragment' ? parent.get(holder) : undefined;
		return owner && (ELEMENTS[owner.type] || BLOCKS.test(owner.type)) ? owner : undefined;
	};

	const unused = new Set(active);
	for (const w of warnings) {
		const start = w.start?.character;
		const end = w.end?.character ?? start;
		if (w.code === 'missing-declaration') continue;
		const inGlobal =
			global && start !== undefined && global.start <= start && (end ?? 0) <= global.end;
		if (inGlobal && w.code === 'css_unused_selector') continue;
		let suppressed = false;
		for (let n = start === undefined ? undefined : targetAt(start); n; n = ignoreParent(n))
			for (const comment of leading(n)) {
				const hit = active.find(
					(i) => i.token === comment && (i.code === w.code || i.v5 === w.code)
				);
				if (!hit) continue;
				unused.delete(hit);
				suppressed = true;
				break;
			}
		if (suppressed) continue;
		const message = `${w.message.replace(/\s*\n\s*/g, ' ')}(${w.code})`;
		report('valid-compile', { start: start ?? 0, end: end ?? 0 }, message);
	}
	for (const i of unused)
		report('no-unused-svelte-ignore', i, 'svelte-ignore comment is used, but not warned');
}
