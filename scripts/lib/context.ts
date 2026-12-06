import { index, ROOT, type Files } from './files';
import type { Violation } from './report';

export interface Ctx {
	root: string;
	files: Files;
}

export type Rule = (ctx: Ctx) => Violation[];

export function context(root = ROOT): Ctx {
	return { root, files: index(root) };
}
