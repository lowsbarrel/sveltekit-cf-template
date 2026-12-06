import { log } from '@template/errors/log';
import { betterAuth } from 'better-auth';
import { APIError } from 'better-auth/api';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { sveltekitCookies } from 'better-auth/svelte-kit';
import { captcha, haveIBeenPwned, magicLink, twoFactor } from 'better-auth/plugins';
import { createAccessControl } from 'better-auth/plugins/access';
import { organization } from 'better-auth/plugins/organization';
import { passkey } from '@better-auth/passkey';
import { and, count, eq, gt } from 'drizzle-orm';
import * as m from '#lib/paraglide/messages.js';
import { baseLocale, isLocale } from '#lib/paraglide/runtime.js';
import { SITE } from '#lib/site.js';
import { ROLE_GRANTS, STATEMENTS } from '@template/core/organizations/domain';
import type { AccountPorts } from '@template/core/accounts/ports';
import { eraseUserData, ownsEntitledOrg } from '@template/core/accounts/service';
import type { BillingPorts } from '@template/core/billing/ports';
import { planForOrg } from '@template/core/billing/service';
import type { Mailer } from '@template/core/mailers/ports';
import { authMethods } from '../auth-methods';
import type { Db } from '../db/client';
import * as schema from '../db/schema';
import type { RequestEvent } from '@sveltejs/kit';

interface AuthContext {
	baseURL: string;
	getRequestEvent?: () => RequestEvent | undefined;
	waitUntil?: (promise: Promise<unknown>) => void;
}

const ac = createAccessControl(STATEMENTS);

const roles = {
	member: ac.newRole(ROLE_GRANTS.member),
	admin: ac.newRole(ROLE_GRANTS.admin),
	owner: ac.newRole(ROLE_GRANTS.owner)
};

export function createAuth(
	env: Env,
	db: Db,
	{ mailer, accounts, billing }: { mailer: Mailer; accounts: AccountPorts; billing: BillingPorts },
	ctx: AuthContext
) {
	const { baseURL, waitUntil } = ctx;
	if (!env.BETTER_AUTH_SECRET) {
		throw new Error(
			'BETTER_AUTH_SECRET is not set - .dev.vars locally, `wrangler secret put` in production'
		);
	}

	const methods = authMethods(env);

	const localeFor = async (email: string): Promise<string | null> => {
		const [row] = await db
			.select({ locale: schema.user.locale })
			.from(schema.user)
			.where(eq(schema.user.email, email))
			.limit(1);
		return row?.locale ?? null;
	};

	if (!methods.email) {
		log.warn('auth_email_verification_disabled', {
			reason: 'no send_email binding and no EMAIL_DEBUG - password signups are unverified'
		});
	}

	return betterAuth({
		database: drizzleAdapter(db, { provider: 'pg', schema }),
		secret: env.BETTER_AUTH_SECRET,
		baseURL,
		rateLimit: {
			enabled: true,
			storage: 'database',
			customRules: {
				'/sign-in/magic-link': { window: 60, max: 3 },
				'/request-password-reset': { window: 60, max: 3 },
				'/sign-up/email': { window: 60, max: 3 },
				'/send-verification-email': { window: 60, max: 3 },
				'/organization/invite-member': { window: 60, max: 5 },
				'/change-email': { window: 60, max: 3 },
				'/delete-user': { window: 60, max: 3 },
				'/two-factor/verify-totp': { window: 60, max: 10 },
				'/two-factor/verify-backup-code': { window: 60, max: 10 }
			}
		},
		advanced: {
			ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] },
			...(waitUntil ? { backgroundTasks: { handler: waitUntil } } : {})
		},
		emailAndPassword: {
			enabled: true,
			requireEmailVerification: methods.email,
			sendResetPassword: async ({ user, url }) => {
				await mailer.sendResetPassword({
					to: user.email,
					url,
					locale: await localeFor(user.email)
				});
			}
		},
		emailVerification: {
			sendOnSignUp: true,
			autoSignInAfterVerification: true,
			expiresIn: 60 * 60,
			sendVerificationEmail: async ({ user, url }) => {
				await mailer.sendVerifyEmail({ to: user.email, url, locale: await localeFor(user.email) });
			}
		},
		socialProviders: methods.google
			? {
					google: {
						clientId: env.GOOGLE_CLIENT_ID,
						clientSecret: env.GOOGLE_CLIENT_SECRET
					}
				}
			: {},
		account: {
			accountLinking: {
				enabled: true,
				trustedProviders: ['google']
			}
		},
		user: {
			additionalFields: {
				locale: { type: 'string', required: false, input: false },
				onboardedAt: { type: 'date', required: false, input: false }
			},
			changeEmail: {
				enabled: true,
				sendChangeEmailVerification: async ({
					user,
					newEmail,
					url
				}: {
					user: { email: string };
					newEmail: string;
					url: string;
				}) => {
					await mailer.sendChangeEmail({
						to: user.email,
						newEmail,
						url,
						locale: await localeFor(user.email)
					});
				}
			},
			deleteUser: {
				enabled: true,
				sendDeleteAccountVerification: async ({
					user,
					url
				}: {
					user: { email: string };
					url: string;
				}) => {
					await mailer.sendDeleteAccount({
						to: user.email,
						url,
						locale: await localeFor(user.email)
					});
				},
				beforeDelete: async (account) => {
					if (await ownsEntitledOrg(accounts, account)) {
						throw new APIError('BAD_REQUEST', {
							message: 'Cancel your subscription before deleting your account.'
						});
					}
				},
				afterDelete: async (account) => {
					await eraseUserData(accounts, account.id);
				}
			}
		},
		databaseHooks: {
			user: {
				create: {
					before: (userData) => {
						let cookie: string | undefined;
						try {
							cookie = ctx.getRequestEvent?.()?.cookies.get('PARAGLIDE_LOCALE');
						} catch {
							// getRequestEvent throws outside a request (tests, workflows).
						}
						return Promise.resolve({
							data: { ...userData, locale: isLocale(cookie) ? cookie : baseLocale }
						});
					},
					after: async (created) => {
						const orgId = crypto.randomUUID();
						const label = created.name.trim() || (created.email.split('@')[0] ?? created.email);
						await db.transaction(async (tx) => {
							await tx.insert(schema.organization).values({
								id: orgId,
								name: `${label}'s workspace`,
								slug: `w-${created.id}`
							});
							await tx.insert(schema.member).values({
								id: crypto.randomUUID(),
								organizationId: orgId,
								userId: created.id,
								role: 'owner'
							});
						});
						const welcome = mailer.sendWelcome({
							to: created.email,
							name: label,
							url: `${baseURL}/app`,
							locale: await localeFor(created.email)
						});
						if (waitUntil) waitUntil(welcome);
						else
							void welcome.catch((error: unknown) => {
								log.warn('email_welcome_failed', { error });
							});
					}
				},
				update: {
					before: (data) => {
						const { image } = data;
						const r2 = env.R2_PUBLIC_URL ?? '';
						const allowed =
							!image ||
							(URL.canParse(image) &&
								URL.canParse(r2) &&
								new URL(image).origin === new URL(r2).origin);
						if (allowed) return Promise.resolve({ data });
						const sanitized = { ...data, image: undefined };
						if (Object.values(sanitized).every((value) => value === undefined)) {
							return Promise.reject(new APIError('BAD_REQUEST', { message: 'Invalid image URL' }));
						}
						return Promise.resolve({ data: sanitized });
					}
				}
			},
			session: {
				create: {
					before: async (session) => {
						const [first] = await db
							.select()
							.from(schema.member)
							.where(eq(schema.member.userId, session.userId))
							.limit(1);
						return { data: { ...session, activeOrganizationId: first?.organizationId ?? null } };
					}
				}
			}
		},
		plugins: [
			organization({
				ac,
				roles,
				invitationExpiresIn: 60 * 60 * 24 * 7,
				sendInvitationEmail: async (data) => {
					const url = `${baseURL}/accept-invitation/${data.id}`;
					await mailer.sendInvitation({
						to: data.email,
						organization: data.organization.name,
						inviter: data.inviter.user.name,
						url,
						locale: await localeFor(data.email)
					});
				},
				organizationHooks: {
					beforeCreateInvitation: async (data) => {
						const orgId = data.invitation.organizationId;
						// ponytail: better-auth inserts the invitation after this hook, so concurrent invites can overshoot maxMembers by the number of simultaneous requests; upgrade = a DB constraint
						const [[members], [pending], plan] = await Promise.all([
							db
								.select({ n: count() })
								.from(schema.member)
								.where(eq(schema.member.organizationId, orgId)),
							db
								.select({ n: count() })
								.from(schema.invitation)
								.where(
									and(
										eq(schema.invitation.organizationId, orgId),
										eq(schema.invitation.status, 'pending'),
										gt(schema.invitation.expiresAt, new Date())
									)
								),
							planForOrg(billing, orgId)
						]);
						const limit = plan.limits.maxMembers;
						const used = (members?.n ?? 0) + (pending?.n ?? 0);
						if (limit !== null && used >= limit) {
							throw new APIError('FORBIDDEN', {
								message: m.team_invite_limit_reached({ count: limit })
							});
						}
					}
				}
			}),
			magicLink({
				expiresIn: 60 * 15,
				sendMagicLink: async ({ email, url }) => {
					await mailer.sendMagicLink({ to: email, url, locale: await localeFor(email) });
				}
			}),
			twoFactor({ issuer: SITE.name }),
			passkey({ rpID: new URL(baseURL).hostname, rpName: SITE.name, origin: baseURL }),
			haveIBeenPwned({
				customPasswordCompromisedMessage:
					'This password has appeared in a known data breach. Please choose a different one.'
			}),
			...(env.TURNSTILE_SECRET_KEY
				? [captcha({ provider: 'cloudflare-turnstile', secretKey: env.TURNSTILE_SECRET_KEY })]
				: []),
			sveltekitCookies((() => ctx.getRequestEvent?.()) as () => RequestEvent)
		]
	});
}

export type Auth = ReturnType<typeof createAuth>;
