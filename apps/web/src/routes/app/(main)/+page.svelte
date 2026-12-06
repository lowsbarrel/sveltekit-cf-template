<script lang="ts">
	import { Check } from '@lucide/svelte';
	import { enhance } from '$app/forms';
	import Seo from '#lib/components/seo/Seo.svelte';
	import Button from '@template/ui/components/ui/Button.svelte';
	import * as m from '#lib/paraglide/messages.js';
	import CreateForm from './CreateForm.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<Seo title={m.app_title()} noindex />

<main class="mx-auto max-w-xl space-y-8 p-4 sm:p-8">
	<header class="space-y-2">
		<h1 class="text-2xl font-semibold">{m.app_title()}</h1>
		<p class="text-sm text-muted-foreground">{m.app_tagline()}</p>
	</header>

	<CreateForm
		{form}
		action="?/add"
		label={m.title_label()}
		placeholder={m.todo_placeholder()}
		submit={m.add()}
		class="flex items-start gap-2"
		fieldClass="flex-1"
	/>

	<ul class="divide-y divide-border">
		{#each data.todos as todo (todo.id)}
			<li class="flex items-center gap-3 py-2">
				<form method="POST" action="?/toggle" use:enhance>
					<input type="hidden" name="id" value={todo.id} />
					<input type="hidden" name="done" value={String(!todo.done)} />
					<Button
						type="submit"
						variant="outline"
						size="inline"
						aria-label={todo.done ? m.todo_mark_not_done() : m.todo_mark_done()}
						class="h-5 w-5 rounded text-link hover:border-primary-500 hover:bg-background"
					>
						{#if todo.done}
							<Check class="h-3.5 w-3.5" strokeWidth={3} />
						{/if}
					</Button>
				</form>
				<span class:line-through={todo.done}>{todo.title}</span>
			</li>
		{:else}
			<li class="py-2 text-sm text-muted-foreground">{m.nothing_yet()}</li>
		{/each}
	</ul>
</main>
