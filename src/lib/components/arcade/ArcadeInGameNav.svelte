<script lang="ts">
	import { ArrowLeft, ArrowRightLeft } from '@lucide/svelte';
	import { getOtherPlayableGames } from '$lib/config/arcadeGames';

	let { currentGameId }: { currentGameId: string } = $props();

	const otherGames = $derived(getOtherPlayableGames(currentGameId));
</script>

<nav
	aria-label="Arcade game navigation"
	class="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border-2 border-b-4 border-slate-200 bg-card px-3 py-2 sm:px-4 dark:border-[#2B434E]"
>
	<a
		href="/arcade"
		class="inline-flex h-9 items-center gap-1.5 rounded-xl border-2 border-b-[3px] border-slate-200 bg-white px-3 text-xs font-extrabold tracking-wide text-slate-700 uppercase no-underline transition-all hover:border-[#CE82FF] hover:bg-[#F3E8FF]/60 hover:text-[#8930C9] active:translate-y-0.5 active:border-b-2 dark:border-[#2B434E] dark:bg-[#131F24] dark:text-slate-200 dark:hover:border-[#CE82FF]/60 dark:hover:text-[#DDA6FF]"
	>
		<ArrowLeft class="size-3.5" strokeWidth={2.75} /> Back to Arcade
	</a>

	{#if otherGames.length > 0}
		<div class="flex flex-wrap items-center gap-2">
			<span class="hidden text-[0.68rem] font-extrabold tracking-wider text-muted-foreground uppercase sm:inline">
				Quick Switch:
			</span>
			{#each otherGames as game (game.id)}
				<a
					href={game.href}
					style={`--pill-accent: ${game.accentColor}; --pill-accent-dark: ${game.accentDarkColor};`}
					class="inline-flex h-9 items-center gap-1.5 rounded-xl border-2 border-b-[3px] border-[var(--pill-accent-dark)] bg-[var(--pill-accent)] px-3 text-xs font-extrabold tracking-wide text-white uppercase no-underline transition-all hover:brightness-95 active:translate-y-0.5 active:border-b-2"
				>
					<ArrowRightLeft class="size-3.5" strokeWidth={2.5} />
					<span aria-hidden="true">{game.emoji}</span>
					<span>{game.title}</span>
				</a>
			{/each}
		</div>
	{/if}
</nav>
