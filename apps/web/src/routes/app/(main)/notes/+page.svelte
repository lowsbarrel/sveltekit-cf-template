<script lang="ts">
	import { Trash2 } from '@lucide/svelte';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Seo from '#lib/components/seo/Seo.svelte';
	import Button from '@template/ui/components/ui/Button.svelte';
	import Textarea from '@template/ui/components/ui/Textarea.svelte';
	import * as m from '#lib/paraglide/messages.js';
	import CreateForm from '../CreateForm.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<Seo title={m.notes_title()} noindex />

<main class="mx-auto max-w-xl space-y-8 p-4 sm:p-8">
	<header class="space-y-2">
		<a href={resolve('app')} class="text-sm text-link underline hover:text-link/80"
			>{m.notes_back_to_app()}</a
		>

		<h1 class="text-2xl font-semibold">{m.notes_title()}</h1>
		<p class="text-sm text-muted-foreground">{m.notes_tagline()}</p>
	</header>

	<CreateForm
		{form}
		action="?/create"
		label={m.note_title_label()}
		placeholder={m.note_title_placeholder()}
		submit={m.note_add()}
		class="space-y-2"
	>
		<Textarea
			name="body"
			aria-label={m.note_body_label()}
			placeholder={m.note_body_placeholder()}
			rows={3}
		/>
	</CreateForm>

	<ul class="divide-y divide-border">
		{#each data.notes as note (note.id)}
			<li class="flex items-start justify-between gap-3 py-3">
				<div class="min-w-0 space-y-1">
					<p class="font-medium">{note.title}</p>
					{#if note.body}
						<p class="text-sm wrap-break-word whitespace-pre-wrap text-muted-foreground">
							{note.body}
						</p>
					{/if}
				</div>
				<form
					method="POST"
					action="?/delete"
					use:enhance={() =>
						({ update }) =>
							update({ reset: false })}
				>
					<input type="hidden" name="id" value={note.id} />
					<Button
						type="submit"
						variant="destructive-ghost"
						size="icon-sm"
						aria-label={m.note_delete()}
					>
						<Trash2 class="h-4 w-4" />
					</Button>
				</form>
			</li>
		{:else}
			<li class="py-2 text-sm text-muted-foreground">{m.notes_empty()}</li>
		{/each}
	</ul>
</main>
