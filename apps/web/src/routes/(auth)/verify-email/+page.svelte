<script lang="ts">
	import { authClient } from '#lib/auth-client.js';
	import * as m from '#lib/paraglide/messages.js';
	import EmailRequest from '../EmailRequest.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<EmailRequest
	title={m.verify_email_title()}
	sentMessage={m.verify_email_resent()}
	submitLabel={m.verify_email_resend()}
	send={(email) => authClient.sendVerificationEmail({ email, callbackURL: '/verify-email' })}
>
	<p class="text-sm {data.failed ? 'text-destructive' : 'text-muted-foreground'}">
		{data.failed ? m.verify_email_invalid() : m.verify_email_pending()}
	</p>
</EmailRequest>
