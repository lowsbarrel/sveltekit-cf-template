<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { authClient } from '#lib/auth-client.js';
	import Seo from '#lib/components/seo/Seo.svelte';
	import Button from '@template/ui/components/ui/Button.svelte';
	import Input from '@template/ui/components/ui/Input.svelte';
	import Label from '@template/ui/components/ui/Label.svelte';
	import { safeNext } from '#lib/utils/redirect.js';
	import * as m from '#lib/paraglide/messages.js';

	const next = $derived(safeNext(page.url.searchParams.get('next')));

	let code = $state('');
	let useBackup = $state(false);
	let busy = $state(false);
	let error = $state('');

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		error = '';
		busy = true;
		const res = useBackup
			? await authClient.twoFactor.verifyBackupCode({ code: code.trim() })
			: await authClient.twoFactor.verifyTotp({ code: code.trim() });
		busy = false;
		if (res.error) {
			error = res.error.message ?? m.error_generic();
			return;
		}
		await goto(next, { refreshAll: true });
	}
</script>

<Seo title={m.twofa_title()} noindex />

<div class="space-y-6">
	<div class="space-y-1">
		<h1 class="text-2xl font-semibold">{m.twofa_title()}</h1>
		<p class="text-sm text-muted-foreground">
			{useBackup ? m.twofa_backup_desc() : m.twofa_desc()}
		</p>
	</div>

	<form onsubmit={submit} class="space-y-4">
		<div>
			<Label for="twofa-code" class="mb-1.5 block">
				{useBackup ? m.twofa_backup_label() : m.twofa_code_label()}
			</Label>
			<Input
				id="twofa-code"
				bind:value={code}
				inputmode={useBackup ? 'text' : 'numeric'}
				autocomplete="one-time-code"
				required
				class="tracking-widest"
			/>
		</div>

		{#if error}
			<p role="alert" class="text-sm text-destructive">{error}</p>
		{/if}

		<Button type="submit" class="w-full" disabled={busy}>
			{m.twofa_verify()}
		</Button>
	</form>

	<Button
		type="button"
		variant="link"
		size="inline"
		class="underline"
		onclick={() => {
			useBackup = !useBackup;
			code = '';
			error = '';
		}}
	>
		{useBackup ? m.twofa_use_totp() : m.twofa_use_backup()}
	</Button>
</div>
