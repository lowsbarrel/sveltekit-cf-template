import { type Node, kid, kids, str, stringConstant, walk } from './ast';
import { type Ref, type Scope, type Variable, patternIds } from './scope';
import type { Context } from './template';

const PATTERN = /^(?:.+?Pattern|RestElement|SpreadProperty|ExperimentalRestProperty|Property)$/;
const EXCLUDED_RUNES = new Set(['$props', '$derived']);
const DOM_METHODS = new Set([
	'appendChild',
	'insertBefore',
	'normalize',
	'removeChild',
	'replaceChild',
	'after',
	'append',
	'before',
	'insertAdjacentElement',
	'insertAdjacentHTML',
	'insertAdjacentText',
	'prepend',
	'remove',
	'replaceChildren',
	'replaceWith'
]);
const DOM_PROPERTIES = new Set(['textContent', 'innerHTML', 'outerHTML', 'innerText', 'outerText']);
const PAGE_PROPS = ['data', 'form', 'params', 'snapshot'];
const KIT_PROPS: Record<string, string[]> = {
	'+page.svelte': PAGE_PROPS,
	'+layout.svelte': [...PAGE_PROPS, 'children'],
	'+error.svelte': ['error']
};
const KIT_MESSAGE = 'disallow invalid props in SvelteKit route components.';

const climb = (c: Context, n: Node) => {
	let p = c.parent.get(n);
	while (p && PATTERN.test(p.type)) p = c.parent.get(p);
	return p;
};

function isOuter(name: string, scope: Scope) {
	for (let s: Scope | null = scope; s; s = s.parent) {
		const v = s.vars.get(name);
		if (v) return s !== scope || v.param;
	}
	return false;
}

function assignsMember(node: Node | undefined): boolean {
	let n = node;
	while (n?.type === 'AssignmentPattern') n = kid(n, 'left');
	if (n?.type === 'MemberExpression') return true;
	if (n?.type === 'ArrayPattern') return kids(n, 'elements').some(assignsMember);
	if (n?.type !== 'ObjectPattern') return false;
	return kids(n, 'properties').some((p) => assignsMember(kid(p, 'argument') ?? kid(p, 'value')));
}

function constIdentifier(c: Context, v: Variable): Node | null {
	let writer: Ref | undefined;
	let readBefore = false;
	for (const r of v.refs) {
		if (r.write) {
			if (writer && writer.id !== r.id) return null;
			const host = climb(c, r.id);
			const left = host?.type === 'AssignmentExpression' ? kid(host, 'left') : undefined;
			const items = !left
				? []
				: left.type === 'ObjectPattern'
					? kids(left, 'properties').map((p) => kid(p, 'value'))
					: kids(left, 'elements');
			const names = items.flatMap((i) => (i?.type === 'Identifier' ? [str(i, 'name') ?? ''] : []));
			if (names.some((n) => isOuter(n, v.scope)) || assignsMember(left)) return null;
			writer = r;
		} else if (r.read && !writer) readBefore = true;
	}
	if (!writer || writer.from !== v.scope) return null;
	const host = climb(c, writer.id);
	const statement = host && c.parent.get(host);
	const block = statement && c.parent.get(statement);
	const declarable =
		host?.type === 'VariableDeclarator' ||
		(host?.type === 'AssignmentExpression' &&
			statement?.type === 'ExpressionStatement' &&
			/^(?:BlockStatement|StaticBlock|SwitchCase)$/.test(block?.type ?? ''));
	if (!declarable) return null;
	return readBefore ? (v.ids[0] ?? null) : writer.id;
}

function excludedRune(declarator: Node) {
	const init = kid(declarator, 'init');
	const callee = init?.type === 'CallExpression' ? kid(init, 'callee') : undefined;
	const target = callee?.type === 'MemberExpression' ? kid(callee, 'object') : callee;
	return target?.type === 'Identifier' && EXCLUDED_RUNES.has(str(target, 'name') ?? '');
}

function preferConst(c: Context) {
	const groups = new Map<Node, (Node | null)[]>();
	const group = (v: Variable) => {
		const result = constIdentifier(c, v);
		let prev: Node | undefined;
		for (const r of v.refs) {
			if (r.id === prev) continue;
			prev = r.id;
			const host = r.write ? climb(c, r.id) : undefined;
			if (host?.type !== 'VariableDeclarator' && host?.type !== 'AssignmentExpression') continue;
			groups.set(host, [...(groups.get(host) ?? []), result]);
		}
	};
	walk(c.root, (n, parent) => {
		if (n.type !== 'VariableDeclaration' || n['kind'] !== 'let') return;
		if (parent?.type === 'ExportNamedDeclaration') return;
		if (parent?.type === 'ForStatement' && kid(parent, 'init') === n) return;
		const declarators = kids(n, 'declarations');
		if (declarators.some(excludedRune)) return;
		for (const id of declarators.flatMap((d) => [...patternIds(kid(d, 'id'))])) {
			const v = c.scope.declared.get(id);
			if (v?.ids[0] === id) group(v);
		}
	});
	for (const ids of groups.values())
		for (const id of ids) {
			const name = id && str(id, 'name');
			if (id) c.report('prefer-const', id, `'${name}' is never reassigned. Use 'const' instead.`);
		}
}

function domManipulating(c: Context) {
	const vars = new Set<Variable>();
	walk(kid(c.root, 'fragment') ?? c.root, (n, parent) => {
		const expr = kid(n, 'expression');
		if (n.type !== 'BindDirective' || str(n, 'name') !== 'this' || expr?.type !== 'Identifier')
			return;
		const html = /^(RegularElement|SlotElement|TitleElement|SvelteElement)$/.test(
			parent?.type ?? ''
		);
		const v = c.scope.resolved.get(expr);
		if (html && v?.scope.kind === 'module') vars.add(v);
	});
	for (const v of vars)
		for (const { id } of v.refs) {
			const member = c.parent.get(id);
			if (member?.type !== 'MemberExpression' || kid(member, 'object') !== id) continue;
			const property = kid(member, 'property');
			const name =
				(property && (member['computed'] ? stringConstant(property) : str(property, 'name'))) ?? '';
			let target = member;
			let up = c.parent.get(target);
			while (up?.type === 'ChainExpression') {
				target = up;
				up = c.parent.get(up);
			}
			const call = up?.type === 'CallExpression' && kid(up, 'callee') === target;
			const assign = up?.type === 'AssignmentExpression' && kid(up, 'left') === target;
			if ((call && DOM_METHODS.has(name)) || (assign && DOM_PROPERTIES.has(name)))
				c.report(
					'no-dom-manipulating',
					member,
					"Don't manipulate the DOM directly. The Svelte runtime can get confused if there is a difference between the actual DOM and the DOM expected by the Svelte runtime."
				);
		}
}

function kitPropNames(c: Context, kitFile: string | null) {
	const expected = kitFile ? KIT_PROPS[kitFile] : undefined;
	const instance = kid(c.root, 'instance');
	const program = instance && kid(instance, 'content');
	if (!expected || !program) return;
	const legacy = [...PAGE_PROPS, 'errors'];
	const check = (id: Node | undefined, names: string[]) => {
		for (const p of id?.type === 'ObjectPattern' ? kids(id, 'properties') : []) {
			const key = kid(p, 'key');
			const name = key?.type === 'Identifier' ? str(key, 'name') : undefined;
			if (p.type === 'Property' && name !== undefined && !names.includes(name))
				c.report('valid-prop-names-in-kit-pages', key ?? p, KIT_MESSAGE);
		}
	};
	walk(program, (n, parent) => {
		if (n.type !== 'VariableDeclarator') return;
		const id = kid(n, 'id');
		const init = kid(n, 'init');
		const callee = init?.type === 'CallExpression' ? kid(init, 'callee') : undefined;
		const exported = parent && c.parent.get(parent)?.type === 'ExportNamedDeclaration';
		if (exported && id?.type === 'Identifier' && !legacy.includes(str(id, 'name') ?? ''))
			c.report('valid-prop-names-in-kit-pages', n, KIT_MESSAGE);
		if (exported) check(id, legacy);
		if (callee?.type === 'Identifier' && str(callee, 'name') === '$props') check(id, expected);
	});
}

export function scriptRules(c: Context, kitFile: string | null) {
	preferConst(c);
	domManipulating(c);
	kitPropNames(c, kitFile);
}
