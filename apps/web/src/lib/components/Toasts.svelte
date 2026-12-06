<script lang="ts">
	import { X } from '@lucide/svelte';
	import { goto } from '$app/navigation';
	import Button from '@template/ui/components/ui/Button.svelte';
	import { dismissToast, toasts } from '#lib/toasts.svelte.js';
	import { safeNext } from '#lib/utils/redirect.js';
	import * as m from '#lib/paraglide/messages.js';

	async function open(id: number, href: string | null) {
		dismissToast(id);
		if (href) await goto(safeNext(href));
	}
</script>

<div
	class="fixed right-4 bottom-4 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2"
	aria-live="polite"
>
	{#each toasts.items as t (t.id)}
		<div
			role={t.tone === 'error' ? 'alert' : 'status'}
			class="flex items-start gap-2 rounded-lg border p-3 shadow-lg {t.tone === 'error'
				? 'border-destructive/40 bg-card'
				: 'border-border bg-card'}"
		>
			{#if t.href}
				<Button
					type="button"
					variant="item"
					size="inline"
					class="flex-1 justify-start whitespace-normal text-foreground hover:bg-transparent"
					onclick={() => open(t.id, t.href)}
				>
					{t.text}
				</Button>
			{:else}
				<p class="flex-1 text-sm {t.tone === 'error' ? 'text-destructive' : 'text-foreground'}">
					{t.text}
				</p>
			{/if}
			<Button
				type="button"
				variant={t.tone === 'error' ? 'destructive-ghost' : 'ghost'}
				size="icon-sm"
				class="shrink-0 {t.tone === 'error' ? 'text-destructive' : ''}"
				aria-label={m.notifications_dismiss()}
				onclick={() => dismissToast(t.id)}
			>
				<X class="h-4 w-4" />
			</Button>
		</div>
	{/each}
</div>
