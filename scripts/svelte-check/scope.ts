import { type Node, children, isNode, kid, kids, programs, str } from './ast';

export interface Scope {
	kind: 'module' | 'function' | 'block' | 'template';
	parent: Scope | null;
	vars: Map<string, Variable>;
}

export interface Variable {
	name: string;
	scope: Scope;
	param: boolean;
	ids: Node[];
	refs: Ref[];
}

export interface Ref {
	id: Node;
	from: Scope;
	read: boolean;
	write: boolean;
}

export interface Analysis {
	scopeOf: Map<Node, Scope>;
	declared: Map<Node, Variable>;
	resolved: Map<Node, Variable>;
}

const TS_EXPRESSIONS: Record<string, true> = {
	TSAsExpression: true,
	TSSatisfiesExpression: true,
	TSNonNullExpression: true,
	TSTypeAssertion: true,
	TSInstantiationExpression: true
};

const NO_REFS: Record<string, true> = {
	ImportDeclaration: true,
	BreakStatement: true,
	ContinueStatement: true,
	MetaProperty: true,
	Literal: true,
	Super: true,
	ThisExpression: true
};

const NAMED_DIRECTIVES: Record<string, true> = {
	UseDirective: true,
	TransitionDirective: true,
	AnimateDirective: true
};

export function* patternIds(p: Node | undefined): Generator<Node> {
	if (!p) return;
	if (p.type === 'Identifier') yield p;
	else if (p.type === 'ObjectPattern')
		for (const prop of kids(p, 'properties'))
			yield* patternIds(kid(prop, prop.type === 'RestElement' ? 'argument' : 'value'));
	else if (p.type === 'ArrayPattern') for (const e of kids(p, 'elements')) yield* patternIds(e);
	else if (p.type === 'AssignmentPattern') yield* patternIds(kid(p, 'left'));
	else if (p.type === 'RestElement') yield* patternIds(kid(p, 'argument'));
	else if (p.type === 'TSParameterProperty') yield* patternIds(kid(p, 'parameter'));
}

export function analyze(root: Node, source: string, parent: WeakMap<Node, Node>): Analysis {
	const refs: Ref[] = [];
	const scopeOf = new Map<Node, Scope>();
	const declared = new Map<Node, Variable>();
	const resolved = new Map<Node, Variable>();
	const open = (kind: Scope['kind'], node: Node, up: Scope | null): Scope => {
		const s: Scope = { kind, parent: up, vars: new Map() };
		scopeOf.set(node, s);
		return s;
	};
	const declare = (s: Scope, id: Node, param = false) => {
		const name = str(id, 'name') ?? '';
		let v = s.vars.get(name);
		if (!v) s.vars.set(name, (v = { name, scope: s, param, ids: [], refs: [] }));
		v.ids.push(id);
		declared.set(id, v);
	};
	const declareAll = (s: Scope, p: Node | undefined, param = false) => {
		for (const id of patternIds(p)) declare(s, id, param);
	};
	const synthetic = (owner: Node, name: string, start: number): Node => {
		const id: Node = { type: 'Identifier', name, start, end: start + name.length };
		parent.set(id, owner);
		return id;
	};

	function hoist(statements: Node[], block: Scope) {
		for (const raw of statements) {
			const st = raw.type.startsWith('Export') ? (kid(raw, 'declaration') ?? raw) : raw;
			if (st.type === 'VariableDeclaration' && st['kind'] !== 'var')
				for (const d of kids(st, 'declarations')) declareAll(block, kid(d, 'id'));
			else if (st.type === 'ImportDeclaration')
				for (const sp of kids(st, 'specifiers')) declareAll(block, kid(sp, 'local'));
			else if (/^(Function|Class|TSEnum)Declaration$/.test(st.type))
				declareAll(block, kid(st, 'id'));
		}
	}

	function hoistVars(n: Node, target: Scope) {
		for (const c of children(n)) {
			if (c.type.includes('Function')) continue;
			if (c.type === 'VariableDeclaration' && c['kind'] === 'var')
				for (const d of kids(c, 'declarations')) declareAll(target, kid(d, 'id'));
			hoistVars(c, target);
		}
	}

	function pattern(p: Node | undefined, s: Scope, write: boolean, read = false) {
		if (!p) return;
		if (p.type === 'Identifier') {
			if (write) refs.push({ id: p, from: s, read, write });
		} else if (p.type === 'ObjectPattern') {
			for (const prop of kids(p, 'properties')) {
				if (prop['computed']) visit(kid(prop, 'key'), s);
				pattern(kid(prop, prop.type === 'RestElement' ? 'argument' : 'value'), s, write, read);
			}
		} else if (p.type === 'ArrayPattern') {
			for (const e of kids(p, 'elements')) pattern(e, s, write, read);
		} else if (p.type === 'AssignmentPattern') {
			pattern(kid(p, 'left'), s, write, read);
			visit(kid(p, 'right'), s);
		} else if (p.type === 'RestElement') pattern(kid(p, 'argument'), s, write, read);
		else if (p.type === 'TSParameterProperty') pattern(kid(p, 'parameter'), s, write, read);
		else visit(p, s);
	}

	function fn(n: Node, s: Scope, params: Node[]) {
		const f = open('function', n, s);
		if (n.type === 'FunctionExpression') declareAll(f, kid(n, 'id'));
		for (const p of params) declareAll(f, p, true);
		for (const p of params) pattern(p, f, false);
		return f;
	}

	function visit(n: Node | undefined, s: Scope): void {
		if (!n) return;
		const t = n.type;
		if (t === 'Identifier') refs.push({ id: n, from: s, read: true, write: false });
		else if (t.includes('Function')) {
			const f = fn(n, s, kids(n, 'params'));
			const body = kid(n, 'body');
			if (body?.type === 'BlockStatement') {
				hoist(kids(body, 'body'), f);
				hoistVars(body, f);
				for (const st of kids(body, 'body')) visit(st, f);
			} else visit(body, f);
		} else if (t === 'BlockStatement' || t === 'StaticBlock') {
			const b = open('block', n, s);
			hoist(kids(n, 'body'), b);
			for (const st of kids(n, 'body')) visit(st, b);
		} else if (t === 'ForStatement' || t === 'ForInStatement' || t === 'ForOfStatement') {
			const decl = kid(n, t === 'ForStatement' ? 'init' : 'left');
			const scoped = decl?.type === 'VariableDeclaration' && decl['kind'] !== 'var';
			const b = scoped ? open('block', n, s) : s;
			if (scoped) hoist([decl], b);
			if (t === 'ForStatement') {
				for (const key of ['init', 'test', 'update', 'body']) visit(kid(n, key), b);
				return;
			}
			if (decl?.type === 'VariableDeclaration')
				for (const d of kids(decl, 'declarations')) pattern(kid(d, 'id'), b, true);
			else pattern(decl, b, true);
			visit(kid(n, 'right'), b);
			visit(kid(n, 'body'), b);
		} else if (t === 'SwitchStatement') {
			visit(kid(n, 'discriminant'), s);
			const b = open('block', n, s);
			hoist(
				kids(n, 'cases').flatMap((c) => kids(c, 'consequent')),
				b
			);
			for (const c of kids(n, 'cases')) for (const x of children(c)) visit(x, b);
		} else if (t === 'CatchClause') {
			const c = open('block', n, s);
			declareAll(c, kid(n, 'param'));
			pattern(kid(n, 'param'), c, false);
			visit(kid(n, 'body'), c);
		} else if (t === 'VariableDeclaration') {
			for (const d of kids(n, 'declarations')) {
				pattern(kid(d, 'id'), s, kid(d, 'init') !== undefined);
				visit(kid(d, 'init'), s);
			}
		} else if (t === 'AssignmentExpression') {
			const left = kid(n, 'left');
			if (left && /^(Identifier|ObjectPattern|ArrayPattern)$/.test(left.type))
				pattern(left, s, true, n['operator'] !== '=');
			else visit(left, s);
			visit(kid(n, 'right'), s);
		} else if (t === 'UpdateExpression') {
			const arg = kid(n, 'argument');
			if (arg?.type === 'Identifier') refs.push({ id: arg, from: s, read: true, write: true });
			else visit(arg, s);
		} else if (t === 'MemberExpression') {
			visit(kid(n, 'object'), s);
			if (n['computed']) visit(kid(n, 'property'), s);
		} else if (/^(Property|MethodDefinition|PropertyDefinition|AccessorProperty)$/.test(t)) {
			if (n['computed']) visit(kid(n, 'key'), s);
			visit(kid(n, 'value'), t === 'Property' || t === 'MethodDefinition' ? s : fn(n, s, []));
		} else if (t === 'ClassDeclaration' || t === 'ClassExpression') {
			visit(kid(n, 'superClass'), s);
			for (const m of kids(kid(n, 'body') ?? n, 'body')) visit(m, s);
		} else if (t === 'LabeledStatement') visit(kid(n, 'body'), s);
		else if (t === 'ExportNamedDeclaration') {
			visit(kid(n, 'declaration'), s);
			if (!kid(n, 'source')) for (const sp of kids(n, 'specifiers')) visit(kid(sp, 'local'), s);
		} else if (TS_EXPRESSIONS[t]) visit(kid(n, 'expression'), s);
		else if (!t.startsWith('TS') && !NO_REFS[t]) for (const c of children(n)) visit(c, s);
	}

	function fragment(n: Node | undefined, s: Scope) {
		if (!n) return;
		const t = open('template', n, s);
		for (const c of kids(n, 'nodes')) {
			if (c.type === 'SnippetBlock') declareAll(t, kid(c, 'expression'));
			if (c.type === 'ConstTag')
				for (const d of kids(kid(c, 'declaration') ?? c, 'declarations'))
					declareAll(t, kid(d, 'id'));
		}
		for (const c of kids(n, 'nodes')) template(c, t);
	}

	function attribute(a: Node, el: Node, s: Scope) {
		const expr = kid(a, 'expression');
		const t = a.type;
		if (t === 'BindDirective' && expr?.type === 'Identifier')
			refs.push({ id: expr, from: s, read: true, write: true });
		else if (t === 'Attribute' || t === 'StyleDirective') {
			const v = a['value'];
			if (v === true && t === 'StyleDirective')
				visit(synthetic(a, str(a, 'name') ?? '', a.start + 6), s);
			for (const part of isNode(v) ? [v] : kids(a, 'value')) visit(kid(part, 'expression'), s);
		} else if (NAMED_DIRECTIVES[t]) {
			const name = (str(a, 'name') ?? '').split('.')[0] ?? '';
			visit(synthetic(el, name, source.indexOf(':', a.start) + 1), s);
			visit(expr, s);
		} else if (t !== 'LetDirective') visit(expr, s);
	}

	function element(n: Node, s: Scope) {
		const name = str(n, 'name') ?? '';
		if (n.type === 'Component') visit(synthetic(n, name.split('.')[0] ?? '', n.start + 1), s);
		const lets = kids(n, 'attributes').filter((a) => a.type === 'LetDirective');
		const inner = lets.length ? open('template', n, s) : s;
		for (const l of lets)
			if (kid(l, 'expression')) declareAll(inner, kid(l, 'expression'));
			else declare(inner, synthetic(n, str(l, 'name') ?? '', l.start + 4));
		for (const a of kids(n, 'attributes')) attribute(a, n, s);
		visit(kid(n, 'tag'), s);
		if (n.type === 'SvelteComponent') visit(kid(n, 'expression'), s);
		fragment(kid(n, 'fragment'), inner);
	}

	function each(n: Node, s: Scope) {
		visit(kid(n, 'expression'), s);
		const e = open('template', n, s);
		const context = kid(n, 'context');
		declareAll(e, context);
		pattern(context, e, false);
		const index = str(n, 'index');
		if (index) {
			const re = new RegExp(`\\b${index}\\b`, 'g');
			re.lastIndex = context?.end ?? kid(n, 'expression')?.end ?? n.start;
			declare(e, synthetic(n, index, re.exec(source)?.index ?? n.start));
		}
		visit(kid(n, 'key'), e);
		fragment(kid(n, 'body'), e);
		fragment(kid(n, 'fallback'), s);
	}

	function template(n: Node, s: Scope) {
		const t = n.type;
		if (t === 'ConstTag') {
			for (const d of kids(kid(n, 'declaration') ?? n, 'declarations')) {
				pattern(kid(d, 'id'), s, true);
				visit(kid(d, 'init'), s);
			}
		} else if (t === 'DebugTag') for (const id of kids(n, 'identifiers')) visit(id, s);
		else if (t === 'IfBlock') {
			visit(kid(n, 'test'), s);
			fragment(kid(n, 'consequent'), s);
			fragment(kid(n, 'alternate'), s);
		} else if (t === 'EachBlock') each(n, s);
		else if (t === 'AwaitBlock') {
			visit(kid(n, 'expression'), s);
			fragment(kid(n, 'pending'), s);
			for (const [key, body] of [
				['value', 'then'],
				['error', 'catch']
			] as const) {
				const b = open('template', kid(n, key) ?? n, s);
				declareAll(b, kid(n, key));
				pattern(kid(n, key), b, false);
				fragment(kid(n, body), b);
			}
		} else if (t === 'SnippetBlock') fragment(kid(n, 'body'), fn(n, s, kids(n, 'parameters')));
		else if ('attributes' in n) element(n, s);
		else {
			visit(kid(n, 'expression'), s);
			fragment(kid(n, 'fragment'), s);
		}
	}

	const module = open('module', root, null);
	for (const p of programs(root)) {
		hoist(kids(p, 'body'), module);
		hoistVars(p, module);
	}
	for (const p of programs(root)) for (const st of kids(p, 'body')) visit(st, module);
	fragment(kid(root, 'fragment'), module);

	for (const r of refs) {
		const name = str(r.id, 'name') ?? '';
		for (let s: Scope | null = r.from; s; s = s.parent) {
			const v = s.vars.get(name);
			if (!v) continue;
			v.refs.push(r);
			resolved.set(r.id, v);
			break;
		}
	}
	for (const s of scopeOf.values())
		for (const v of s.vars.values()) v.refs.sort((a, b) => a.id.start - b.id.start);
	return { scopeOf, declared, resolved };
}
