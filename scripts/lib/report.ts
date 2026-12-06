export interface Violation {
	file: string;
	line: number;
	msg: string;
}

export class AllowList {
	private hit = new Set<string>();
	readonly owner: string;
	readonly rule: string;
	readonly entries: Readonly<Record<string, string>>;
	constructor(owner: string, rule: string, entries: Readonly<Record<string, string>>) {
		this.owner = owner;
		this.rule = rule;
		this.entries = entries;
	}

	has(key: string): boolean {
		if (this.entries[key] === undefined) return false;
		this.hit.add(key);
		return true;
	}

	unused(): Violation[] {
		return Object.keys(this.entries)
			.filter((key) => !this.hit.has(key))
			.map((key) => ({
				file: this.owner,
				line: 0,
				msg: `allow-list entry "${key}" suppresses nothing - delete it`
			}));
	}
}

export const allowLists: AllowList[] = [];

export function allowList(
	owner: string,
	rule: string,
	entries: Readonly<Record<string, string>>
): AllowList {
	const list = new AllowList(owner, rule, entries);
	allowLists.push(list);
	return list;
}

export function print(name: string, violations: readonly Violation[], ok: string): void {
	if (violations.length === 0) {
		console.log(`${name} - ${ok}`);
		return;
	}
	console.error(`${name} - ${violations.length} violations:\n`);
	for (const { file, line, msg } of violations)
		console.error(`  ${line > 0 ? `${file}:${line}` : file}: ${msg}`);
	process.exit(1);
}
