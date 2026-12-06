import { describe, expect, it } from 'vitest';
import { can, isOpen, type Invitation } from './domain';

describe('can', () => {
	it('grants by role and denies unknown roles', () => {
		expect(can('owner', { organization: ['delete'] })).toBe(true);
		expect(can('admin', { organization: ['update'] })).toBe(true);
		expect(can('admin', { organization: ['delete'] })).toBe(false);
		expect(can('member', { organization: ['update'] })).toBe(false);
		expect(can('member', { todo: ['create'] })).toBe(true);
		expect(can('member', { todo: ['delete'] })).toBe(false);
		expect(can('made-up-role', { todo: ['create'] })).toBe(false);
		expect(can('constructor', { todo: ['create'] })).toBe(false);
	});

	it('requires every requested action and at least one', () => {
		expect(can('admin', { billing: ['read', 'manage'], invitation: ['create'] })).toBe(true);
		expect(can('member', { billing: ['read', 'manage'] })).toBe(false);
		expect(can('member', { billing: ['read'], note: ['delete'] })).toBe(false);
		expect(can('owner', {})).toBe(false);
		expect(can('owner', { note: [] })).toBe(false);
	});
});

describe('isOpen', () => {
	const now = new Date('2026-01-01T00:00:00Z');
	const invitation: Invitation = {
		id: 'i',
		orgId: 'o',
		email: 'a@example.com',
		role: 'member',
		status: 'pending',
		expiresAt: new Date('2026-01-02T00:00:00Z'),
		orgName: 'Acme',
		inviterName: 'Ann'
	};

	it('is open only while pending and unexpired', () => {
		expect(isOpen(invitation, now)).toBe(true);
		expect(isOpen({ ...invitation, status: 'accepted' }, now)).toBe(false);
		expect(isOpen({ ...invitation, expiresAt: new Date('2025-12-31T00:00:00Z') }, now)).toBe(false);
	});
});
