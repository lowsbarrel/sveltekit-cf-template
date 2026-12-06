<script lang="ts">
	import { refreshAll } from '$app/navigation';
	import { authClient } from '#lib/auth-client.js';
	import { AVATAR_MAX_BYTES, isAllowedAvatar } from '@template/core/accounts/domain';
	import Avatar from '@template/ui/components/ui/Avatar.svelte';
	import Button from '@template/ui/components/ui/Button.svelte';
	import * as m from '#lib/paraglide/messages.js';

	let {
		user,
		uploadEnabled,
		size = 64
	}: {
		user: {
			name: string | null | undefined;
			email: string | null | undefined;
			image?: string | null | undefined;
		};
		uploadEnabled: boolean;
		size?: number;
	} = $props();

	let uploading = $state(false);
	let error = $state('');

	function pick() {
		const input = document.createElement('input');
		input.type = 'file';
		input.accept = 'image/png,image/jpeg,image/webp';
		input.onchange = onChange;
		input.click();
	}

	async function onChange(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;
		error = '';
		if (!isAllowedAvatar(file)) {
			error =
				file.size > AVATAR_MAX_BYTES ? m.profile_avatar_too_large() : m.profile_avatar_bad_type();
			input.value = '';
			return;
		}
		uploading = true;
		try {
			const targetRes = await fetch('/app/settings/avatar', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ contentType: file.type, size: file.size })
			});
			if (!targetRes.ok) throw new Error('target');
			const { uploadUrl } = (await targetRes.json()) as { uploadUrl: string };
			const put = await fetch(uploadUrl, {
				method: 'PUT',
				body: file,
				headers: { 'content-type': file.type }
			});
			if (!put.ok) throw new Error('put');
			const confirm = await fetch('/app/settings/avatar', { method: 'PUT' });
			if (!confirm.ok) throw new Error('confirm');
			await refreshAll();
		} catch {
			error = m.profile_avatar_failed();
		} finally {
			uploading = false;
			input.value = '';
		}
	}

	async function remove() {
		error = '';
		uploading = true;
		try {
			const res = await authClient.updateUser({ image: '' });
			if (res.error) throw new Error(res.error.message);
			await refreshAll();
		} catch {
			error = m.error_generic();
		} finally {
			uploading = false;
		}
	}
</script>

<div class="flex items-center gap-4">
	<Avatar name={user.name} email={user.email} image={user.image} {size} />
	<div class="space-y-1">
		<div class="flex items-center gap-2">
			<Button
				type="button"
				variant="outline"
				size="sm"
				disabled={!uploadEnabled || uploading}
				onclick={pick}
			>
				{uploading ? m.profile_avatar_uploading() : m.profile_avatar_upload()}
			</Button>
			{#if user.image}
				<Button type="button" variant="ghost" size="sm" disabled={uploading} onclick={remove}>
					{m.profile_avatar_remove()}
				</Button>
			{/if}
		</div>
		<p class="text-xs text-muted-foreground/70">
			{uploadEnabled ? m.profile_avatar_hint() : m.profile_avatar_unconfigured()}
		</p>
		{#if error}
			<p role="alert" class="text-xs text-destructive">{error}</p>
		{/if}
	</div>
</div>
