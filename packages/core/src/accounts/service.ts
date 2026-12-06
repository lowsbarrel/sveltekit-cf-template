import { AppError } from '@template/errors/app-error';
import { log } from '@template/errors/log';
import { parse } from '@template/errors/parse';
import { planForOrg } from '../billing/service';
import type { Actor } from '../organizations/domain';
import { assertUploadWithin } from '../storage/domain';
import type { FileStore } from '../storage/ports';
import {
	AVATAR_POLICY,
	ERASURES_PREFIX,
	avatarKey,
	erasedUserId,
	erasureKey,
	type UserPasskey,
	type UserSession
} from './domain';
import type { AccountPorts } from './ports';
import {
	avatarUploadInput,
	passkeyInput,
	revokeOtherSessionsInput,
	revokeSessionInput
} from './validation';

export const uploadEnabled = (ports: AccountPorts): boolean => Boolean(ports.files?.publicUrl);

function uploads(ports: AccountPorts): { files: FileStore; base: string } {
	const { files } = ports;
	if (!files?.publicUrl) throw new AppError('invalid', 'Image upload is not configured');
	return { files, base: files.publicUrl };
}

export async function avatarUploadTarget(
	ports: AccountPorts,
	actor: Actor,
	input: unknown
): Promise<{ uploadUrl: string }> {
	const file = parse(avatarUploadInput, input);
	const { files } = uploads(ports);
	assertUploadWithin(file, AVATAR_POLICY);
	const uploadUrl = await files.presignUpload(avatarKey(actor.id), {
		contentType: file.contentType,
		contentLength: file.size,
		expiresIn: 300
	});
	return { uploadUrl };
}

export async function confirmAvatarUpload(
	ports: AccountPorts,
	actor: Actor
): Promise<{ image: string }> {
	const { files, base } = uploads(ports);
	const key = avatarKey(actor.id);
	const meta = await files.head(key);
	if (!meta) throw new AppError('invalid', 'No uploaded image found');
	try {
		assertUploadWithin(meta, AVATAR_POLICY);
	} catch (e) {
		await files.delete(key);
		throw e;
	}
	const image = `${base}/${key}?v=${meta.etag ?? meta.size}`;
	if (!(await ports.accounts.setImage(actor.id, image))) {
		throw new AppError('not_found', 'User not found');
	}
	return { image };
}

export async function eraseUserData(ports: AccountPorts, userId: string): Promise<void> {
	if (!ports.files) return;
	try {
		await ports.files.put(
			erasureKey(userId),
			JSON.stringify({ userId, erasedAt: new Date().toISOString() }),
			{ contentType: 'application/json' }
		);
	} catch (e) {
		log.error('erasure_tombstone_failed', { userId, error: e });
	}
	try {
		await ports.files.delete(avatarKey(userId));
	} catch (e) {
		log.error('erasure_avatar_failed', { userId, error: e });
	}
}

// A restored backup can predate erasures; the R2 tombstones are the record of who must stay gone.
export async function replayErasures(
	ports: AccountPorts
): Promise<{ tombstones: number; deleted: number }> {
	if (!ports.files) throw new AppError('internal', 'R2 is not configured');
	const ids = (await ports.files.list(ERASURES_PREFIX)).flatMap((key) => erasedUserId(key) ?? []);
	let deleted = 0;
	for (const id of ids) {
		if (await ports.accounts.deleteUser(id)) deleted += 1;
		await ports.files.delete(avatarKey(id));
	}
	return { tombstones: ids.length, deleted };
}

export const emailForUser = (ports: AccountPorts, userId: string): Promise<string | null> =>
	ports.accounts.emailFor(userId);

export async function completeOnboarding(
	ports: AccountPorts,
	actor: Actor
): Promise<{ onboardedAt: Date }> {
	const onboardedAt = new Date();
	if (!(await ports.accounts.completeOnboarding(actor.id, onboardedAt))) {
		throw new AppError('not_found', 'User not found');
	}
	return { onboardedAt };
}

export const hasPasswordCredential = (ports: AccountPorts, actor: Actor): Promise<boolean> =>
	ports.accounts.hasPassword(actor.id);

export const listUserSessions = (ports: AccountPorts, actor: Actor): Promise<UserSession[]> =>
	ports.accounts.listSessions(actor.id, new Date());

export async function revokeSession(
	ports: AccountPorts,
	actor: Actor,
	input: unknown
): Promise<void> {
	const { id, currentSessionId } = parse(revokeSessionInput, input);
	if (id === currentSessionId) throw new AppError('invalid', 'Cannot revoke the current session');
	if (!(await ports.accounts.revokeSession(actor.id, id))) {
		throw new AppError('not_found', 'Session not found');
	}
}

export async function revokeOtherSessions(
	ports: AccountPorts,
	actor: Actor,
	input: unknown
): Promise<void> {
	const { currentSessionId } = parse(revokeOtherSessionsInput, input);
	await ports.accounts.revokeOtherSessions(actor.id, currentSessionId);
}

export async function ownsEntitledOrg(ports: AccountPorts, actor: Actor): Promise<boolean> {
	const owned = await ports.accounts.ownedOrganizationIds(actor.id);
	const plans = await Promise.all(owned.map((id) => planForOrg(ports.billing, id)));
	return plans.some((plan) => plan.paid);
}

export const listUserPasskeys = (ports: AccountPorts, actor: Actor): Promise<UserPasskey[]> =>
	ports.accounts.listPasskeys(actor.id);

export async function deletePasskey(
	ports: AccountPorts,
	actor: Actor,
	input: unknown
): Promise<void> {
	const { id } = parse(passkeyInput, input);
	if (!(await ports.accounts.deletePasskey(actor.id, id))) {
		throw new AppError('not_found', 'Passkey not found');
	}
}
