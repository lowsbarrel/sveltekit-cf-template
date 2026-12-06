import { createAuthClient } from 'better-auth/svelte';
import { magicLinkClient, organizationClient, twoFactorClient } from 'better-auth/client/plugins';
import { passkeyClient } from '@better-auth/passkey/client';

export const authClient = createAuthClient({
	plugins: [organizationClient(), magicLinkClient(), twoFactorClient(), passkeyClient()]
});

export const captchaHeaders = (token: string) =>
	token ? { headers: { 'x-captcha-response': token } } : undefined;
