<script lang="ts">
	import { Bell } from '@lucide/svelte';
	import { goto } from '$app/navigation';
	import Button from '@template/ui/components/ui/Button.svelte';
	import Popover from '@template/ui/components/ui/Popover.svelte';
	import {
		markAllRead,
		markRead,
		notifications,
		renderNotification
	} from '#lib/notifications.svelte.js';
	import type { Notif } from '@template/core/notifications/domain';
	import { safeNext } from '#lib/utils/redirect.js';
	import * as m from '#lib/paraglide/messages.js';

	let open = $state(false);

	async function openItem(n: Notif) {
		open = false;
		if (!n.readAt) await markRead(n.id);
		if (n.href) await goto(safeNext(n.href));
	}
</script>

<Popover
	bind:open
	label={m.notifications_title()}
	triggerClass="relative rounded-full"
	class="w-80 max-w-[calc(100vw-1rem)]"
>
	{#snippet trigger()}
		<Bell class="h-5 w-5" />
		{#if notifications.unread > 0}
			<span
				class="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-medium text-white"
			>
				{notifications.unread > 9 ? '9+' : notifications.unread}
			</span>
		{/if}
	{/snippet}
	<div class="flex items-center justify-between border-b border-border px-4 py-2">
		<span class="text-sm font-medium text-foreground">{m.notifications_title()}</span>
		{#if notifications.unread > 0}
			<Button type="button" variant="link" size="inline" class="text-xs" onclick={markAllRead}>
				{m.notifications_mark_all_read()}
			</Button>
		{/if}
	</div>
	<ul class="max-h-96 divide-y divide-border overflow-y-auto">
		{#each notifications.items as n (n.id)}
			<li>
				<Button
					type="button"
					variant="item"
					onclick={() => openItem(n)}
					class="block h-auto py-3 whitespace-normal {n.readAt ? '' : 'bg-primary-500/5'}"
				>
					<span class="block text-sm text-foreground">{renderNotification(n)}</span>
					<time class="text-xs text-muted-foreground/70"
						>{new Date(n.createdAt).toLocaleString()}</time
					>
				</Button>
			</li>
		{:else}
			<li class="px-4 py-6 text-center text-sm text-muted-foreground">
				{m.notifications_empty()}
			</li>
		{/each}
	</ul>
</Popover>
