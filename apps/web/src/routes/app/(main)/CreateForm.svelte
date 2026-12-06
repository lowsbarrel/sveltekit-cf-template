<script lang="ts">
	import type { Snippet } from 'svelte';
	import { enhance } from '$app/forms';
	import Button from '@template/ui/components/ui/Button.svelte';
	import Input from '@template/ui/components/ui/Input.svelte';

	let {
		form,
		action,
		label,
		placeholder,
		submit,
		class: className,
		fieldClass,
		children
	}: {
		form: { code?: string; message?: string; fields?: Record<string, string> } | null | undefined;
		action: string;
		label: string;
		placeholder: string;
		submit: string;
		class: string;
		fieldClass?: string;
		children?: Snippet;
	} = $props();
	const failure = $derived(form && 'code' in form ? form : null);
	const titleError = $derived(failure?.fields?.['title']);
	const message = $derived(form && !failure && 'message' in form ? form.message : null);
	let submitting = $state(false);
</script>

<form
	method="POST"
	{action}
	use:enhance={() => {
		submitting = true;
		return async ({ update }) => {
			await update({ reset: true });
			submitting = false;
		};
	}}
	class={className}
>
	<div class={fieldClass}>
		<Input
			name="title"
			aria-label={label}
			{placeholder}
			aria-invalid={titleError ? 'true' : undefined}
		/>
		{#if titleError}
			<span class="mt-1 block text-sm text-destructive">{titleError}</span>
		{/if}
	</div>
	{@render children?.()}
	<Button type="submit" disabled={submitting}>
		{submit}
	</Button>
</form>

{#if message}
	<p role="status" class="text-sm text-success">{message}</p>
{:else if failure && !titleError}
	<p role="alert" class="text-sm text-destructive">{failure.message}</p>
{/if}
