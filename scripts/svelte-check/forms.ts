import { type Node, type Report, kid, kids, staticValue, str, walk, worklist } from './ast';
import type { Analysis, Variable } from './scope';

interface FormContext {
	root: Node;
	parent: WeakMap<Node, Node>;
	scope: Analysis;
	report: Report;
}

// Components that render a native text control through bind:value, so a form reset blanks them and writes '' back.
const TEXT_CONTROLS = new Set(['Input', 'Textarea']);
const BOUND = new Set(['value', 'checked', 'group']);
// A component bind other than these carries a form value, so its controls follow a reset.
const UI_BINDS = new Set(['this', 'ref', 'open', 'files']);
const PATTERNS = new Set([
	'Property',
	'ObjectPattern',
	'ArrayPattern',
	'AssignmentPattern',
	'RestElement'
]);
const FUNCTIONS = new Set(['ArrowFunctionExpression', 'FunctionExpression']);

const nameOf = (n: Node | undefined): string | undefined =>
	n?.type === 'Identifier'
		? str(n, 'name')
		: n?.type === 'MemberExpression'
			? nameOf(kid(n, 'property'))
			: n?.type === 'Literal'
				? String(n['value'])
				: undefined;

function stateControl(el: Node): boolean {
	const name = str(el, 'name') ?? '';
	const native = el.type === 'RegularElement';
	const type = kids(el, 'attributes').find(
		(a) => a.type === 'Attribute' && str(a, 'name') === 'type'
	);
	const fixed = type ? staticValue(type) : null;
	if (native && name === 'input' && fixed === 'hidden') return false;
	return kids(el, 'attributes').some((a) => {
		const attr = str(a, 'name') ?? '';
		if (a.type === 'BindDirective') return native ? BOUND.has(attr) : !UI_BINDS.has(attr);
		if (a.type !== 'Attribute' || staticValue(a) !== null) return false;
		if (attr === 'checked') return native && name === 'input';
		if (attr !== 'value') return false;
		if (!native) return TEXT_CONTROLS.has(name);
		if (name === 'input') return fixed !== 'checkbox' && fixed !== 'radio';
		return name === 'textarea' || name === 'select';
	});
}

function declaration(c: FormContext, v: Variable | undefined): Node | undefined {
	if (!v || v.param) return undefined;
	let n = v.ids[0] && c.parent.get(v.ids[0]);
	while (n && PATTERNS.has(n.type)) n = c.parent.get(n);
	if (n?.type === 'VariableDeclarator') return kid(n, 'init');
	return n?.type === 'FunctionDeclaration' ? n : undefined;
}

function returnsNothing(fn: Node): boolean {
	const body = kid(fn, 'body');
	if (body?.type !== 'BlockStatement') return false;
	let returns = false;
	walk(body, (n) => {
		if (n.type === 'ReturnStatement') returns = true;
	});
	return !returns;
}

function resetChoice(c: FormContext, expr: Node | undefined): 'explicit' | 'implicit' | 'unknown' {
	if (!expr) return 'implicit';
	const hit = { explicit: false, implicit: FUNCTIONS.has(expr.type) && returnsNothing(expr) };
	const queue = [expr];
	for (const node of worklist(queue)) {
		walk(node, (n) => {
			if (n.type === 'Identifier') {
				const decl = declaration(c, c.scope.resolved.get(n));
				if (decl) queue.push(decl);
			} else if (n.type === 'Property' && nameOf(kid(n, 'key')) === 'reset') hit.explicit = true;
			else if (n.type === 'CallExpression') {
				const callee = nameOf(kid(n, 'callee')) ?? '';
				const args = kids(n, 'arguments');
				if (callee === 'update' && (!args[0] || args[0].type === 'ObjectExpression'))
					hit.implicit = true;
			}
		});
	}
	return hit.explicit ? 'explicit' : hit.implicit ? 'implicit' : 'unknown';
}

export function formReset(c: FormContext, form: Node) {
	const use = kids(form, 'attributes').find(
		(a) => a.type === 'UseDirective' && str(a, 'name') === 'enhance'
	);
	if (!use) return;
	const snippets = new Map<string, Node>();
	walk(c.root, (n) => {
		const id = n.type === 'SnippetBlock' ? kid(n, 'expression') : undefined;
		if (id) snippets.set(str(id, 'name') ?? '', n);
	});
	const found = { stateful: false };
	const seen = new Set<Node>();
	const scan = (root: Node) => {
		walk(root, (n) => {
			if (n !== form && (n.type === 'RegularElement' || n.type === 'Component'))
				found.stateful ||= stateControl(n);
			const call = n.type === 'RenderTag' ? kid(n, 'expression') : undefined;
			const snippet = call && snippets.get(nameOf(kid(call, 'callee')) ?? '');
			if (snippet && !seen.has(snippet)) {
				seen.add(snippet);
				scan(snippet);
			}
		});
	};
	scan(form);
	const local = [...c.scope.declared.values()].find(
		(v) => v.name === 'enhance' && v.scope.kind === 'module'
	);
	const handler = kid(use, 'expression') ?? declaration(c, local);
	if (!found.stateful || resetChoice(c, handler) !== 'implicit') return;
	c.report(
		'no-implicit-form-reset',
		use,
		"This form's controls hold state (bind: or value={…}), and the enhance handler falls back to SvelteKit's reset on success: it blanks them and the next save writes the blanks. Say `update({ reset: false })`; a create form that should clear says `update({ reset: true })`."
	);
}
