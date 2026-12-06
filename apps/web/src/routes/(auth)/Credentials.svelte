<script lang="ts">
	import * as m from '#lib/paraglide/messages.js';
	import Field from './Field.svelte';

	let {
		email = $bindable(''),
		password = $bindable(''),
		isNew = false
	}: { email?: string; password?: string; isNew?: boolean } = $props();
</script>

<Field id="email" label={m.email()} type="email" autocomplete="email" bind:value={email} required />
<Field
	id="password"
	label={m.password()}
	type="password"
	autocomplete={isNew ? 'new-password' : 'current-password'}
	bind:value={password}
	required
	minlength={isNew ? 8 : undefined}
/>
