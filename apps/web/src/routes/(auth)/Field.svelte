<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';
	import Input from '@template/ui/components/ui/Input.svelte';
	import Label from '@template/ui/components/ui/Label.svelte';

	let {
		id,
		label,
		value = $bindable(),
		...rest
	}: HTMLInputAttributes & { id: string; label: string } = $props();
</script>

<div>
	<Label for={id} class="mb-1.5 block">{label}</Label>
	<Input {id} bind:value {...rest} />
</div>
