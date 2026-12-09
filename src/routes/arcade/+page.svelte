<script lang="ts">
	import {
		ArrowRight,
		CheckCircle2,
		Gamepad2,
		Keyboard,
		Lock,
		Sparkles,
		Swords,
		Trophy
	} from '@lucide/svelte';
	import Breadcrumbs from '$lib/components/common/Breadcrumbs.svelte';
	import PixelSprite from '$lib/components/arcade/PixelSprite.svelte';
	import {
		ARCADE_GAMES,
		TOTAL_CLASH_BOSSES,
		loadJurisClashStats,
		loadJurisRunStats,
		loadJurisTypeStats,
		type ArcadeGameConfig,
		type JurisClashStats,
		type JurisRunStats,
		type JurisTypeStats
	} from '$lib/config/arcadeGames';
	import { ACTIVE_SEMESTER, getSemesterMeta } from '$lib/config/semesters';
	import { getEffectiveArcadeMcqSemester } from '$lib/arcadeMcqs';
	import {
		ARCADE_CABINET_SPRITE,
		BOSS_SPRITES,
		CROSSED_GAVELS_SPRITE,
		JURIS_RUN_1,
		KEYBOARD_CODAL_SPRITE
	} from '$lib/arcadeSprites';
	import { getEffectiveArcadeBosses, getEffectiveArcadeTerms } from '$lib/data/arcadeTerms';
	import { customDecksStore } from '$lib/localMockDecks';
	import { cn } from '$lib/utils';

	let runStats = $state<JurisRunStats>(loadJurisRunStats());
	let clashStats = $state<JurisClashStats>(loadJurisClashStats());
	let typeStats = $state<JurisTypeStats>(loadJurisTypeStats());

	$effect(() => {
		// Refresh live stats whenever the lobby mounts or becomes active via back navigation
		runStats = loadJurisRunStats();
		clashStats = loadJurisClashStats();
		typeStats = loadJurisTypeStats();
	});

	const effectiveTerms = getEffectiveArcadeTerms();
	const effectiveMcqs = getEffectiveArcadeMcqSemester();
	const effectiveBosses = getEffectiveArcadeBosses().items;
	const activeSemMeta = getSemesterMeta(ACTIVE_SEMESTER);
	const resolvedTermsShort = getSemesterMeta(effectiveTerms.semester).shortLabel;
	const resolvedMcqsShort = getSemesterMeta(effectiveMcqs.semester).shortLabel;
	const isUsingFallback = effectiveTerms.isFallback || effectiveMcqs.isFallback;

	function padScore(n: number): string {
		return String(Math.max(0, Math.min(99999, Math.floor(n)))).padStart(5, '0');
	}

	function accentTagStyle(game: ArcadeGameConfig): string {
		if (game.id === 'juris-run') {
			return 'border-[#46A302]/35 bg-[#D7FFB8] text-[#3F8D02] dark:border-[#58CC02]/40 dark:bg-[#58CC02]/15 dark:text-[#7BE328]';
		}
		if (game.id === 'juris-clash') {
			return 'border-[#1899D6]/35 bg-[#DDF4FF] text-[#1899D6] dark:border-[#1CB0F6]/40 dark:bg-[#1CB0F6]/15 dark:text-[#66D1FF]';
		}
		return 'border-[#A55EEA]/35 bg-[#F3E8FF] text-[#8930C9] dark:border-[#CE82FF]/40 dark:bg-[#CE82FF]/15 dark:text-[#DDA6FF]';
	}
</script>

<svelte:head>
	<title>Juris Arcade — Juris Lord</title>
</svelte:head>

<div class="mx-auto flex max-w-[74rem] flex-col gap-6 px-4 pt-6 pb-14 sm:px-8 sm:pt-8">
	<!-- Lobby Header -->
	<div class="flex flex-col gap-3">
		<Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Arcade' }]} />

		<div class="flex flex-wrap items-end justify-between gap-4">
			<div class="flex flex-col gap-1.5">
				<div class="flex flex-wrap items-center gap-2">
					<span
						class="inline-flex items-center gap-1.5 rounded-full border-2 border-[#A55EEA]/40 bg-[#F3E8FF] px-3 py-0.5 text-xs font-extrabold tracking-wide text-[#8930C9] uppercase dark:border-[#CE82FF]/40 dark:bg-[#CE82FF]/20 dark:text-[#DDA6FF]"
					>
						<Gamepad2 class="size-3.5" strokeWidth={2.5} /> 8-Bit Law Arcade Hub
					</span>

					{#if isUsingFallback}
						<span
							class="inline-flex items-center gap-1 rounded-full border-2 border-[#E5B400]/50 bg-[#FFF5CC] px-2.5 py-0.5 text-[0.7rem] font-extrabold tracking-wide text-[#946200] dark:border-[#FFC800]/40 dark:bg-[#FFC800]/15 dark:text-[#FFD633]"
						>
							Active: {activeSemMeta.shortLabel} · Playing {resolvedTermsShort} Bank ({activeSemMeta.shortLabel} coming soon)
						</span>
					{:else}
						<span
							class="inline-flex items-center gap-1 rounded-full border-2 border-[#46A302]/35 bg-[#D7FFB8] px-2.5 py-0.5 text-[0.7rem] font-extrabold tracking-wide text-[#46A302] dark:border-[#58CC02]/40 dark:bg-[#58CC02]/15 dark:text-[#7BE328]"
						>
							<Sparkles class="size-3" strokeWidth={2.5} /> {activeSemMeta.shortLabel} Live ({resolvedMcqsShort} Bank)
						</span>
					{/if}
				</div>

				<h1 class="font-brand text-3xl leading-tight font-extrabold sm:text-4xl">
					Juris <span class="text-[#CE82FF]">Arcade</span>
				</h1>
				<p class="max-w-2xl text-sm font-semibold text-muted-foreground sm:text-base">
					Pick a game to drill Philippine law doctrines &amp; maxims.
				</p>
			</div>

			<!-- Quick Summary Counter Pill -->
			<div class="flex flex-wrap items-center gap-2">
				<span
					class="inline-flex h-10 items-center gap-2 rounded-2xl border-2 border-b-4 border-slate-200 bg-card px-3.5 text-xs font-extrabold tracking-wide text-slate-700 uppercase tabular-nums dark:border-[#2B434E] dark:text-slate-200"
				>
					<Sparkles class="size-3.5 text-[#58CC02]" strokeWidth={2.5} />
					{effectiveTerms.items.length} Quick Terms · {effectiveMcqs.items.length} Subjects
					{#if customDecksStore.decks.length > 0}
						· {customDecksStore.decks.length} Custom {customDecksStore.decks.length === 1 ? 'Deck' : 'Decks'}
					{/if}
				</span>
			</div>
		</div>
	</div>

	<!-- Modular Tactile 3D Game Cards Grid -->
	<section aria-label="Arcade games" class="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
		{#each ARCADE_GAMES as game (game.id)}
			{@const isPlayable = game.status === 'playable' && Boolean(game.href)}
			<article
				class={cn(
					'animate-duo-bounce-in group relative flex flex-col overflow-hidden rounded-3xl border-2 border-b-4 transition-transform duration-150',
					isPlayable
						? 'border-slate-200 bg-card hover:-translate-y-1 dark:border-[#2B434E]'
						: 'border-dashed border-slate-300 bg-slate-50/75 dark:border-[#36525f] dark:bg-[#16252C]/70'
				)}
			>
				<!-- Accent Top Ribbon -->
				<div
					class={cn('h-2.5 w-full', !isPlayable && 'opacity-50')}
					style={`background-color: ${game.accentColor};`}
				></div>

				<!-- Mini 8-Bit Retro Stage Preview -->
				<div
					class={cn(
						'relative flex h-36 items-center justify-center overflow-hidden border-b-2 px-4',
						isPlayable
							? 'border-slate-200/80 bg-[#F7F7F7] dark:border-[#2B434E] dark:bg-[#131F24]'
							: 'border-dashed border-slate-200 bg-[#F7F7F7]/65 dark:border-[#2B434E] dark:bg-[#131F24]/65'
					)}
				>
					<!-- Subtle 8-bit ground line -->
					<div
						class="pointer-events-none absolute inset-x-0 bottom-5 h-[2px] bg-[#535353]/25 dark:bg-[#E5E7EB]/20"
						aria-hidden="true"
					></div>

					{#if game.previewKind === 'juris-run'}
						<div class="relative z-10 flex items-end gap-5 pb-1">
							<PixelSprite
								matrix={BOSS_SPRITES.juju[0]}
								scale={3}
								class="transition-transform duration-200 group-hover:translate-x-1"
							/>
							<PixelSprite
								matrix={JURIS_RUN_1}
								scale={3}
								class="-translate-y-1 transition-transform duration-200 group-hover:-translate-y-2.5"
							/>
						</div>
					{:else if game.previewKind === 'juris-clash'}
						<div class="relative z-10 flex items-end gap-4 pb-1">
							<PixelSprite
								matrix={JURIS_RUN_1}
								scale={3}
								class="transition-transform duration-200 group-hover:translate-x-1"
							/>
							<div
								class="mb-4 rounded-xl border-2 border-[#1899D6]/40 bg-[#DDF4FF]/85 p-1.5 shadow-xs dark:border-[#1CB0F6]/45 dark:bg-[#1CB0F6]/20"
							>
								<PixelSprite
									matrix={CROSSED_GAVELS_SPRITE}
									scale={2}
									inkOverride="#1CB0F6"
									midOverride="#FFC800"
								/>
							</div>
							<PixelSprite
								matrix={BOSS_SPRITES.sabbotage[0]}
								scale={3}
								flipX={true}
								class="transition-transform duration-200 group-hover:-translate-x-1"
							/>
						</div>
					{:else if game.previewKind === 'juris-type'}
						<div class="relative z-10 flex items-end gap-4 pb-1">
							<PixelSprite
								matrix={JURIS_RUN_1}
								scale={3}
								class="transition-transform duration-200 group-hover:translate-x-1"
							/>
							<div
								class="mb-4 rounded-xl border-2 border-[#8442C2]/40 bg-[#F3E8FF]/90 p-1.5 shadow-xs dark:border-[#CE82FF]/45 dark:bg-[#CE82FF]/20"
							>
								<PixelSprite
									matrix={KEYBOARD_CODAL_SPRITE}
									scale={2}
									inkOverride="#8442C2"
									midOverride="#CE82FF"
								/>
							</div>
							<PixelSprite
								matrix={BOSS_SPRITES.stoney[0]}
								scale={3}
								flipX={true}
								class="transition-transform duration-200 group-hover:-translate-x-1"
							/>
						</div>
					{:else}
						<div class="relative z-10 flex flex-col items-center gap-1.5 opacity-80">
							<PixelSprite matrix={ARCADE_CABINET_SPRITE} scale={4} />
						</div>
					{/if}

					<!-- Status Corner Tag -->
					<span
						class={cn(
							'absolute top-3 right-3 inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[0.65rem] font-black tracking-wider uppercase',
							isPlayable
								? 'border-[#535353]/25 bg-white/90 text-[#535353] dark:border-[#E5E7EB]/25 dark:bg-[#1A2C34]/90 dark:text-[#E5E7EB]'
								: 'border-[#A55EEA]/40 bg-[#F3E8FF] text-[#8930C9] dark:border-[#CE82FF]/40 dark:bg-[#CE82FF]/20 dark:text-[#DDA6FF]'
						)}
					>
						{#if isPlayable}
							8-BIT LIVE
						{:else}
							<Lock class="size-2.5" strokeWidth={2.75} /> SOON
						{/if}
					</span>
				</div>

				<!-- Card Body -->
				<div class="flex flex-1 flex-col gap-4 p-5">
					<!-- Genre Pills -->
					<div class="flex flex-wrap items-center gap-1.5">
						{#each game.genreTags as tag (tag)}
							<span
								class={cn(
									'rounded-full border px-2.5 py-0.5 text-[0.68rem] font-extrabold tracking-wide uppercase',
									accentTagStyle(game)
								)}
							>
								{tag}
							</span>
						{/each}
					</div>

					<!-- Title & Tagline -->
					<div class="flex flex-col gap-1.5">
						<h2 class="font-brand flex items-center gap-2 text-2xl leading-tight font-extrabold text-foreground">
							<span aria-hidden="true">{game.emoji}</span>
							<span>{game.title}</span>
						</h2>
						<p class="text-sm leading-relaxed font-semibold text-muted-foreground">
							{game.tagline}
						</p>
					</div>

					<!-- Live Stat Badge Loaded via Registry Stat Key -->
					<div class="mt-auto pt-1">
						{#if game.statLoaderKey === 'juris_run_hi_score'}
							<div
								class="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-[#E5B400]/45 bg-[#FFF5CC]/80 px-3.5 py-2 text-xs font-extrabold text-[#946200] tabular-nums dark:border-[#FFC800]/35 dark:bg-[#FFC800]/12 dark:text-[#FFD633]"
							>
								<span class="inline-flex items-center gap-1.5 uppercase">
									<Trophy class="size-4 shrink-0" strokeWidth={2.5} /> HI Score
								</span>
								<span class="font-mono text-sm font-black">
									{padScore(runStats.hiScore)}
									{#if runStats.bestTerms > 0}
										<span class="ml-1 font-sans text-[0.7rem] font-extrabold opacity-80">
											· {runStats.bestTerms} terms
										</span>
									{/if}
								</span>
							</div>
						{:else if game.statLoaderKey === 'juris_clash_stats'}
							<div
								class="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-[#1899D6]/40 bg-[#DDF4FF]/80 px-3.5 py-2 text-xs font-extrabold text-[#1899D6] tabular-nums dark:border-[#1CB0F6]/40 dark:bg-[#1CB0F6]/15 dark:text-[#66D1FF]"
							>
								<span class="inline-flex items-center gap-1.5">
									<Swords class="size-3.5 shrink-0" strokeWidth={2.5} />
									Clashes Won: <strong class="font-mono">{clashStats.clashesWon}</strong>
								</span>
								<span class="inline-flex items-center gap-1 font-mono text-[0.74rem] font-black">
									<Trophy class="size-3.5 shrink-0 text-[#E5A000] dark:text-[#FFD633]" strokeWidth={2.5} />
									Bosses {clashStats.bossesDefeated.length}/{TOTAL_CLASH_BOSSES}
								</span>
							</div>
						{:else if game.statLoaderKey === 'juris_type_stats'}
							<div
								class="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-[#8442C2]/40 bg-[#F3E8FF]/85 px-3.5 py-2 text-xs font-extrabold text-[#8930C9] tabular-nums dark:border-[#CE82FF]/40 dark:bg-[#CE82FF]/15 dark:text-[#DDA6FF]"
							>
								<span class="inline-flex items-center gap-1.5 uppercase">
									<Keyboard class="size-3.5 shrink-0" strokeWidth={2.5} /> Best WPM
								</span>
								<span class="font-mono text-sm font-black">
									{typeStats.bestWpm} WPM
									{#if typeStats.provisionsCompleted > 0}
										<span class="ml-1 font-sans text-[0.7rem] font-extrabold opacity-80">
											· {typeStats.provisionsCompleted} {typeStats.provisionsCompleted === 1 ? 'run' : 'runs'}
										</span>
									{/if}
								</span>
							</div>
						{:else}
							<div
								class="flex items-center justify-between gap-2 rounded-2xl border-2 border-dashed border-slate-200 bg-white/60 px-3.5 py-2 text-xs font-bold text-muted-foreground dark:border-[#2B434E] dark:bg-[#131F24]/50"
							>
								<span>More cabinets in development</span>
								<span class="font-mono text-[0.68rem] font-black uppercase">LVL ??</span>
							</div>
						{/if}
					</div>
				</div>

				<!-- Tactile 3D Action Footer -->
				<div
					class={cn(
						'border-t-2 px-5 py-4',
						isPlayable
							? 'border-slate-100 bg-slate-50/70 dark:border-[#2B434E] dark:bg-[#15242B]'
							: 'border-dashed border-slate-200/80 bg-transparent dark:border-[#2B434E]'
					)}
				>
					{#if isPlayable && game.href}
						<a
							href={game.href}
							style={`--btn-bg: ${game.accentColor}; --btn-border: ${game.accentDarkColor};`}
							class="inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl border-2 border-b-4 border-[var(--btn-border)] bg-[var(--btn-bg)] px-4 text-xs font-extrabold tracking-wide text-white uppercase no-underline transition-all hover:brightness-96 active:translate-y-0.5 active:border-b-2"
						>
							<span>{game.ctaLabel}</span>
							<ArrowRight class="size-4" strokeWidth={3} />
						</a>
					{:else}
						<div
							aria-disabled="true"
							class="inline-flex h-11 w-full cursor-not-allowed items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-100/70 px-4 text-xs font-extrabold tracking-wide text-slate-400 uppercase select-none dark:border-[#36525f] dark:bg-[#1A2C34]/50 dark:text-slate-500"
						>
							<Lock class="size-3.5" strokeWidth={2.5} />
							<span>{game.ctaLabel}</span>
						</div>
					{/if}
				</div>
			</article>
		{/each}
	</section>

	<!-- Shared 8-Bit Faculty Boss Trophy Strip -->
	<section
		aria-label="Juris Arcade boss roster"
		class="flex flex-col gap-3 rounded-3xl border-2 border-b-4 border-slate-200 bg-card p-5 dark:border-[#2B434E]"
	>
		<div class="flex flex-wrap items-center justify-between gap-2">
			<div>
				<h2 class="label-caps">Faculty Boss Roster · Defeat All 5 in Juris Clash</h2>
				<p class="mt-0.5 text-xs font-semibold text-muted-foreground">
					Shared 8-bit bosses appear across Juris Run chases and Juris Clash RPG duels.
				</p>
			</div>
			<span
				class="inline-flex items-center gap-1.5 rounded-full border-2 border-[#E5B400]/45 bg-[#FFF5CC] px-3 py-1 font-mono text-xs font-black text-[#946200] tabular-nums dark:border-[#FFC800]/40 dark:bg-[#FFC800]/15 dark:text-[#FFD633]"
			>
				<Trophy class="size-3.5" strokeWidth={2.5} />
				{clashStats.bossesDefeated.length}/{TOTAL_CLASH_BOSSES} Trophies
			</span>
		</div>

		<div class="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
			{#each effectiveBosses as boss (boss.id)}
				{@const defeated = clashStats.bossesDefeated.includes(boss.id)}
				<a
					href={`/arcade/juris-clash?boss=${boss.id}`}
					class={cn(
						'group flex items-center gap-3 rounded-2xl border-2 border-b-4 p-3 no-underline transition-all hover:-translate-y-0.5 active:translate-y-0.5 active:border-b-2',
						defeated
							? 'border-[#46A302]/60 bg-[#D7FFB8]/35 dark:border-[#58CC02]/50 dark:bg-[#58CC02]/10'
							: 'border-slate-200 bg-slate-50/70 hover:border-[#1CB0F6]/60 dark:border-[#2B434E] dark:bg-[#131F24]/70'
					)}
				>
					<div
						class="grid size-13 shrink-0 place-items-center rounded-xl border-2 border-slate-200 bg-[#F7F7F7] dark:border-[#2B434E] dark:bg-[#131F24]"
					>
						<PixelSprite matrix={BOSS_SPRITES[boss.id][0]} scale={2} />
					</div>
					<div class="min-w-0 flex-1">
						<div class="flex items-center gap-1">
							<p class="truncate font-mono text-xs font-black text-foreground uppercase">
								{boss.nameplate}
							</p>
							{#if defeated}
								<CheckCircle2 class="size-3.5 shrink-0 text-[#46A302] dark:text-[#7BE328]" strokeWidth={2.75} />
							{/if}
						</div>
						<p class="truncate text-[0.68rem] font-extrabold tracking-wide text-[#1899D6] uppercase dark:text-[#66D1FF]">
							{boss.shortTag}
						</p>
						<p class="truncate text-[0.66rem] font-bold text-muted-foreground">
							{defeated ? 'Defeated · Rematch →' : 'Challenge in Clash →'}
						</p>
					</div>
				</a>
			{/each}
		</div>
	</section>
</div>
