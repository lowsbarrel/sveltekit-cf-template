# Accounts, team and onboarding

The signed-in surface on top of [auth.md](../architecture/auth.md) and [multi-tenancy.md](../architecture/multi-tenancy.md): a settings area, avatars, team invites, an org switcher, and a first-run onboarding wizard. Auth mutations go through better-auth; only avatar presigning, onboarding, and the session/org reads are new services.

## The app shell

Every page under `/app` sits in a `(main)` route group whose layout renders the nav shell (dashboard, notes, team, billing), the account menu (avatar → settings, sign out), and the org switcher. `/app/onboarding` and the notification/realtime endpoints live **outside** the group, so the onboarding gate can redirect into it without the shell's own load fighting the redirect.

The group's `+layout.server.ts` does one membership read (`listUserOrgs`) that serves three jobs: the switcher list, the active org's name/role for the header, and **stale-active-org repair** (below).

### Active-org repair

`session.activeOrganizationId` is an optimistic hint. If it points at an org you're no longer in - e.g. an admin removed you while it was your active org - the shell re-points the session to an org you _do_ belong to and reloads, instead of throwing `forbidden` on every route. Without this, being removed from your active org would lock you out of the whole app, including the switcher and sign-out that would let you recover.

## Settings (`/app/settings`)

A tabbed area; each tab is a thin route adapter over a better-auth endpoint or a small account service.

- **Profile** - display name and avatar.
- **Account** - change email (re-verified to the current address) and change password. The password form is hidden for Google-only accounts (no credential to change; detected by `hasPasswordCredential`).
- **Security** - two-factor authentication and passkeys (below).
- **Sessions** - lists your live sessions and revokes them. Revocation is a server-side row delete (better-auth resolves the session from the database each request), so no session **token** is ever sent to the browser - the UI acts on a session id. Expired rows are filtered out, and the current session can't revoke itself (use "sign out other sessions").
- **Danger zone** - account deletion (below).

## Two-factor and passkeys

Both are better-auth plugins wired in `auth.ts`, managed from Settings → Security.

- **2FA (TOTP)** - the `twoFactor` plugin. Enabling requires the account password (so it's offered only to password accounts), returns a TOTP secret + one-time backup codes, and is confirmed by entering a code. At sign-in, `signIn.email` then returns a `twoFactorRedirect` instead of a session; the login page sends the user to `/2fa` to enter a TOTP or backup code. The verify endpoints are rate limited, and the plugin has its own failed-attempt lockout.
- **Passkeys** - the `@better-auth/passkey` plugin (WebAuthn). Register one from Settings → Security (the browser's biometric/PIN prompt); the login page has a "Sign in with a passkey" button. Passkeys work for any account, including Google-only ones with no password, and are the recommended second factor there. The passkey list/delete is a server read + delete scoped to the owner, like sessions.

## Avatars

`user.image` holds the avatar. It comes from Google on OAuth sign-in, or from an upload; with neither, the `Avatar` component renders deterministic initials.

Uploads use the presigned-R2 pattern (`packages/core/src/storage`, the `FileStore` port implemented by `apps/web/src/lib/server/adapters/r2-storage.ts`) in three steps: the browser `POST`s its file's type and size to `/app/settings/avatar`; the service validates them against the policy (`assertUploadWithin`) and returns a presigned `PUT` URL scoped to `avatars/<userId>` with the **content type and exact byte length signed into it**; the browser uploads the bytes **straight to R2**; then a `PUT` confirm step (`confirmAvatarUpload`) `HEAD`s the stored object, re-checks size/type, sets `user.image` **server-side** only if it passes, and deletes the object otherwise. Bytes never pass through the Worker, and the client never chooses the stored URL. Constraints (2 MB, PNG/JPG/WebP) live in `packages/core/src/accounts/domain.ts` and are enforced **server-side** at both the presign and confirm steps (the client pre-check is only for fast feedback); R2 rejects a mismatched `Content-Type` or a body of a different length at the edge, and the `HEAD` backstop re-checks size/type authoritatively after the upload ([cloudflare.md](../architecture/cloudflare.md)).

**Setup.** Upload is gated on `uploadEnabled` (the R2 secrets plus `R2_PUBLIC_URL`, a bucket custom domain or the r2.dev URL) and degrades to Google photo / initials until both are set. The bucket also needs a **CORS policy** allowing `PUT`/`GET` from your app origin, or the browser preflight fails. See the R2 block in `wrangler.jsonc`.

Two hardening notes. The signed `Content-Type` binds the _declared_ header, not the actual bytes (nothing sniffs magic bytes), so serve `R2_PUBLIC_URL` with `X-Content-Type-Options: nosniff` and keep it a **separate origin** from the app, so a mislabeled object can never be sniff-executed in the app's security context (SVG is already excluded from `AVATAR_TYPES`). And `confirmAvatarUpload` writes `user.image` directly through the accounts repository (like `completeOnboarding`); this is correct only while `session.cookieCache` stays disabled (its default) - if you enable it, `getSession` serves the cached user and the new avatar lags until the cache expires, so bust the session cache after any direct `user` write.

Avatar URLs are origin-checked too: better-auth's `user.update` hook drops any `image` that isn't from `R2_PUBLIC_URL` (an empty string still clears it, and social sign-in only sets it on create), so a teammate can't plant a tracking-pixel URL that `Avatar` renders for others.

## Team and invites

`/app/team` reads the roster (`listTeam` - any member may view) and drives mutations through better-auth's organization client: invite by email, change roles (member/admin), remove members, revoke pending invites, and leave. Authorization is the org plugin's, using the same `packages/core/src/organizations/domain.ts` vocabulary; the UI hides controls a role can't use, but that's courtesy - the server enforces it.

Seat accounting lives in the invite hook: it counts members plus unexpired pending invitations against the org's `maxMembers`, resolved through the shared `planForOrg`, so a lifetime purchase raises the cap just like a subscription. `listTeam` likewise hides expired invitations. Because better-auth inserts the invitation _after_ the hook runs, two simultaneous invites can briefly overshoot the cap - a known limit noted at the hook.

Invitations email the invitee via the `sendInvitationEmail` hook wired in `auth.ts` (rate limited like the other caller-addressed mails). The link lands on **`/accept-invitation/[id]`**, a public page that works signed-out: it shows who invited you to which org, and either prompts sign-in (carrying the accept URL through `?next=`, see below) or offers accept/reject. Accepting sets the joined org active and drops you in the app.

Leaving your active org, or being removed from it, is handled by active-org repair above.

### `?next=` redirect

`/login` and `/signup` honour a `?next=<path>` param so an invite link survives sign-in. `safeNext` (`#lib/utils/redirect.ts`) accepts only same-origin paths - it resolves the value against an opaque origin and rejects anything that escapes it (absolute URLs, `//host`, and the browser-folded `/\host` / tab tricks), so the param can't become an open redirect.

## Onboarding

First-run wizard at `/app/onboarding`: name your workspace, set profile + avatar, invite teammates, choose a plan. A user without `organization:update` on the active org (a member who joined by invitation) only gets profile then finish, with no plan cards unless they hold `billing:manage`. It's gated by `user.onboardedAt` (a server-only field - the `(main)` layout redirects here while it's null). The final step marks onboarding complete and, if a paid plan was chosen, hands off to Creem checkout; `completeOnboarding` runs first either way so the `/app` gate won't bounce the user back after checkout.

## Account deletion

Deletion is **email-confirmed** (`sendDeleteAccountVerification`): clicking "delete" sends a link, and the account is removed only when the link is opened. This works for every account type regardless of session freshness - without it, a password-less Google user whose session is older than `freshAge` can't delete at all. It's blocked upfront (and again in `beforeDelete`, via the shared `ownsEntitledOrg` / `planForOrg` resolver) while the user still owns an organization on a paid plan - an active subscription **or** a one-time lifetime purchase - so a paid plan isn't orphaned; cancel on the billing portal first. Like password reset, it needs email configured to work.

The `user` row is then hard-deleted and every personal table cascades with it (`session`, `account`, `passkey`, `two_factor`, `notification`, `todo`, `member`); `note.createdBy` is `set null`, so org-owned content survives with authorship pseudonymized. An `afterDelete` hook runs `eraseUserData`, which writes the tombstone to `erasures/<userId>.json` first and deletes the user's R2 objects (the avatar) after - each in its own guarded step, so a failed avatar delete can never skip the tombstone. The tombstone lives outside the database backup boundary so a restore can re-apply the erasure - the right-to-be-forgotten story across backups is in [backups.md](../architecture/backups.md).
