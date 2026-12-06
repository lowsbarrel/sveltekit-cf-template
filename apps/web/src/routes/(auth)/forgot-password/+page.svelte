<script lang="ts">
	import { authClient, captchaHeaders } from '#lib/auth-client.js';
	import * as m from '#lib/paraglide/messages.js';
	import EmailRequest from '../EmailRequest.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<EmailRequest
	title={m.forgot_password_title()}
	sentMessage={m.reset_link_sent()}
	submitLabel={m.send_reset_link()}
	siteKey={data.turnstileSiteKey}
	send={(email, captchaToken) =>
		authClient.requestPasswordReset(
			{ email, redirectTo: '/reset-password' },
			captchaHeaders(captchaToken)
		)}
>
	<p class="text-sm text-muted-foreground">{m.forgot_password_body()}</p>
</EmailRequest>
