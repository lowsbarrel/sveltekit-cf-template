import { parse } from 'svelte/compiler';

export interface Node {
	readonly type: string;
	readonly start: number;
	readonly end: number;
	readonly [key: string]: unknown;
}

export interface Finding {
	rule: string;
	start: number;
	end: number;
	message: string;
	warn?: true;
}

export type Report = (rule: string, at: { start: number; end: number }, message: string) => void;

export const isNode = (v: unknown): v is Node =>
	typeof v === 'object' && v !== null && 'type' in v && typeof v.type === 'string';

export const kid = (n: Node, key: string): Node | undefined => {
	const v = n[key];
	return isNode(v) ? v : undefined;
};

export const kids = (n: Node, key: string): Node[] => {
	const v = n[key];
	return Array.isArray(v) ? v.filter(isNode) : [];
};

export const str = (n: Node, key: string): string | undefined => {
	const v = n[key];
	return typeof v === 'string' ? v : undefined;
};

const trees = new Map<string, Node>();

export function parseSvelte(code: string): Node {
	const known = trees.get(code);
	if (known) return known;
	const root: unknown = parse(code, { modern: true });
	if (!isNode(root)) throw new Error('svelte/compiler returned no AST');
	trees.set(code, root);
	return root;
}

export const programs = (root: Node) =>
	[kid(root, 'module'), kid(root, 'instance')].flatMap((p) => (p ? [kid(p, 'content') ?? p] : []));

const SKIP: Record<string, true> = {
	type: true,
	start: true,
	end: true,
	loc: true,
	metadata: true,
	name_loc: true,
	css: true,
	comments: true
};

export function children(n: Node): Node[] {
	const out: Node[] = [];
	for (const key in n) {
		if (SKIP[key]) continue;
		const v = n[key];
		if (isNode(v)) out.push(v);
		else if (Array.isArray(v)) for (const item of v) if (isNode(item)) out.push(item);
	}
	return out;
}

export function walk(
	n: Node,
	visit: (node: Node, parent: Node | undefined) => void,
	parent?: Node
) {
	visit(n, parent);
	for (const c of children(n)) walk(c, visit, n);
}

export function parents(root: Node): WeakMap<Node, Node> {
	const parent = new WeakMap<Node, Node>();
	walk(root, (n, p) => {
		if (p) parent.set(n, p);
	});
	return parent;
}

export function* worklist(queue: Node[]): Generator<Node> {
	const seen = new Set<Node>();
	for (let node = queue.pop(); node; node = queue.pop()) {
		if (seen.has(node)) continue;
		seen.add(node);
		yield node;
	}
}

export const ELEMENTS: Record<string, true> = {
	RegularElement: true,
	Component: true,
	SvelteElement: true,
	SvelteComponent: true,
	SvelteSelf: true,
	SvelteFragment: true,
	SvelteBoundary: true,
	SvelteHead: true,
	SvelteBody: true,
	SvelteWindow: true,
	SvelteDocument: true,
	SlotElement: true,
	TitleElement: true
};

export const isHtml = (n: Node) =>
	n.type === 'RegularElement' || n.type === 'SlotElement' || n.type === 'TitleElement';

export const isShorthand = (attr: Node, source: string) =>
	attr.type === 'Attribute'
		? source[attr.start] === '{'
		: !source.slice(attr.start, attr.end).includes('=');

export function attrValues(attr: Node): Node[] {
	const v = attr['value'];
	return isNode(v) ? [v] : kids(attr, 'value');
}

export const findAttr = (el: Node, name: string, source: string) =>
	kids(el, 'attributes').find(
		(a) => a.type === 'Attribute' && str(a, 'name') === name && !isShorthand(a, source)
	);

export const hasShorthand = (el: Node, name: string, source: string) =>
	kids(el, 'attributes').some(
		(a) => a.type === 'Attribute' && str(a, 'name') === name && isShorthand(a, source)
	);

export function staticValue(attr: Node): string | null {
	let out = '';
	for (const v of attrValues(attr)) {
		if (v.type !== 'Text') return null;
		out += str(v, 'data') ?? '';
	}
	return out;
}

export function stringConstant(n: Node, resolve?: (id: Node) => Node | undefined): string | null {
	const value = n['value'];
	if (n.type === 'Literal') return typeof value === 'string' ? value : null;
	if (n.type === 'Identifier') {
		const init = resolve?.(n);
		return init ? stringConstant(init, resolve) : null;
	}
	if (n.type === 'TemplateLiteral') {
		const exprs = kids(n, 'expressions');
		let out = '';
		for (const [i, q] of kids(n, 'quasis').entries()) {
			const v = q['value'];
			if (typeof v === 'object' && v && 'cooked' in v && typeof v.cooked === 'string')
				out += v.cooked;
			const e = exprs[i];
			const part = e ? stringConstant(e, resolve) : '';
			if (part === null) return null;
			out += part;
		}
		return out;
	}
	if (n.type !== 'BinaryExpression' || n['operator'] !== '+') return null;
	const [l, r] = [kid(n, 'left'), kid(n, 'right')];
	const left = l ? stringConstant(l, resolve) : null;
	const right = r ? stringConstant(r, resolve) : null;
	return left !== null && right !== null ? left + right : null;
}

export function sameTokens(source: string, a: Node, b: Node) {
	const norm = (n: Node) =>
		source
			.slice(n.start, n.end)
			.replace(/\s+/g, (m, i: number, s: string) =>
				/\w/.test(s[i - 1] ?? '') && /\w/.test(s[i + m.length] ?? '') ? ' ' : ''
			);
	return norm(a) === norm(b);
}
