<script lang="ts">
	import { resolve } from '$app/paths';
	import Seo from '#lib/components/seo/Seo.svelte';
	import Button from '@template/ui/components/ui/Button.svelte';
	import * as m from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let selected = $state<string | null>(null);
	const visible = $derived(
		selected ? data.posts.filter((post) => post.category === selected) : data.posts
	);

	function formatDate(iso: string) {
		return new Date(iso).toLocaleDateString(undefined, {
			year: 'numeric',
			month: 'long',
			day: 'numeric'
		});
	}
</script>

<Seo title={m.blog_title()} description={m.blog_meta_description()} />

<section class="mx-auto max-w-3xl px-6 py-16 sm:py-20">
	<h1 class="text-3xl font-semibold tracking-tight sm:text-4xl">{m.blog_title()}</h1>
	<p class="mt-4 text-muted-foreground">{m.blog_subtitle()}</p>

	{#if data.categories.length > 0}
		<div class="mt-8 flex flex-wrap gap-2">
			<Button
				type="button"
				size="sm"
				variant={selected === null ? 'default' : 'secondary'}
				aria-pressed={selected === null}
				class="rounded-full"
				onclick={() => (selected = null)}
			>
				{m.blog_all_categories()}
			</Button>
			{#each data.categories as cat (cat)}
				<Button
					type="button"
					size="sm"
					variant={selected === cat ? 'default' : 'secondary'}
					aria-pressed={selected === cat}
					class="rounded-full"
					onclick={() => (selected = cat)}
				>
					{cat}
				</Button>
			{/each}
		</div>
	{/if}

	{#if visible.length === 0}
		<p class="mt-12 text-muted-foreground">{m.blog_empty()}</p>
	{:else}
		<ul class="mt-12 space-y-10">
			{#each visible as post (post.slug)}
				<li>
					<article class="space-y-2">
						<a href={resolve(`blog/${post.slug}`)} class="group block">
							<h2 class="text-xl font-semibold group-hover:text-link/80">{post.title}</h2>
						</a>
						<div class="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
							<time datetime={post.date}>{formatDate(post.date)}</time>
							{#if post.author}<span>· {post.author}</span>{/if}
							{#if post.category}
								<span class="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
									{post.category}
								</span>
							{/if}
						</div>
						<p class="text-muted-foreground">{post.description}</p>
						<a
							href={resolve(`blog/${post.slug}`)}
							class="inline-block text-sm font-medium text-link hover:text-link/80"
						>
							{m.blog_read_more()} →
						</a>
					</article>
				</li>
			{/each}
		</ul>
	{/if}
</section>
