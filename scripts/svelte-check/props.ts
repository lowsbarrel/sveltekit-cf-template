import { type Node, kid, kids, programs, str, walk } from './ast';
import type { Context } from './template';

interface Member {
	name: string;
	type: Node | undefined;
	optional: boolean;
}

interface Shape {
	key: string;
	members: Member[];
	bases: Shape[];
	index: boolean;
	opaque: boolean;
}

function localTypes(root: Node) {
	const types = new Map<string, Node>();
	for (const program of programs(root))
		for (const raw of kids(program, 'body')) {
			const st = raw.type.startsWith('Export') ? (kid(raw, 'declaration') ?? raw) : raw;
			const id = kid(st, 'id');
			if (/^TS(Interface|TypeAlias)Declaration$/.test(st.type) && id && !kid(st, 'typeParameters'))
				types.set(str(id, 'name') ?? '', st);
		}
	return types;
}

function objectShape(c: Context, types: Map<string, Node>, t: Node, key: string, seen: Set<Node>) {
	const body = t.type === 'TSTypeLiteral' ? kids(t, 'members') : kids(kid(t, 'body') ?? t, 'body');
	const members: Member[] = [];
	let index = false;
	for (const m of body) {
		const k = kid(m, 'key');
		const name = k?.type === 'Identifier' ? str(k, 'name') : k?.['value'];
		const type = kid(kid(m, 'typeAnnotation') ?? m, 'typeAnnotation');
		if (m.type === 'TSIndexSignature') {
			const param = kids(m, 'parameters')[0];
			const keyType = param && kid(kid(param, 'typeAnnotation') ?? param, 'typeAnnotation');
			if (/^TS(String|Number)Keyword$/.test(keyType?.type ?? '') && type?.type !== 'TSAnyKeyword')
				index = true;
		} else if (typeof name === 'string' && !m['computed'])
			members.push({ name, type, optional: m['optional'] === true });
	}
	const heritage = kids(t, 'extends');
	const bases = heritage.flatMap((h) => {
		const base = shapeOf(c, types, kid(h, 'expression'), seen);
		return base ? [base] : [];
	});
	return { key, members, bases, index, opaque: bases.length < heritage.length };
}

function shapeOf(
	c: Context,
	types: Map<string, Node>,
	type: Node | undefined,
	seen = new Set<Node>()
): Shape | null {
	let t = type;
	let alias: string | undefined;
	while (t && !seen.has(t)) {
		seen.add(t);
		if (t.type === 'TSParenthesizedType') {
			t = kid(t, 'typeAnnotation');
			continue;
		}
		if (t.type !== 'TSTypeReference' && t.type !== 'Identifier') break;
		const name = t.type === 'Identifier' ? t : kid(t, 'typeName');
		const decl = name?.type === 'Identifier' ? types.get(str(name, 'name') ?? '') : undefined;
		if (!decl || kid(t, 'typeArguments') || kid(t, 'typeParameters')) return null;
		alias ??= str(name ?? t, 'name');
		t = decl.type === 'TSInterfaceDeclaration' ? decl : kid(decl, 'typeAnnotation');
	}
	if (!t) return null;
	const text = alias ?? c.source.slice(t.start, t.end).replace(/\s+/g, ' ');
	if (t.type === 'TSTypeLiteral' || t.type === 'TSInterfaceDeclaration')
		return objectShape(c, types, t, text, seen);
	if (t.type !== 'TSIntersectionType') return null;
	const parts = kids(t, 'types').map((p) => shapeOf(c, types, p, seen));
	return {
		key: text,
		members: parts.flatMap((p) => (p ? allMembers(p) : [])),
		bases: [],
		index: parts.some((p) => p?.index),
		opaque: parts.some((p) => !p || p.opaque)
	};
}

function allMembers(s: Shape): Member[] {
	const out = new Map<string, Member>();
	for (const b of s.bases) for (const m of allMembers(b)) out.set(m.name, m);
	for (const m of s.members) out.set(m.name, m);
	return [...out.values()];
}

function propertyPath(c: Context, id: Node) {
	const paths: string[] = [];
	let spread = false;
	let current = id;
	for (let p = c.parent.get(current); p; current = p, p = c.parent.get(current)) {
		if (p.type !== 'MemberExpression' || kid(p, 'object') !== current) {
			spread = p.type === 'SpreadElement' || p.type === 'SpreadAttribute';
			break;
		}
		const prop = kid(p, 'property');
		const value = prop?.['value'];
		if (prop?.type === 'Identifier') paths.push(str(prop, 'name') ?? '');
		else if (prop?.type === 'Literal' && typeof value === 'string') paths.push(value);
	}
	return { paths, spread };
}

function normalize(paths: string[][]) {
	const out: string[][] = [];
	for (const path of paths.sort((a, b) => a.length - b.length))
		if (!out.some((p) => p.every((part, i) => part === path[i]))) out.push(path);
	return out.map((p) => p.join('.'));
}

function check(c: Context, id: Node, annotation: Node) {
	const declared = new Set<string>();
	const used: string[][] = [];
	const spread: string[][] = [];
	const collect = (ident: Node, prefix: string[]) => {
		for (const r of c.scope.declared.get(ident)?.refs ?? []) {
			if (r.id === ident) continue;
			const { paths, spread: isSpread } = propertyPath(c, r.id);
			(isSpread ? spread : used).push([...prefix, ...paths]);
		}
	};
	if (id.type === 'ObjectPattern') {
		for (const p of kids(id, 'properties')) {
			if (p.type === 'RestElement') return;
			const key = kid(p, 'key');
			const value = kid(p, 'value');
			const keyValue = key?.['value'];
			if (key?.type === 'Identifier') declared.add(str(key, 'name') ?? '');
			else if (typeof keyValue === 'string' && value?.type === 'Identifier') declared.add(keyValue);
			const local = value?.type === 'AssignmentPattern' ? kid(value, 'left') : value;
			if (local?.type === 'Identifier') collect(local, [str(local, 'name') ?? '']);
		}
		if (declared.size === 0) return;
	} else if (id.type === 'Identifier') collect(id, []);
	const types = localTypes(c.root);
	const shape = shapeOf(c, types, annotation);
	const usedPaths = normalize(used);
	const spreadPaths = normalize(spread);
	const checked = new Set<string>();
	const reported = new Set<string>();
	const visit = (s: Shape, parent: string[]) => {
		if (checked.has(s.key)) return;
		checked.add(s.key);
		const members = allMembers(s);
		if (!members.length && !s.bases.length && !s.opaque) return;
		for (const b of s.bases) visit(b, parent);
		for (const m of members) {
			const path = [...parent, m.name].join('.');
			if (reported.has(path)) continue;
			const usedHere =
				usedPaths.includes(path) ||
				spreadPaths.some((p) => p === '' || p === path || p.startsWith(`${path}.`));
			const usedBelow = usedPaths.some((p) => p.startsWith(`${path}.`));
			if (usedHere && !usedBelow) continue;
			if (!usedBelow && !declared.has(m.name)) {
				reported.add(path);
				const message = parent.length
					? `'${m.name}' in '${parent.join('.')}' is an unused property.`
					: `'${m.name}' is an unused Props property.`;
				c.report('no-unused-props', id, message);
				continue;
			}
			const sub = m.optional ? null : shapeOf(c, types, m.type);
			if (sub) visit(sub, [...parent, m.name]);
		}
		if (!parent.length && s.index && declared.size > 0)
			c.report(
				'no-unused-props',
				id,
				'Index signature is unused. Consider using rest operator (...) to capture remaining properties.'
			);
	};
	if (shape) visit(shape, []);
}

export function unusedProps(c: Context) {
	const instance = kid(c.root, 'instance');
	const program = instance && kid(instance, 'content');
	if (!program) return;
	walk(program, (n) => {
		const init = kid(n, 'init');
		const callee = init?.type === 'CallExpression' ? kid(init, 'callee') : undefined;
		const id = kid(n, 'id');
		const annotation = id && kid(kid(id, 'typeAnnotation') ?? id, 'typeAnnotation');
		const props = callee?.type === 'Identifier' && str(callee, 'name') === '$props';
		if (n.type === 'VariableDeclarator' && props && id && annotation) check(c, id, annotation);
	});
}
