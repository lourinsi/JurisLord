<script lang="ts">
	import { onDestroy } from 'svelte';
	import {
		BookOpen,
		CheckCircle2,
		Flame,
		Layers,
		Loader2,
		RotateCcw,
		ShieldAlert,
		Sparkles,
		Swords,
		Trophy,
		Upload,
		Volume2,
		VolumeX,
		Zap
	} from '@lucide/svelte';
	import { page } from '$app/state';
	import Breadcrumbs from '$lib/components/common/Breadcrumbs.svelte';
	import ArcadeInGameNav from '$lib/components/arcade/ArcadeInGameNav.svelte';
	import PixelSprite from '$lib/components/arcade/PixelSprite.svelte';
	import {
		TOTAL_CLASH_BOSSES,
		loadJurisClashStats,
		recordJurisClashResult,
		type JurisClashStats
	} from '$lib/config/arcadeGames';
	import { ACTIVE_SEMESTER, getSemesterMeta } from '$lib/config/semesters';
	import {
		getArcadeMuted,
		playCollect,
		playCrit,
		playGameOver,
		playSprintLaunch,
		playTrip,
		playVictory,
		setArcadeMuted,
		silenceArcadeAudio
	} from '$lib/arcadeAudio';
	import {
		customDeckToArcadeCards,
		getEffectiveArcadeMcqSemester,
		getTermCardsForPack,
		isMockOrFinalsMcq,
		loadArcadeMcqsForPack,
		type ArcadeCard,
		type ArcadeMcqCard,
		type ArcadeSubjectOption
	} from '$lib/arcadeMcqs';
	import {
		BOSS_SPRITES,
		CROSSED_GAVELS_SPRITE,
		JURIS_JUMP,
		JURIS_RUN_1,
		JURIS_RUN_2,
		JURIS_TRIP
	} from '$lib/arcadeSprites';
	import {
		getEffectiveArcadeTerms,
		shuffleArray,
		type ArcadeCategory,
		type BossId
	} from '$lib/data/arcadeTerms';
	import {
		BOSS_MAX_HP,
		CLASH_BOSSES,
		CLASH_BOSS_MAP,
		GAUNTLET_SWAP_INTERVAL,
		PLAYER_MAX_HP,
		QUASH_MAX_CHARGE,
		applyMotionToQuashLifeline,
		buildClashTurnQuestion,
		getGradeTier,
		rollClashDamage,
		type ClashBossProfile,
		type ClashChoice,
		type ClashOpponentId,
		type ClashSourceMode,
		type ClashTurnQuestion,
		type MissedClashItem
	} from '$lib/jurisClash';
	import { customDecksStore } from '$lib/localMockDecks';
	import { ui } from '$lib/stores/ui.svelte';
	import { cn } from '$lib/utils';

	type BattlePhase = 'setup' | 'player_turn' | 'animating' | 'turn_result' | 'victory' | 'defeat';
	type SpriteAnimState = 'idle' | 'lunge' | 'hurt' | 'faint';

	const VALID_OPPONENT_IDS: readonly ClashOpponentId[] = [
		'juju',
		'lulu',
		'sabbotage',
		'lynnch',
		'stoney',
		'gauntlet'
	];

	function getInitialOpponent(): ClashOpponentId {
		const raw = page.url.searchParams.get('boss');
		if (raw && VALID_OPPONENT_IDS.includes(raw as ClashOpponentId)) {
			return raw as ClashOpponentId;
		}
		return 'sabbotage';
	}

	// ---- Persistent Stats & Semester Metadata ----
	let clashStats = $state<JurisClashStats>(loadJurisClashStats());
	let muted = $state<boolean>(getArcadeMuted());

	const effectiveTerms = getEffectiveArcadeTerms();
	const effectiveMcqs = getEffectiveArcadeMcqSemester();
	const activeSemShort = getSemesterMeta(ACTIVE_SEMESTER).shortLabel;
	const resolvedTermsShort = getSemesterMeta(effectiveTerms.semester).shortLabel;
	const resolvedMcqsShort = getSemesterMeta(effectiveMcqs.semester).shortLabel;

	// ---- Setup State ----
	let selectedOpponent = $state<ClashOpponentId>(getInitialOpponent());
	let sourceMode = $state<ClashSourceMode>('terms');
	// `selectedMcqBank` is either `'all'`, a built-in subjectId (`'consti1'`, `'crim1'`, ...), or `'custom::<deckId>'`
	let selectedMcqBank = $state<string>('all');
	let mcqSubsetFilter = $state<'all' | 'mock_finals'>('all');
	let userPinnedMcqBank = $state<boolean>(false);

	let loadingMcqs = $state<boolean>(false);
	let loadedBuiltInMcqs = $state<ArcadeMcqCard[]>([]);
	let builtInSubjectOptions = $state<ArcadeSubjectOption[]>([]);
	let loadedMcqsWithLloren: boolean | null = null;

	let mcqLoadSeq = 0;
	async function ensureBuiltInMcqsLoaded(includeLloren = ui.llorenUnlocked) {
		const seq = ++mcqLoadSeq;
		loadingMcqs = true;
		try {
			const { cards, subjectOptions } = await loadArcadeMcqsForPack('All (Chaos Mix)', includeLloren);
			if (seq !== mcqLoadSeq) return;
			loadedBuiltInMcqs = cards;
			builtInSubjectOptions = subjectOptions;
			loadedMcqsWithLloren = includeLloren;
		} finally {
			if (seq === mcqLoadSeq) {
				loadingMcqs = false;
			}
		}
	}

	$effect(() => {
		if (!customDecksStore.loaded) {
			void customDecksStore.init();
		}
	});

	$effect(() => {
		const includeLloren = ui.llorenUnlocked;
		if (sourceMode === 'mcqs' && loadedMcqsWithLloren !== includeLloren && !loadingMcqs) {
			void ensureBuiltInMcqsLoaded(includeLloren);
		}
	});

	// Sync smart default built-in subject when picking a boss (unless player manually chose a bank/custom deck)
	function selectOpponent(id: ClashOpponentId) {
		selectedOpponent = id;
		if (!userPinnedMcqBank) {
			selectedMcqBank = id === 'gauntlet' ? 'all' : CLASH_BOSS_MAP[id].defaultSubjectId;
		}
	}

	const isCustomBankSelected = $derived(selectedMcqBank.startsWith('custom::'));
	const selectedCustomDeck = $derived.by(() => {
		if (!isCustomBankSelected) return null;
		const deckId = selectedMcqBank.slice('custom::'.length);
		return customDecksStore.decks.find((d) => d.id === deckId) ?? null;
	});

	const setupDeckPool = $derived.by<ArcadeCard[]>(() => {
		if (sourceMode === 'terms') {
			if (selectedOpponent === 'gauntlet') {
				return getTermCardsForPack('All (Chaos Mix)');
			}
			return getTermCardsForPack(CLASH_BOSS_MAP[selectedOpponent].category);
		}

		if (isCustomBankSelected) {
			if (!selectedCustomDeck) return [];
			const fallbackCategory: ArcadeCategory =
				selectedOpponent === 'gauntlet'
					? 'Constitutional Law'
					: CLASH_BOSS_MAP[selectedOpponent].category;
			return customDeckToArcadeCards(selectedCustomDeck, fallbackCategory);
		}

		let pool =
			selectedMcqBank === 'all'
				? loadedBuiltInMcqs
				: loadedBuiltInMcqs.filter((c) => c.subjectId === selectedMcqBank);

		if (mcqSubsetFilter === 'mock_finals') {
			const mockOnly = pool.filter((c) => isMockOrFinalsMcq(c));
			if (mockOnly.length > 0) pool = mockOnly;
		}
		return pool;
	});

	const activeDeckLabel = $derived.by(() => {
		if (sourceMode === 'terms') {
			return selectedOpponent === 'gauntlet'
				? 'Quick Terms · All 5 Subjects'
				: `Quick Terms · ${CLASH_BOSS_MAP[selectedOpponent].shortTag}`;
		}
		if (isCustomBankSelected && selectedCustomDeck) {
			return `Custom Deck · ${selectedCustomDeck.title}`;
		}
		if (selectedMcqBank === 'all') {
			return mcqSubsetFilter === 'mock_finals'
				? 'Built-In MCQs · Mock & Finals'
				: 'Built-In MCQs · All Subjects';
		}
		const match = builtInSubjectOptions.find((s) => s.subjectId === selectedMcqBank);
		const label = match?.label ?? selectedMcqBank.toUpperCase();
		return mcqSubsetFilter === 'mock_finals' ? `${label} · Mock & Finals` : `${label} MCQs`;
	});

	// ---- Battle State ----
	let battlePhase = $state<BattlePhase>('setup');
	let activeBoss = $state<ClashBossProfile>(CLASH_BOSS_MAP.sabbotage);
	let gauntletOrder = $state<BossId[]>([]);
	let gauntletBossIndex = $state<number>(0);
	let gauntletBossesFaced = $state<BossId[]>([]);

	let bossHp = $state<number>(BOSS_MAX_HP);
	let playerHp = $state<number>(PLAYER_MAX_HP);
	let quashCharge = $state<number>(0);
	let quashActiveThisTurn = $state<boolean>(false);

	let turnNumber = $state<number>(1);
	let questionsAnswered = $state<number>(0);
	let correctAnswers = $state<number>(0);

	let currentQuestion = $state<ClashTurnQuestion | null>(null);
	let pickedChoiceId = $state<string | null>(null);
	let lastTurnCorrect = $state<boolean | null>(null);
	let lastTurnCrit = $state<boolean>(false);
	let battleLog = $state<string>('');
	let missedQuestions = $state<MissedClashItem[]>([]);
	let newlyUnlockedBosses = $state<BossId[]>([]);

	// Shuffle bag per category (for Gauntlet quick terms) + unified bag
	let deckBag: ArcadeCard[] = [];
	let categoryBags: Partial<Record<ArcadeCategory, ArcadeCard[]>> = {};
	let lastCardId: string | null = null;

	// ---- Sprite Animation & FX State ----
	let idleFrame = $state<0 | 1>(0);
	let bossAnim = $state<SpriteAnimState>('idle');
	let playerAnim = $state<SpriteAnimState>('idle');
	let arenaShake = $state<'none' | 'hit' | 'crit'>('none');
	let showCritBurst = $state<boolean>(false);
	let damagePopup = $state<{ text: string; isCrit: boolean; target: 'boss' | 'player'; key: number } | null>(
		null
	);
	let popupSeq = 0;

	const activeTimeouts = new Set<ReturnType<typeof setTimeout>>();

	function scheduleTimeout(fn: () => void, ms: number) {
		const id = setTimeout(() => {
			activeTimeouts.delete(id);
			fn();
		}, ms);
		activeTimeouts.add(id);
		return id;
	}

	function clearAllBattleTimeouts() {
		for (const id of activeTimeouts) {
			clearTimeout(id);
		}
		activeTimeouts.clear();
	}

	// Crisp 2-frame retro idle toggle for sprites while in arena
	$effect(() => {
		if (battlePhase === 'setup') return;
		const iv = setInterval(() => {
			idleFrame = idleFrame === 0 ? 1 : 0;
		}, 480);
		return () => clearInterval(iv);
	});

	onDestroy(() => {
		clearAllBattleTimeouts();
		silenceArcadeAudio();
	});

	// ---- Derived HUD Helpers ----
	const isGauntlet = $derived(selectedOpponent === 'gauntlet');
	const gradeTier = $derived(getGradeTier(playerHp));
	const bossHpPct = $derived(Math.max(0, Math.min(100, Math.round((bossHp / BOSS_MAX_HP) * 100))));
	const bossHpColorClass = $derived(
		bossHpPct > 50 ? 'bg-[#58CC02]' : bossHpPct > 25 ? 'bg-[#FFC800]' : 'bg-[#FF4B4B]'
	);
	const accuracyPct = $derived(
		questionsAnswered > 0 ? Math.round((correctAnswers / questionsAnswered) * 100) : 100
	);
	const turnsUntilGauntletSwap = $derived.by(() => {
		if (!isGauntlet) return 0;
		const rem = GAUNTLET_SWAP_INTERVAL - ((turnNumber - 1) % GAUNTLET_SWAP_INTERVAL);
		return rem;
	});

	const playerSpriteMatrix = $derived.by(() => {
		if (playerAnim === 'hurt' || battlePhase === 'defeat') return JURIS_TRIP;
		if (playerAnim === 'lunge') return JURIS_JUMP;
		return idleFrame === 0 ? JURIS_RUN_1 : JURIS_RUN_2;
	});

	const bossSpriteMatrix = $derived(BOSS_SPRITES[activeBoss.id][idleFrame]);

	// ---- Deck Drawing Helpers (Fisher-Yates Shuffle Bag) ----
	function drawFromPool(pool: ArcadeCard[], bagRef: ArcadeCard[]): ArcadeCard | null {
		if (pool.length === 0) return null;
		if (bagRef.length === 0) {
			const fresh = shuffleArray([...pool]);
			if (fresh.length > 1 && lastCardId && fresh[fresh.length - 1].id === lastCardId) {
				[fresh[0], fresh[fresh.length - 1]] = [fresh[fresh.length - 1], fresh[0]];
			}
			bagRef.push(...fresh);
		}
		const drawn = bagRef.pop() ?? null;
		if (drawn) lastCardId = drawn.id;
		return drawn;
	}

	function drawNextCardForActiveBoss(): ArcadeCard | null {
		const pool = setupDeckPool;
		if (pool.length === 0) return null;

		// In Gauntlet mode, prefer cards matching the currently active boss's category when available!
		if (isGauntlet && (sourceMode === 'terms' || (!isCustomBankSelected && selectedMcqBank === 'all'))) {
			const cat = activeBoss.category;
			const catPool = pool.filter((c) => c.category === cat);
			if (catPool.length > 0) {
				const bag = (categoryBags[cat] ??= []);
				const card = drawFromPool(catPool, bag);
				if (card) return card;
			}
		}

		return drawFromPool(pool, deckBag);
	}

	// ---- Combat Actions ----
	function toggleMute(e?: MouseEvent) {
		e?.stopPropagation();
		const next = !muted;
		muted = next;
		setArcadeMuted(next);
		if (!next) playCollect(false);
		(e?.currentTarget as HTMLButtonElement | null)?.blur();
	}

	async function startClash() {
		clearAllBattleTimeouts();
		if (sourceMode === 'mcqs' && !isCustomBankSelected && loadedBuiltInMcqs.length === 0) {
			await ensureBuiltInMcqsLoaded(ui.llorenUnlocked);
		}
		if (setupDeckPool.length === 0) return;

		deckBag = [];
		categoryBags = {};
		lastCardId = null;

		if (selectedOpponent === 'gauntlet') {
			const shuffledIds = shuffleArray<BossId>(['juju', 'lulu', 'sabbotage', 'lynnch', 'stoney']);
			gauntletOrder = shuffledIds;
			gauntletBossIndex = 0;
			activeBoss = CLASH_BOSS_MAP[shuffledIds[0]];
			gauntletBossesFaced = [shuffledIds[0]];
		} else {
			gauntletOrder = [selectedOpponent];
			gauntletBossIndex = 0;
			activeBoss = CLASH_BOSS_MAP[selectedOpponent];
			gauntletBossesFaced = [selectedOpponent];
		}

		bossHp = BOSS_MAX_HP;
		playerHp = PLAYER_MAX_HP;
		quashCharge = 0;
		quashActiveThisTurn = false;
		turnNumber = 1;
		questionsAnswered = 0;
		correctAnswers = 0;
		pickedChoiceId = null;
		lastTurnCorrect = null;
		lastTurnCrit = false;
		missedQuestions = [];
		newlyUnlockedBosses = [];
		bossAnim = 'idle';
		playerAnim = 'idle';
		arenaShake = 'none';
		showCritBurst = false;
		damagePopup = null;

		const firstCard = drawNextCardForActiveBoss();
		if (!firstCard) return;

		currentQuestion = buildClashTurnQuestion(firstCard);
		battleLog = isGauntlet
			? `FINAL EXAM GAUNTLET! Wild ${activeBoss.nameplate} steps up first!`
			: `Wild ${activeBoss.nameplate} wants to clash!`;
		battlePhase = 'player_turn';
		playSprintLaunch();
	}

	function activateMotionToQuash() {
		if (battlePhase !== 'player_turn' || quashCharge < QUASH_MAX_CHARGE || quashActiveThisTurn || !currentQuestion) {
			return;
		}
		quashActiveThisTurn = true;
		const nextChoices = applyMotionToQuashLifeline(currentQuestion.choices);
		currentQuestion = {
			...currentQuestion,
			choices: nextChoices
		};
		const quashedCount = nextChoices.filter((c) => c.eliminated).length;
		battleLog = `MOTION TO QUASH FILED! ${quashedCount} wrong ${quashedCount === 1 ? 'choice' : 'choices'} eliminated — answer right for a 2.5x CRITICAL HIT!`;
		playSprintLaunch();
	}

	function submitChoice(choice: ClashChoice) {
		if (battlePhase !== 'player_turn' || choice.eliminated || !currentQuestion) return;

		pickedChoiceId = choice.id;
		questionsAnswered += 1;
		battlePhase = 'animating';

		const questionSnapshot = currentQuestion;
		const usedQuash = quashActiveThisTurn;

		if (choice.isCorrect) {
			correctAnswers += 1;
			lastTurnCorrect = true;
			lastTurnCrit = usedQuash;

			const dmg = rollClashDamage(usedQuash);
			const nextBossHp = Math.max(0, bossHp - dmg);
			bossHp = nextBossHp;

			if (usedQuash) {
				quashCharge = 0;
				quashActiveThisTurn = false;
				playCrit();
				arenaShake = 'crit';
				showCritBurst = true;
			} else {
				quashCharge = Math.min(QUASH_MAX_CHARGE, quashCharge + 1);
				playCollect(false);
			}

			playerAnim = 'lunge';
			bossAnim = 'hurt';
			const citedLabel =
				questionSnapshot.correctLabel.length > 36
					? `${questionSnapshot.correctLabel.slice(0, 34).trimEnd()}…`
					: questionSnapshot.correctLabel;

			damagePopup = {
				text: usedQuash ? `CRIT -${dmg} HP!` : `-${dmg} HP`,
				isCrit: usedQuash,
				target: 'boss',
				key: ++popupSeq
			};

			battleLog = usedQuash
				? `MOTION GRANTED! CRITICAL HIT! Juris Lord cited ${citedLabel}! (-${dmg} HP)`
				: `Juris Lord cited ${citedLabel}! It's super effective! (-${dmg} HP)`;

			scheduleTimeout(() => {
				playerAnim = 'idle';
				arenaShake = 'none';
				showCritBurst = false;

				if (nextBossHp <= 0) {
					bossAnim = 'faint';
					battleLog = isGauntlet
						? `CASE DISMISSED! ${activeBoss.nameplate} FAINTED — GAUNTLET CLEARED!`
						: `CASE DISMISSED! ${activeBoss.nameplate} FAINTED!`;
					playVictory();

					const finalAccuracy = Math.round((correctAnswers / Math.max(1, questionsAnswered)) * 100);
					const finalGrade = getGradeTier(playerHp).grade;
					const { stats, newlyUnlockedBosses: unlocked } = recordJurisClashResult({
						won: true,
						bossIdsDefeated: isGauntlet ? gauntletBossesFaced : [activeBoss.id],
						isGauntlet,
						grade: finalGrade,
						accuracyPct: finalAccuracy
					});
					clashStats = stats;
					newlyUnlockedBosses = unlocked;

					scheduleTimeout(() => {
						damagePopup = null;
						battlePhase = 'victory';
					}, 680);
				} else {
					bossAnim = 'idle';
					battlePhase = 'turn_result';
				}
			}, usedQuash ? 520 : 380);
		} else {
			// Wrong Answer: Boss counterattacks with signature move, grade drops 1 tier, quash resets to 0/3
			lastTurnCorrect = false;
			lastTurnCrit = false;
			quashCharge = 0;
			quashActiveThisTurn = false;

			const nextPlayerHp = Math.max(0, playerHp - 1);
			playerHp = nextPlayerHp;
			const nextGrade = getGradeTier(nextPlayerHp);

			missedQuestions = [
				...missedQuestions,
				{
					turn: turnNumber,
					bossName: activeBoss.displayName,
					prompt: questionSnapshot.promptText,
					pickedLabel: choice.label,
					correctLabel: questionSnapshot.correctLabel,
					explanation: questionSnapshot.explanationLine,
					legalBasis: questionSnapshot.legalBasisLine,
					categoryLabel: questionSnapshot.categoryLabel
				}
			];

			bossAnim = 'lunge';
			playerAnim = 'hurt';
			arenaShake = 'hit';
			damagePopup = {
				text: `GRADE ${nextGrade.grade}!`,
				isCrit: false,
				target: 'player',
				key: ++popupSeq
			};

			battleLog = `${activeBoss.nameplate} used ${activeBoss.signatureMove} Grade dropped to ${nextGrade.fullLabel}!`;

			if (nextPlayerHp <= 0) {
				playGameOver();
			} else {
				playTrip();
			}

			scheduleTimeout(() => {
				bossAnim = 'idle';
				arenaShake = 'none';

				if (nextPlayerHp <= 0) {
					battleLog = 'YOU GOT 5.0! SEE YOU NEXT SEM!';
					const finalAccuracy = Math.round((correctAnswers / Math.max(1, questionsAnswered)) * 100);
					const { stats } = recordJurisClashResult({
						won: false,
						bossIdsDefeated: [],
						isGauntlet,
						grade: '5.00',
						accuracyPct: finalAccuracy
					});
					clashStats = stats;

					scheduleTimeout(() => {
						damagePopup = null;
						battlePhase = 'defeat';
					}, 520);
				} else {
					playerAnim = 'idle';
					battlePhase = 'turn_result';
				}
			}, 440);
		}
	}

	function proceedToNextTurn() {
		if (battlePhase !== 'turn_result') return;

		turnNumber += 1;
		pickedChoiceId = null;
		lastTurnCorrect = null;
		lastTurnCrit = false;
		quashActiveThisTurn = false;
		damagePopup = null;

		let swapAnnouncement = '';
		if (isGauntlet && (turnNumber - 1) % GAUNTLET_SWAP_INTERVAL === 0 && gauntletOrder.length > 1) {
			gauntletBossIndex = (gauntletBossIndex + 1) % gauntletOrder.length;
			const nextBossId = gauntletOrder[gauntletBossIndex];
			activeBoss = CLASH_BOSS_MAP[nextBossId];
			if (!gauntletBossesFaced.includes(nextBossId)) {
				gauntletBossesFaced = [...gauntletBossesFaced, nextBossId];
			}
			swapAnnouncement = `GAUNTLET SHIFT! ${activeBoss.nameplate} entered the arena! `;
			playSprintLaunch();
		}

		const nextCard = drawNextCardForActiveBoss();
		if (!nextCard) {
			battlePhase = 'setup';
			return;
		}

		currentQuestion = buildClashTurnQuestion(nextCard);
		battleLog = swapAnnouncement
			? `${swapAnnouncement}Choose your legal move!`
			: quashCharge >= QUASH_MAX_CHARGE
				? `MOTION TO QUASH IS CHARGED (3/3)! Press [Q] or unleash a move!`
				: `Turn ${turnNumber}: What will Juris Lord cite?`;
		battlePhase = 'player_turn';
	}

	function returnToSetup() {
		clearAllBattleTimeouts();
		silenceArcadeAudio();
		battlePhase = 'setup';
		bossAnim = 'idle';
		playerAnim = 'idle';
		arenaShake = 'none';
		showCritBurst = false;
		damagePopup = null;
		clashStats = loadJurisClashStats();
	}

	// ---- Keyboard Shortcuts (A-D / 1-4, Q for Motion to Quash, Space/Enter Next Turn & Rematch) ----
	function isInputOrModalFocused(e: KeyboardEvent): boolean {
		if (ui.searchOpen || ui.disclaimerOpen) return true;
		if (typeof document !== 'undefined' && document.querySelector('[role="dialog"]')) return true;
		const t = e.target as HTMLElement | null;
		if (!t) return false;
		return (
			t.isContentEditable ||
			['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) ||
			!!t.closest('input, textarea, select, [contenteditable]')
		);
	}

	function handleKeyDown(e: KeyboardEvent) {
		if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
		if (isInputOrModalFocused(e)) return;

		if (battlePhase === 'player_turn' && currentQuestion) {
			const key = e.key.toLowerCase();
			if (key === 'q' && quashCharge >= QUASH_MAX_CHARGE && !quashActiveThisTurn) {
				e.preventDefault();
				activateMotionToQuash();
				return;
			}
			const idxMap: Record<string, number> = {
				'1': 0,
				a: 0,
				'2': 1,
				b: 1,
				'3': 2,
				c: 2,
				'4': 3,
				d: 3
			};
			if (key in idxMap) {
				const choice = currentQuestion.choices[idxMap[key]];
				if (choice && !choice.eliminated) {
					e.preventDefault();
					submitChoice(choice);
				}
			}
			return;
		}

		if (battlePhase === 'turn_result') {
			if (e.code === 'Space' || e.key === 'Enter') {
				e.preventDefault();
				proceedToNextTurn();
			}
			return;
		}

		if (battlePhase === 'victory' || battlePhase === 'defeat') {
			if (e.code === 'Space') {
				e.preventDefault();
				void startClash();
			}
		}
	}
</script>

<svelte:head>
	<title>Juris Clash · Arcade — Juris Lord</title>
	<link rel="preconnect" href="https://fonts.googleapis.com" />
	<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="anonymous" />
	<link
		href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@600;700;800&family=Press+Start+2P&display=swap"
		rel="stylesheet"
	/>
</svelte:head>

<svelte:window onkeydown={handleKeyDown} />

<div class="mx-auto flex max-w-[74rem] flex-col gap-5 px-4 pt-6 pb-14 sm:px-8 sm:pt-8">
	<!-- Header -->
	<div class="flex flex-col gap-3">
		<Breadcrumbs
			items={[
				{ label: 'Home', href: '/' },
				{ label: 'Arcade', href: '/arcade' },
				{ label: 'Juris Clash' }
			]}
		/>

		<div class="flex flex-wrap items-end justify-between gap-4">
			<div class="flex flex-col gap-1.5">
				<div class="flex flex-wrap items-center gap-2">
					<span
						class="inline-flex items-center gap-1.5 rounded-full border-2 border-[#1899D6]/40 bg-[#DDF4FF] px-3 py-0.5 text-xs font-extrabold tracking-wide text-[#1899D6] uppercase dark:border-[#1CB0F6]/40 dark:bg-[#1CB0F6]/20 dark:text-[#66D1FF]"
					>
						<Swords class="size-3.5" strokeWidth={2.5} /> 8-Bit Turn-Based Law RPG
					</span>
					{#if (sourceMode === 'terms' && effectiveTerms.isFallback) || (sourceMode === 'mcqs' && !isCustomBankSelected && effectiveMcqs.isFallback)}
						<span
							class="inline-flex items-center gap-1 rounded-full border-2 border-[#E5B400]/50 bg-[#FFF5CC] px-2.5 py-0.5 text-[0.7rem] font-extrabold tracking-wide text-[#946200] dark:border-[#FFC800]/40 dark:bg-[#FFC800]/15 dark:text-[#FFD633]"
						>
							{sourceMode === 'mcqs' ? 'MCQ Bank' : 'Term Bank'}: {sourceMode === 'mcqs' ? resolvedMcqsShort : resolvedTermsShort} ({activeSemShort} coming soon)
						</span>
					{/if}
				</div>

				<h1 class="font-brand text-3xl leading-tight font-extrabold sm:text-4xl">
					Juris <span class="text-[#1CB0F6]">Clash</span>
				</h1>
				<p class="max-w-2xl text-sm font-semibold text-muted-foreground sm:text-base">
					Face Philippine law faculty bosses in classic 8-bit turn-based duels. Chain 3 right answers to unleash <strong class="text-[#946200] dark:text-[#FFD633]">Motion to Quash</strong> 2.5× Critical Hits!
				</p>
			</div>

			<!-- Clash Trophy Stats + SFX Toggle -->
			<div class="flex flex-wrap items-center gap-2.5">
				<div
					class="inline-flex h-11 items-center gap-2.5 rounded-2xl border-2 border-[#1899D6] border-b-4 bg-[#DDF4FF] px-4 text-xs font-extrabold tracking-wider text-[#1899D6] uppercase tabular-nums dark:border-[#1CB0F6]/50 dark:bg-[#1CB0F6]/15 dark:text-[#66D1FF]"
					title="Juris Clash lifetime progress"
				>
					<Trophy class="size-4 shrink-0 text-[#E5A000] dark:text-[#FFD633]" strokeWidth={2.5} />
					<span>Won {clashStats.clashesWon}</span>
					<span class="border-l-2 border-[#1899D6]/30 pl-2 font-mono font-black dark:border-[#1CB0F6]/35">
						Bosses {clashStats.bossesDefeated.length}/{TOTAL_CLASH_BOSSES}
					</span>
				</div>

				<button
					type="button"
					onclick={toggleMute}
					aria-pressed={!muted}
					aria-label={muted ? 'Unmute 8-bit arcade audio' : 'Mute 8-bit arcade audio'}
					class={cn(
						'inline-flex h-11 cursor-pointer items-center gap-2 rounded-2xl border-2 border-b-4 px-3.5 text-xs font-extrabold tracking-wide uppercase transition-all active:translate-y-0.5 active:border-b-2',
						muted
							? 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50 dark:border-[#2B434E] dark:bg-[#1A2C34] dark:text-slate-400'
							: 'border-[#46A302] bg-[#D7FFB8] text-[#46A302] hover:brightness-98 dark:border-[#58CC02]/60 dark:bg-[#58CC02]/20 dark:text-[#7BE328]'
					)}
				>
					{#if muted}
						<VolumeX class="size-4" strokeWidth={2.5} /> SFX Off
					{:else}
						<Volume2 class="size-4" strokeWidth={2.5} /> 8-Bit SFX
					{/if}
				</button>
			</div>
		</div>
	</div>

	<!-- In-Game Navigation Bar -->
	<ArcadeInGameNav currentGameId="juris-clash" />

	<!-- ===================================================================== -->
	<!-- PRE-CLASH SETUP (Opponent + Question Source Selection)                -->
	<!-- ===================================================================== -->
	{#if battlePhase === 'setup'}
		<div class="flex flex-col gap-5">
			<!-- Step 1: Opponent Selector -->
			<section
				aria-label="Choose your opponent"
				class="flex flex-col gap-3 rounded-3xl border-2 border-b-4 border-slate-200 bg-card p-4 sm:p-6 dark:border-[#2B434E]"
			>
				<div class="flex flex-wrap items-center justify-between gap-2">
					<div>
						<h2 class="label-caps text-[#1899D6] dark:text-[#66D1FF]">1. Choose Your Opponent</h2>
						<p class="mt-0.5 text-xs font-semibold text-muted-foreground">
							Pick any of the 5 law bosses or enter the Final Exam Gauntlet.
						</p>
					</div>
					<span class="font-mono text-xs font-extrabold text-muted-foreground uppercase">
						{clashStats.bossesDefeated.length}/{TOTAL_CLASH_BOSSES} Bosses Defeated
					</span>
				</div>

				<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
					{#each CLASH_BOSSES as boss (boss.id)}
						{@const isSelected = selectedOpponent === boss.id}
						{@const isDefeated = clashStats.bossesDefeated.includes(boss.id)}
						<button
							type="button"
							aria-pressed={isSelected}
							onclick={() => selectOpponent(boss.id)}
							class={cn(
								'group relative flex cursor-pointer items-center gap-3.5 rounded-2xl border-2 border-b-4 p-3.5 text-left transition-all duration-150 hover:-translate-y-0.5 active:translate-y-0.5 active:border-b-2',
								isSelected
									? 'border-[#1899D6] bg-[#DDF4FF]/70 shadow-xs dark:border-[#1CB0F6] dark:bg-[#1CB0F6]/18'
									: 'border-slate-200 bg-white hover:border-[#1CB0F6]/60 dark:border-[#2B434E] dark:bg-[#131F24]/80'
							)}
						>
							<div
								class="grid size-15 shrink-0 place-items-center rounded-xl border-2 border-slate-200 bg-[#F7F7F7] dark:border-[#2B434E] dark:bg-[#131F24]"
							>
								<PixelSprite matrix={BOSS_SPRITES[boss.id][0]} scale={2} flipX={true} />
							</div>

							<div class="min-w-0 flex-1">
								<div class="flex items-center justify-between gap-1.5">
									<p class="truncate font-mono text-xs font-black text-foreground uppercase">
										{boss.displayName}
									</p>
									<span class="shrink-0 font-mono text-[0.65rem] font-black text-muted-foreground">
										LV.{boss.level}
									</span>
								</div>
								<p class="truncate text-xs font-bold text-[#1899D6] dark:text-[#66D1FF]">
									{boss.subjectSubtitle}
								</p>
								<div class="mt-1.5 flex flex-wrap items-center gap-1.5">
									<span
										class="rounded-md border border-[#FF4B4B]/35 bg-[#FFDFE0]/80 px-1.5 py-0.5 font-mono text-[0.62rem] font-black text-[#C62828] uppercase dark:border-[#FF4B4B]/40 dark:bg-[#FF4B4B]/18 dark:text-[#FF8A8A]"
									>
										{boss.signatureMove}
									</span>
									{#if isDefeated}
										<span
											class="inline-flex items-center gap-0.5 rounded-md border border-[#46A302]/40 bg-[#D7FFB8] px-1.5 py-0.5 text-[0.62rem] font-extrabold text-[#3F8D02] uppercase dark:border-[#58CC02]/40 dark:bg-[#58CC02]/20 dark:text-[#7BE328]"
										>
											<CheckCircle2 class="size-2.5" strokeWidth={3} /> Defeated
										</span>
									{/if}
								</div>
							</div>
						</button>
					{/each}

					<!-- 6th Card: Final Exam Gauntlet -->
					<button
						type="button"
						aria-pressed={selectedOpponent === 'gauntlet'}
						onclick={() => selectOpponent('gauntlet')}
						class={cn(
							'group relative flex cursor-pointer items-center gap-3.5 rounded-2xl border-2 border-b-4 p-3.5 text-left transition-all duration-150 hover:-translate-y-0.5 active:translate-y-0.5 active:border-b-2',
							selectedOpponent === 'gauntlet'
								? 'border-[#E5A000] bg-[#FFF5CC]/85 shadow-xs dark:border-[#FFC800] dark:bg-[#FFC800]/18'
								: 'border-slate-200 bg-white hover:border-[#FFC800]/70 dark:border-[#2B434E] dark:bg-[#131F24]/80'
						)}
					>
						<div
							class="grid size-15 shrink-0 place-items-center rounded-xl border-2 border-[#E5B400]/50 bg-[#FFF5CC] dark:border-[#FFC800]/45 dark:bg-[#FFC800]/15"
						>
							<PixelSprite
								matrix={CROSSED_GAVELS_SPRITE}
								scale={3}
								inkOverride="#C96B00"
								midOverride="#FFC800"
							/>
						</div>

						<div class="min-w-0 flex-1">
							<div class="flex items-center justify-between gap-1.5">
								<p class="truncate font-mono text-xs font-black text-foreground uppercase">
									Final Exam Gauntlet
								</p>
								<span class="shrink-0 font-mono text-[0.65rem] font-black text-[#C96B00] dark:text-[#FFD633]">
									LV.99
								</span>
							</div>
							<p class="truncate text-xs font-bold text-[#946200] dark:text-[#FFD633]">
								All 5 Categories · Chaos Mode
							</p>
							<div class="mt-1.5 flex flex-wrap items-center gap-1.5">
								<span
									class="inline-flex items-center gap-1 rounded-md border border-[#E07D00]/40 bg-[#FFF4E5] px-1.5 py-0.5 font-mono text-[0.62rem] font-black text-[#C96B00] uppercase dark:border-[#FF9600]/40 dark:bg-[#FF9600]/20 dark:text-[#FFAD33]"
								>
									<Flame class="size-2.5" strokeWidth={2.75} /> Boss swaps every 3 turns!
								</span>
								{#if clashStats.gauntletWins > 0}
									<span
										class="rounded-md bg-[#58CC02]/20 px-1.5 py-0.5 font-mono text-[0.62rem] font-black text-[#3F8D02] dark:text-[#7BE328]"
									>
										{clashStats.gauntletWins}W
									</span>
								{/if}
							</div>
						</div>
					</button>
				</div>
			</section>

			<!-- Step 2: Question Source Toggle & Deck Selector -->
			<section
				aria-label="Choose question source"
				class="flex flex-col gap-4 rounded-3xl border-2 border-b-4 border-slate-200 bg-card p-4 sm:p-6 dark:border-[#2B434E]"
			>
				<div class="flex flex-wrap items-center justify-between gap-3">
					<div>
						<h2 class="label-caps text-[#8930C9] dark:text-[#DDA6FF]">2. Choose Question Source</h2>
						<p class="mt-0.5 text-xs font-semibold text-muted-foreground">
							Drill rapid-fire legal terms or battle with full subject MCQs &amp; your uploaded Custom Decks.
						</p>
					</div>

					<!-- Source Toggle Pills -->
					<div role="group" aria-label="Question source mode" class="flex flex-wrap items-center gap-2">
						<button
							type="button"
							aria-pressed={sourceMode === 'terms'}
							onclick={() => (sourceMode = 'terms')}
							class={cn(
								'inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-b-4 px-4 text-xs font-extrabold tracking-wide uppercase transition-all active:translate-y-0.5 active:border-b-2',
								sourceMode === 'terms'
									? 'border-[#8930C9] bg-[#A55EEA] text-white'
									: 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[#2B434E] dark:bg-[#131F24] dark:text-slate-300'
							)}
						>
							<Zap class="size-3.5" strokeWidth={2.75} /> Quick Terms
						</button>

						<button
							type="button"
							aria-pressed={sourceMode === 'mcqs'}
							onclick={() => {
								sourceMode = 'mcqs';
								if (!userPinnedMcqBank) {
									selectedMcqBank =
										selectedOpponent === 'gauntlet'
											? 'all'
											: CLASH_BOSS_MAP[selectedOpponent].defaultSubjectId;
								}
							}}
							class={cn(
								'inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-b-4 px-4 text-xs font-extrabold tracking-wide uppercase transition-all active:translate-y-0.5 active:border-b-2',
								sourceMode === 'mcqs'
									? 'border-[#1899D6] bg-[#1CB0F6] text-white'
									: 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[#2B434E] dark:bg-[#131F24] dark:text-slate-300'
							)}
						>
							<Layers class="size-3.5" strokeWidth={2.75} /> Full MCQs / Custom Decks
						</button>
					</div>
				</div>

				{#if sourceMode === 'terms'}
					<div
						class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-slate-200/90 bg-slate-50/75 px-4 py-3 text-xs font-bold text-slate-700 dark:border-[#2B434E] dark:bg-[#131F24]/75 dark:text-slate-200"
					>
						<div class="flex items-center gap-2.5">
							<Sparkles class="size-4 shrink-0 text-[#A55EEA] dark:text-[#DDA6FF]" strokeWidth={2.5} />
							<span>
								Generates 4 moves per turn (1 correct term + 3 unique same-category distractors) from
								<strong>{activeDeckLabel}</strong>.
							</span>
						</div>
						<span class="rounded-full bg-[#F3E8FF] px-2.5 py-0.5 font-mono text-[0.72rem] font-black text-[#8930C9] dark:bg-[#CE82FF]/20 dark:text-[#DDA6FF]">
							{setupDeckPool.length} TERMS READY
						</span>
					</div>
				{:else}
					<div class="flex flex-col gap-3 rounded-2xl border-2 border-slate-200/90 bg-slate-50/75 p-4 dark:border-[#2B434E] dark:bg-[#131F24]/75">
						<div class="flex flex-wrap items-center gap-3">
							<label class="flex w-full min-w-0 flex-1 flex-col gap-1 text-[0.7rem] font-extrabold tracking-wider text-muted-foreground uppercase sm:min-w-[16rem]">
								<span>Select Built-In Subject or Custom Deck</span>
								<select
									aria-label="Select built-in subject MCQ bank or custom deck"
									value={selectedMcqBank}
									onchange={(e) => {
										selectedMcqBank = e.currentTarget.value;
										userPinnedMcqBank = true;
									}}
									class="h-10 w-full cursor-pointer rounded-xl border-2 border-slate-200 bg-white px-3 text-xs font-extrabold text-foreground dark:border-[#2B434E] dark:bg-[#1A2C34]"
								>
									<optgroup label={`Built-In Subject Banks (${resolvedMcqsShort})`}>
										<option value="all">
											All Built-In Subjects ({loadedBuiltInMcqs.length} MCQs)
										</option>
										{#each builtInSubjectOptions as subj (subj.subjectId)}
											<option value={subj.subjectId}>
												{subj.label} ({subj.totalCount} MCQs)
											</option>
										{/each}
									</optgroup>
									{#if customDecksStore.decks.length > 0}
										<optgroup label="Custom Uploaded Mock Decks (Local IndexedDB)">
											{#each customDecksStore.decks as deck (deck.id)}
												<option value={`custom::${deck.id}`}>
													★ {deck.title} ({deck.questions.length} Custom MCQs)
												</option>
											{/each}
										</optgroup>
									{/if}
								</select>
							</label>

							{#if !isCustomBankSelected}
								<div class="flex flex-col gap-1">
									<span class="text-[0.7rem] font-extrabold tracking-wider text-muted-foreground uppercase">
										Exam Scope
									</span>
									<div class="flex items-center gap-1.5">
										<button
											type="button"
											aria-pressed={mcqSubsetFilter === 'all'}
											onclick={() => (mcqSubsetFilter = 'all')}
											class={cn(
												'h-10 cursor-pointer rounded-xl border-2 px-3 text-xs font-extrabold uppercase transition-colors',
												mcqSubsetFilter === 'all'
													? 'border-[#1899D6] bg-[#DDF4FF] text-[#1899D6] dark:border-[#1CB0F6] dark:bg-[#1CB0F6]/20 dark:text-[#66D1FF]'
													: 'border-slate-200 bg-white text-slate-600 dark:border-[#2B434E] dark:bg-[#1A2C34] dark:text-slate-300'
											)}
										>
											All Bank
										</button>
										<button
											type="button"
											aria-pressed={mcqSubsetFilter === 'mock_finals'}
											onclick={() => (mcqSubsetFilter = 'mock_finals')}
											class={cn(
												'h-10 cursor-pointer rounded-xl border-2 px-3 text-xs font-extrabold uppercase transition-colors',
												mcqSubsetFilter === 'mock_finals'
													? 'border-[#E5A000] bg-[#FFF5CC] text-[#946200] dark:border-[#FFC800] dark:bg-[#FFC800]/20 dark:text-[#FFD633]'
													: 'border-slate-200 bg-white text-slate-600 dark:border-[#2B434E] dark:bg-[#1A2C34] dark:text-slate-300'
											)}
										>
											★ Mock &amp; Finals
										</button>
									</div>
								</div>
							{/if}
						</div>

						<!-- Quick Chips for Saved Custom Uploaded Decks -->
						{#if customDecksStore.decks.length > 0}
							<div class="flex flex-wrap items-center gap-1.5 border-t border-slate-200/80 pt-2.5 dark:border-[#2B434E]">
								<span class="mr-1 inline-flex items-center gap-1 text-[0.68rem] font-extrabold tracking-wider text-[#C96B00] uppercase dark:text-[#FFAD33]">
									<Upload class="size-3" strokeWidth={2.5} /> Your Custom Decks:
								</span>
								{#each customDecksStore.decks as deck (deck.id)}
									{@const val = `custom::${deck.id}`}
									<button
										type="button"
										aria-pressed={selectedMcqBank === val}
										onclick={() => {
											selectedMcqBank = val;
											userPinnedMcqBank = true;
										}}
										class={cn(
											'cursor-pointer rounded-xl border-2 px-2.5 py-1 text-[0.7rem] font-extrabold transition-all',
											selectedMcqBank === val
												? 'border-[#E07D00] bg-[#FF9600] text-white'
												: 'border-slate-200 bg-white text-slate-700 hover:border-[#FF9600]/60 dark:border-[#2B434E] dark:bg-[#1A2C34] dark:text-slate-200'
										)}
									>
										{deck.title} ({deck.questions.length})
									</button>
								{/each}
							</div>
						{:else}
							<p class="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
								<BookOpen class="size-3.5 shrink-0 text-[#FF9600]" strokeWidth={2.5} />
								No locally saved Custom Mock Decks yet — upload a reviewer on
								<a href="/" class="font-extrabold text-[#1CB0F6] underline">Home</a> to clash with your own questions.
							</p>
						{/if}
					</div>
				{/if}

				<!-- Battle Launch Footer -->
				<div class="flex flex-wrap items-center justify-between gap-3 border-t-2 border-slate-100 pt-4 dark:border-[#2B434E]">
					<div class="flex flex-wrap items-center gap-2 text-xs font-extrabold text-muted-foreground">
						<span class="inline-flex items-center gap-1.5 rounded-xl border-2 border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-foreground dark:border-[#2B434E] dark:bg-[#131F24]">
							{#if loadingMcqs && !isCustomBankSelected}
								<Loader2 class="size-3.5 animate-spin text-[#1CB0F6]" /> Loading MCQs…
							{:else}
								{setupDeckPool.length} questions ready
							{/if}
						</span>
						<span class="hidden sm:inline">·</span>
						<span class="text-xs font-bold">
							VS. <strong class="text-foreground">{selectedOpponent === 'gauntlet' ? 'FINAL EXAM GAUNTLET' : CLASH_BOSS_MAP[selectedOpponent].nameplate}</strong>
						</span>
					</div>

					<button
						type="button"
						disabled={(loadingMcqs && !isCustomBankSelected) || setupDeckPool.length === 0}
						onclick={() => void startClash()}
						class="inline-flex h-12 cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-b-4 border-[#1899D6] bg-[#1CB0F6] px-7 text-sm font-extrabold tracking-wide text-white uppercase transition-all hover:bg-[#18A2E4] active:translate-y-0.5 active:border-b-2 disabled:cursor-not-allowed disabled:opacity-50"
					>
						<Swords class="size-4" strokeWidth={2.75} />
						Start Juris Clash!
					</button>
				</div>
			</section>
		</div>
	{:else}
		<!-- ===================================================================== -->
		<!-- 8-BIT POKEMON-STYLE BATTLE ARENA                                      -->
		<!-- ===================================================================== -->
		<section
			aria-label="Juris Clash 8-bit battle arena"
			class={cn(
				'overflow-hidden rounded-3xl border-[3px] border-[#535353] bg-[#F7F7F7] text-[#535353] shadow-lg dark:border-[#E5E7EB] dark:bg-[#131F24] dark:text-[#E5E7EB]',
				arenaShake === 'crit' && 'clash-shake-crit',
				arenaShake === 'hit' && 'clash-shake-hit'
			)}
		>
			<!-- Retro Top HUD Strip -->
			<div
				class="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#535353]/30 bg-[#EFEFEF] px-3.5 py-2 sm:px-5 dark:border-[#E5E7EB]/25 dark:bg-[#192A31]"
			>
				<div class="flex flex-wrap items-center gap-2">
					<span class="font-pixel text-[0.62rem] tracking-wider uppercase sm:text-[0.68rem]">
						TURN {turnNumber}
					</span>
					<span class="opacity-40">|</span>
					<span class="font-hud text-[0.7rem] font-extrabold uppercase opacity-80">
						{activeDeckLabel}
					</span>
					{#if isGauntlet && battlePhase !== 'victory' && battlePhase !== 'defeat'}
						<span
							class="rounded border border-[#E07D00] bg-[#FFF4E5] px-2 py-0.5 font-hud text-[0.65rem] font-black text-[#C96B00] uppercase dark:border-[#FF9600]/60 dark:bg-[#FF9600]/20 dark:text-[#FFAD33]"
						>
							GAUNTLET · SWAP IN {turnsUntilGauntletSwap}
						</span>
					{/if}
				</div>

				<div class="flex items-center gap-2">
					<span class="font-hud text-[0.7rem] font-extrabold tabular-nums opacity-85">
						ACC {correctAnswers}/{questionsAnswered} ({accuracyPct}%)
					</span>
					<button
						type="button"
						onclick={returnToSetup}
						class="cursor-pointer rounded-lg border-2 border-[#535353]/40 bg-[#F7F7F7] px-2.5 py-1 font-hud text-[0.65rem] font-extrabold uppercase transition-colors hover:bg-[#535353] hover:text-[#F7F7F7] dark:border-[#E5E7EB]/40 dark:bg-[#131F24] dark:hover:bg-[#E5E7EB] dark:hover:text-[#131F24]"
					>
						Setup
					</button>
					<button
						type="button"
						onclick={toggleMute}
						aria-label={muted ? 'Unmute clash audio' : 'Mute clash audio'}
						class="grid size-7 cursor-pointer place-items-center rounded-lg border-2 border-[#535353]/40 bg-[#F7F7F7] transition-colors hover:opacity-85 dark:border-[#E5E7EB]/40 dark:bg-[#131F24]"
					>
						{#if muted}
							<VolumeX class="size-3.5" strokeWidth={2.5} />
						{:else}
							<Volume2 class="size-3.5" strokeWidth={2.5} />
						{/if}
					</button>
				</div>
			</div>

			<!-- Classic Diagonal Battle Stage -->
			<div class="clash-stage relative grid grid-cols-1 gap-4 px-4 py-5 sm:min-h-[296px] sm:grid-cols-2 sm:gap-y-2 sm:px-7 sm:py-6">
				<!-- TOP-LEFT: Boss Status HUD Plate -->
				<div class="order-1 flex items-start justify-start">
					<div
						class="w-full max-w-[20rem] rounded-xl border-[3px] border-[#535353] bg-[#F7F7F7] p-3 shadow-[4px_4px_0px_rgba(83,83,83,0.28)] dark:border-[#E5E7EB] dark:bg-[#192A31] dark:shadow-[4px_4px_0px_rgba(0,0,0,0.45)]"
					>
						<div class="flex items-baseline justify-between gap-2">
							<span class="font-pixel truncate text-[0.68rem] leading-tight uppercase sm:text-xs">
								{activeBoss.nameplate}
							</span>
							<span class="font-pixel shrink-0 text-[0.62rem] opacity-80">
								LV.{activeBoss.level}
							</span>
						</div>
						<p class="mt-1 font-hud text-[0.65rem] font-extrabold tracking-wide uppercase opacity-70">
							{activeBoss.subjectSubtitle}
						</p>

						<!-- Segmented 8-Bit Boss HP Bar -->
						<div class="mt-2.5 flex items-center gap-2">
							<span
								class="rounded bg-[#535353] px-1.5 py-0.5 font-pixel text-[0.55rem] text-[#F7F7F7] dark:bg-[#E5E7EB] dark:text-[#131F24]"
							>
								HP
							</span>
							<div
								role="progressbar"
								aria-label={`${activeBoss.displayName} HP`}
								aria-valuenow={bossHp}
								aria-valuemin={0}
								aria-valuemax={BOSS_MAX_HP}
								class="relative h-4 flex-1 overflow-hidden border-2 border-[#535353] bg-[#E2E2E2] dark:border-[#E5E7EB] dark:bg-[#0D161A]"
							>
								<div
									class={cn('h-full transition-all duration-400 ease-out', bossHpColorClass)}
									style={`width: ${bossHpPct}%;`}
								></div>
								<!-- 8-bit segment dividers -->
								<div
									class="pointer-events-none absolute inset-0 grid grid-cols-10"
									aria-hidden="true"
								>
									{#each Array(10) as _, idx (idx)}
										<span class="border-r border-black/15 last:border-r-0 dark:border-black/35"></span>
									{/each}
								</div>
							</div>
							<span class="font-hud w-14 text-right text-xs font-black tabular-nums">
								{bossHp}/{BOSS_MAX_HP}
							</span>
						</div>
					</div>
				</div>

				<!-- TOP-RIGHT: Enemy Platform & Scaled Boss Sprite -->
				<div class="order-2 relative flex min-h-[126px] items-end justify-end pr-2 sm:min-h-[140px] sm:pr-6">
					<!-- Retro Battle Pedestal -->
					<div
						class="pointer-events-none absolute right-0 bottom-0 h-8 w-44 rounded-[50%] border-2 border-[#535353]/45 bg-[#E4E4E4] sm:right-3 sm:w-52 dark:border-[#E5E7EB]/35 dark:bg-[#1E333D]"
						aria-hidden="true"
					></div>

					<!-- Boss Floating Damage Popup -->
					{#if damagePopup && damagePopup.target === 'boss'}
						{#key damagePopup.key}
							<div
								class={cn(
									'clash-dmg-pop pointer-events-none absolute top-0 right-6 z-20 rounded-lg border-2 px-2.5 py-1 font-pixel text-[0.65rem] shadow-md sm:right-10',
									damagePopup.isCrit
										? 'border-[#946200] bg-[#FFC800] text-[#1E293B]'
										: 'border-[#535353] bg-[#F7F7F7] text-[#535353] dark:border-[#E5E7EB] dark:bg-[#131F24] dark:text-[#E5E7EB]'
								)}
							>
								{damagePopup.text}
							</div>
						{/key}
					{/if}

					<!-- 8-Bit Golden Pixel Burst on Critical Hit -->
					{#if showCritBurst}
						<div class="pointer-events-none absolute right-10 bottom-10 z-20 size-24" aria-hidden="true">
							<span class="crit-spark crit-spark-1"></span>
							<span class="crit-spark crit-spark-2"></span>
							<span class="crit-spark crit-spark-3"></span>
							<span class="crit-spark crit-spark-4"></span>
							<span class="crit-spark crit-spark-5"></span>
							<span class="crit-spark crit-spark-6"></span>
						</div>
					{/if}

					<div
						class={cn(
							'relative z-10 mr-8 mb-3 transition-transform sm:mr-14',
							bossAnim === 'idle' && 'clash-idle-bob',
							bossAnim === 'hurt' && 'clash-boss-hurt',
							bossAnim === 'lunge' && 'clash-boss-lunge',
							bossAnim === 'faint' && 'clash-boss-faint'
						)}
					>
						<PixelSprite
							matrix={bossSpriteMatrix}
							scale={4}
							flipX={true}
							inkOverride={bossAnim === 'hurt' ? (showCritBurst ? '#FFC800' : '#FF4B4B') : undefined}
							ariaLabel={`${activeBoss.displayName} 8-bit boss sprite`}
						/>
					</div>
				</div>

				<!-- BOTTOM-LEFT: Player Platform & Juris Lord Sprite -->
				<div class="order-3 relative flex min-h-[116px] items-end justify-start pl-2 sm:min-h-[132px] sm:pl-6">
					<!-- Retro Battle Pedestal -->
					<div
						class="pointer-events-none absolute bottom-0 left-0 h-8 w-44 rounded-[50%] border-2 border-[#535353]/45 bg-[#E4E4E4] sm:left-3 sm:w-52 dark:border-[#E5E7EB]/35 dark:bg-[#1E333D]"
						aria-hidden="true"
					></div>

					<!-- Player Grade Drop Popup -->
					{#if damagePopup && damagePopup.target === 'player'}
						{#key damagePopup.key}
							<div
								class="clash-dmg-pop pointer-events-none absolute top-0 left-6 z-20 rounded-lg border-2 border-[#EA2B2B] bg-[#FF4B4B] px-2.5 py-1 font-pixel text-[0.6rem] text-white shadow-md sm:left-10"
							>
								{damagePopup.text}
							</div>
						{/key}
					{/if}

					<div
						class={cn(
							'relative z-10 mb-3 ml-9 transition-transform sm:ml-14',
							playerAnim === 'idle' && 'clash-idle-bob-player',
							playerAnim === 'lunge' && 'clash-player-lunge',
							playerAnim === 'hurt' && 'clash-player-hurt'
						)}
					>
						<PixelSprite
							matrix={playerSpriteMatrix}
							scale={4}
							inkOverride={playerAnim === 'hurt' ? '#FF4B4B' : undefined}
							ariaLabel="Juris Lord 8-bit knight sprite"
						/>
					</div>
				</div>

				<!-- BOTTOM-RIGHT: Player Grade Meter & Motion to Quash Charge Box -->
				<div class="order-4 flex items-end justify-end">
					<div
						class="w-full max-w-[21rem] rounded-xl border-[3px] border-[#535353] bg-[#F7F7F7] p-3 shadow-[4px_4px_0px_rgba(83,83,83,0.28)] dark:border-[#E5E7EB] dark:bg-[#192A31] dark:shadow-[4px_4px_0px_rgba(0,0,0,0.45)]"
					>
						<div class="flex flex-wrap items-baseline justify-between gap-1.5">
							<span class="font-pixel text-[0.68rem] uppercase sm:text-xs">JURIS LORD</span>
							<span
								class={cn(
									'rounded px-1.5 py-0.5 font-hud text-[0.66rem] font-black uppercase',
									gradeTier.tone === 'safe' && 'bg-[#D7FFB8] text-[#3F8D02] dark:bg-[#58CC02]/25 dark:text-[#7BE328]',
									gradeTier.tone === 'lime' && 'bg-[#E5F9CC] text-[#46A302] dark:bg-[#84CC16]/25 dark:text-[#BEF264]',
									gradeTier.tone === 'gold' && 'bg-[#FFF5CC] text-[#946200] dark:bg-[#FFC800]/25 dark:text-[#FFD633]',
									gradeTier.tone === 'danger' && 'bg-[#FFF4E5] text-[#C96B00] dark:bg-[#FF9600]/25 dark:text-[#FFAD33]',
									(gradeTier.tone === 'critical' || gradeTier.tone === 'failed') &&
										'animate-pulse bg-[#FFDFE0] text-[#EA2B2B] dark:bg-[#FF4B4B]/25 dark:text-[#FF7C7C]'
								)}
							>
								GRADE {gradeTier.fullLabel}
							</span>
						</div>

						<!-- 5-Segment Grade Meter (Player HP) -->
						<div class="mt-2 flex items-center gap-2">
							<span class="font-pixel text-[0.52rem] opacity-75">GRD</span>
							<div
								role="progressbar"
								aria-label="Juris Lord Grade Meter"
								aria-valuenow={playerHp}
								aria-valuemin={0}
								aria-valuemax={PLAYER_MAX_HP}
								class="grid flex-1 grid-cols-5 gap-1"
							>
								{#each Array(PLAYER_MAX_HP) as _, segIdx (segIdx)}
									{@const filled = segIdx < playerHp}
									<div
										class={cn(
											'h-3.5 border-2 border-[#535353] transition-all duration-300 dark:border-[#E5E7EB]',
											filled
												? playerHp >= 4
													? 'bg-[#58CC02]'
													: playerHp === 3
														? 'bg-[#FFC800]'
														: playerHp === 2
															? 'bg-[#FF9600]'
															: 'bg-[#FF4B4B]'
												: 'bg-[#E2E2E2]/70 opacity-45 dark:bg-[#0D161A]'
										)}
									></div>
								{/each}
							</div>
							<span class="font-hud w-8 text-right text-[0.72rem] font-black tabular-nums">
								{playerHp}/{PLAYER_MAX_HP}
							</span>
						</div>

						<!-- 3-Segment Motion to Quash Meter (Crit Charge) -->
						<div class="mt-2.5 flex items-center gap-2 border-t border-[#535353]/20 pt-2 dark:border-[#E5E7EB]/20">
							<span class="font-pixel text-[0.5rem] uppercase opacity-75">QUASH</span>
							<div class="grid flex-1 grid-cols-3 gap-1">
								{#each Array(QUASH_MAX_CHARGE) as _, qIdx (qIdx)}
									{@const charged = qIdx < quashCharge}
									<div
										class={cn(
											'h-3 border-2 border-[#535353] transition-all duration-300 dark:border-[#E5E7EB]',
											charged
												? quashCharge >= QUASH_MAX_CHARGE
													? 'animate-pulse bg-[#FFC800] shadow-[0_0_8px_rgba(255,200,0,0.85)]'
													: 'bg-[#FFC800]'
												: 'bg-[#E2E2E2]/70 opacity-45 dark:bg-[#0D161A]'
										)}
									></div>
								{/each}
							</div>
							<span
								class={cn(
									'font-hud w-16 text-right text-[0.65rem] font-black uppercase tabular-nums',
									quashCharge >= QUASH_MAX_CHARGE
										? 'text-[#B57B00] dark:text-[#FFD633]'
										: 'opacity-75'
								)}
							>
								{quashCharge >= QUASH_MAX_CHARGE ? '3/3 READY!' : `${quashCharge}/${QUASH_MAX_CHARGE}`}
							</span>
						</div>
					</div>
				</div>
			</div>

			<!-- ================================================================= -->
			<!-- LOWER RPG DIALOGUE & MOVE DECK                                    -->
			<!-- ================================================================= -->
			<div class="border-t-[3px] border-[#535353] bg-white p-4 sm:p-5 dark:border-[#E5E7EB] dark:bg-[#192A31]">
				{#if battlePhase === 'victory' || battlePhase === 'defeat'}
					<!-- VICTORY / DEFEAT SUMMARY SCREEN -->
					<div class="flex flex-col gap-4">
						<div
							class={cn(
								'flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-b-4 p-4',
								battlePhase === 'victory'
									? 'border-[#46A302] bg-[#D7FFB8]/65 text-[#2E6B01] dark:border-[#58CC02] dark:bg-[#58CC02]/18 dark:text-[#A3F55C]'
									: 'border-[#EA2B2B] bg-[#FFDFE0]/75 text-[#B91C1C] dark:border-[#FF4B4B] dark:bg-[#FF4B4B]/18 dark:text-[#FCA5A5]'
							)}
						>
							<div class="flex flex-col gap-1">
								<span class="font-pixel text-[0.6rem] tracking-wider uppercase opacity-80">
									{battlePhase === 'victory' ? 'VICTORY · CASE DISMISSED' : 'DEFEAT · 5.0 RECITATION'}
								</span>
								<h2 class="font-pixel text-sm leading-relaxed sm:text-base">
									{battleLog}
								</h2>
							</div>

							{#if battlePhase === 'victory' && newlyUnlockedBosses.length > 0}
								<span
									class="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#E5B400] bg-[#FFF5CC] px-3 py-1.5 font-hud text-xs font-black text-[#946200] uppercase dark:border-[#FFC800] dark:bg-[#FFC800]/25 dark:text-[#FFD633]"
								>
									<Trophy class="size-4" strokeWidth={2.5} />
									+{newlyUnlockedBosses.length} Boss {newlyUnlockedBosses.length === 1 ? 'Trophy' : 'Trophies'} Unlocked!
								</span>
							{/if}
						</div>

						<!-- End-of-Clash Metrics -->
						<div class="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
							<div class="rounded-2xl border-2 border-slate-200 bg-slate-50 p-3 text-center dark:border-[#2B434E] dark:bg-[#131F24]">
								<p class="font-hud text-[0.65rem] font-extrabold uppercase opacity-70">Final Grade</p>
								<p class="mt-1 font-pixel text-base text-foreground">
									{battlePhase === 'defeat' ? '5.00' : gradeTier.grade}
								</p>
							</div>
							<div class="rounded-2xl border-2 border-slate-200 bg-slate-50 p-3 text-center dark:border-[#2B434E] dark:bg-[#131F24]">
								<p class="font-hud text-[0.65rem] font-extrabold uppercase opacity-70">Accuracy</p>
								<p class="mt-1 font-pixel text-base text-foreground">{accuracyPct}%</p>
								<p class="font-hud text-[0.65rem] font-bold opacity-70">
									{correctAnswers}/{questionsAnswered} right
								</p>
							</div>
							<div class="rounded-2xl border-2 border-slate-200 bg-slate-50 p-3 text-center dark:border-[#2B434E] dark:bg-[#131F24]">
								<p class="font-hud text-[0.65rem] font-extrabold uppercase opacity-70">
									{battlePhase === 'victory' ? 'Turns Taken' : 'Boss HP Left'}
								</p>
								<p class="mt-1 font-pixel text-base text-foreground">
									{battlePhase === 'victory' ? turnNumber : `${bossHp} HP`}
								</p>
							</div>
							<div class="rounded-2xl border-2 border-slate-200 bg-slate-50 p-3 text-center dark:border-[#2B434E] dark:bg-[#131F24]">
								<p class="font-hud text-[0.65rem] font-extrabold uppercase opacity-70">Bosses Defeated</p>
								<p class="mt-1 font-pixel text-base text-foreground">
									{clashStats.bossesDefeated.length}/{TOTAL_CLASH_BOSSES}
								</p>
							</div>
						</div>

						<!-- Missed Questions Review List -->
						{#if missedQuestions.length > 0}
							<div class="flex flex-col gap-2 rounded-2xl border-2 border-slate-200 bg-slate-50/90 p-3.5 dark:border-[#2B434E] dark:bg-[#131F24]">
								<div class="flex items-center justify-between gap-2">
									<h3 class="inline-flex items-center gap-1.5 font-hud text-xs font-black text-[#EA2B2B] uppercase dark:text-[#FF7C7C]">
										<ShieldAlert class="size-4" strokeWidth={2.5} />
										Missed Questions Review ({missedQuestions.length})
									</h3>
									<span class="font-hud text-[0.65rem] font-bold opacity-70">
										Study before your rematch
									</span>
								</div>

								<ul class="flex max-h-64 flex-col gap-2.5 overflow-y-auto pr-1">
									{#each missedQuestions as miss, idx (idx)}
										<li class="rounded-xl border-2 border-slate-200 bg-white p-3 text-xs dark:border-[#2B434E] dark:bg-[#1A2C34]">
											<div class="flex flex-wrap items-center justify-between gap-1.5">
												<span class="font-hud text-[0.65rem] font-black text-[#1899D6] uppercase dark:text-[#66D1FF]">
													Turn {miss.turn} · [{miss.categoryLabel}]
												</span>
												<span class="font-hud text-[0.65rem] font-bold opacity-70">
													vs. {miss.bossName}
												</span>
											</div>
											<p class="mt-1 font-sans text-[0.82rem] leading-snug font-extrabold text-foreground">
												{miss.prompt}
											</p>
											<p class="mt-1 font-sans text-xs font-bold text-[#C62828] dark:text-[#FCA5A5]">
												Your move: {miss.pickedLabel}
											</p>
											<p class="font-sans text-xs font-extrabold text-[#3F8D02] dark:text-[#86EFAC]">
												Correct answer: {miss.correctLabel}
											</p>
											{#if miss.explanation}
												<p class="mt-1 border-t border-slate-100 pt-1 font-sans text-xs leading-relaxed font-semibold text-muted-foreground dark:border-[#2B434E]">
													{miss.explanation}
												</p>
											{/if}
											{#if miss.legalBasis}
												<p class="mt-0.5 font-hud text-[0.68rem] font-bold text-muted-foreground">
													Basis: {miss.legalBasis}
												</p>
											{/if}
										</li>
									{/each}
								</ul>
							</div>
						{:else if battlePhase === 'victory'}
							<div
								class="flex items-center gap-2.5 rounded-2xl border-2 border-[#46A302]/40 bg-[#D7FFB8]/45 px-4 py-3 text-xs font-extrabold text-[#3F8D02] dark:border-[#58CC02]/40 dark:bg-[#58CC02]/15 dark:text-[#7BE328]"
							>
								<Sparkles class="size-4 shrink-0" strokeWidth={2.5} />
								Flawless 1.00 recitation! Zero missed questions in this clash.
							</div>
						{/if}

						<!-- Post-Clash Action Buttons -->
						<div class="flex flex-wrap items-center justify-between gap-2.5 pt-1">
							<div class="flex flex-wrap items-center gap-2">
								<button
									type="button"
									onclick={returnToSetup}
									class="inline-flex h-11 cursor-pointer items-center gap-2 rounded-2xl border-2 border-b-4 border-slate-200 bg-white px-4 text-xs font-extrabold tracking-wide text-slate-700 uppercase transition-all hover:bg-slate-50 active:translate-y-0.5 active:border-b-2 dark:border-[#2B434E] dark:bg-[#131F24] dark:text-slate-200"
								>
									Change Opponent
								</button>
								<a
									href="/arcade"
									class="inline-flex h-11 items-center gap-2 rounded-2xl border-2 border-b-4 border-slate-200 bg-white px-4 text-xs font-extrabold tracking-wide text-slate-700 uppercase no-underline transition-all hover:bg-slate-50 active:translate-y-0.5 active:border-b-2 dark:border-[#2B434E] dark:bg-[#131F24] dark:text-slate-200"
								>
									Back to Arcade
								</a>
							</div>

							<button
								type="button"
								onclick={() => void startClash()}
								class="inline-flex h-11 cursor-pointer items-center gap-2 rounded-2xl border-2 border-b-4 border-[#46A302] bg-[#58CC02] px-5 font-hud text-xs font-black tracking-wide text-white uppercase transition-all hover:bg-[#4EB802] active:translate-y-0.5 active:border-b-2"
							>
								<RotateCcw class="size-4" strokeWidth={2.75} /> [SPACE] Rematch
							</button>
						</div>
					</div>
				{:else if currentQuestion}
					<!-- ACTIVE COMBAT: RPG CLASH LOG + QUESTION + 2x2 MOVE GRID -->
					<div class="flex flex-col gap-4">
						<!-- RPG Battle Narration Banner -->
						<div
							role="status"
							aria-live="polite"
							class={cn(
								'rounded-xl border-2 px-3.5 py-2.5 font-hud text-xs leading-relaxed font-extrabold sm:text-[0.82rem]',
								lastTurnCrit
									? 'border-[#E5A000] bg-[#FFF5CC] text-[#7A4F00] dark:border-[#FFC800] dark:bg-[#FFC800]/20 dark:text-[#FFE066]'
									: lastTurnCorrect === true
										? 'border-[#46A302] bg-[#D7FFB8]/75 text-[#2E6B01] dark:border-[#58CC02] dark:bg-[#58CC02]/18 dark:text-[#9AF050]'
										: lastTurnCorrect === false
											? 'border-[#EA2B2B] bg-[#FFDFE0]/80 text-[#B91C1C] dark:border-[#FF4B4B] dark:bg-[#FF4B4B]/18 dark:text-[#FCA5A5]'
											: quashActiveThisTurn
												? 'border-[#E5A000] bg-[#FFF5CC]/85 text-[#946200] dark:border-[#FFC800] dark:bg-[#FFC800]/18 dark:text-[#FFD633]'
												: 'border-[#535353]/35 bg-[#F7F7F7] text-[#535353] dark:border-[#E5E7EB]/30 dark:bg-[#131F24] dark:text-[#E5E7EB]'
							)}
						>
							<span class="mr-1.5 opacity-70" aria-hidden="true">▶</span>{battleLog}
						</div>

						<!-- Active Question Box -->
						<div class="flex flex-col gap-2 rounded-2xl border-2 border-slate-200 bg-slate-50/70 p-3.5 sm:p-4 dark:border-[#2B434E] dark:bg-[#131F24]">
							<div class="flex flex-wrap items-center justify-between gap-2">
								<span class="rounded-md bg-[#535353] px-2 py-0.5 font-hud text-[0.64rem] font-black tracking-wider text-[#F7F7F7] uppercase dark:bg-[#E5E7EB] dark:text-[#131F24]">
									[{currentQuestion.categoryLabel}]
								</span>
								<span class="font-hud text-[0.68rem] font-bold text-muted-foreground">
									{currentQuestion.topicLabel}
								</span>
							</div>

							<p class="font-sans text-[0.95rem] leading-snug font-extrabold text-foreground sm:text-base">
								{currentQuestion.promptText}
							</p>

							{#if currentQuestion.subStatements.length > 0}
								<div class="mt-1 flex flex-col gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 font-sans text-xs font-bold text-slate-700 dark:border-[#2B434E] dark:bg-[#192A31] dark:text-slate-200">
									{#each currentQuestion.subStatements as stmt, si (si)}
										<p>{stmt}</p>
									{/each}
								</div>
							{/if}

							<!-- Immediate Learning Recap after Turn Resolves (Always on Wrong; concise doctrine note on Correct too) -->
							{#if battlePhase === 'turn_result'}
								<div
									class={cn(
										'mt-1.5 flex flex-col gap-1 rounded-xl border-2 px-3 py-2.5 text-xs',
										lastTurnCorrect
											? 'border-[#46A302]/35 bg-[#D7FFB8]/45 text-[#2E6B01] dark:border-[#58CC02]/35 dark:bg-[#58CC02]/12 dark:text-[#B9F67C]'
											: 'border-[#EA2B2B]/40 bg-[#FFDFE0]/55 text-[#991B1B] dark:border-[#FF4B4B]/45 dark:bg-[#FF4B4B]/15 dark:text-[#FECACA]'
									)}
								>
									<p class="font-hud text-[0.66rem] font-black uppercase">
										{lastTurnCorrect ? '✓ Doctrine Confirmed' : `✕ Correct Move: ${currentQuestion.correctLabel}`}
									</p>
									<p class="font-sans text-xs leading-relaxed font-bold text-foreground">
										{currentQuestion.explanationLine}
									</p>
									{#if currentQuestion.legalBasisLine}
										<p class="font-hud text-[0.68rem] font-bold opacity-80">
											Legal Basis: {currentQuestion.legalBasisLine}
										</p>
									{/if}
								</div>
							{/if}
						</div>

						<!-- 2x2 Move Grid + Motion to Quash Ultimate Slot -->
						<div
							class={cn(
								'grid grid-cols-1 gap-3',
								(quashCharge >= QUASH_MAX_CHARGE || quashActiveThisTurn) &&
									'lg:grid-cols-[minmax(0,1fr)_13.5rem]'
							)}
						>
							<div
								role="group"
								aria-label="Legal battle moves"
								class="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
							>
								{#each currentQuestion.choices as choice, idx (choice.id)}
									{@const isPicked = pickedChoiceId === choice.id}
									{@const revealState = battlePhase === 'turn_result'}
									{@const isRightRevealed = revealState && choice.isCorrect}
									{@const isWrongPicked = revealState && isPicked && !choice.isCorrect}
									<button
										type="button"
										disabled={battlePhase !== 'player_turn' || choice.eliminated}
										onclick={() => submitChoice(choice)}
										class={cn(
											'group relative flex min-h-[3.75rem] items-start gap-2.5 rounded-2xl border-2 border-b-4 px-3.5 py-3 text-left transition-all duration-150',
											choice.eliminated
												? 'cursor-not-allowed border-dashed border-slate-300 bg-slate-100/60 text-slate-400 line-through opacity-55 dark:border-[#2B434E] dark:bg-[#131F24]/50 dark:text-slate-500'
												: isRightRevealed
													? 'border-[#46A302] bg-[#58CC02] text-white shadow-xs'
													: isWrongPicked
														? 'border-[#EA2B2B] bg-[#FF4B4B] text-white'
														: battlePhase === 'player_turn'
															? 'cursor-pointer border-[#535353]/45 bg-[#F7F7F7] text-foreground hover:-translate-y-0.5 hover:border-[#1CB0F6] hover:bg-[#DDF4FF]/65 active:translate-y-0.5 active:border-b-2 dark:border-[#36525f] dark:bg-[#131F24] dark:hover:border-[#1CB0F6] dark:hover:bg-[#1CB0F6]/15'
															: 'cursor-default border-slate-200 bg-slate-50 text-muted-foreground opacity-75 dark:border-[#2B434E] dark:bg-[#131F24]'
										)}
									>
										<span
											class={cn(
												'mt-0.5 inline-grid size-6 shrink-0 place-items-center rounded-lg border-2 font-hud text-[0.7rem] font-black',
												isRightRevealed || isWrongPicked
													? 'border-white/50 bg-white/20 text-white'
													: choice.eliminated
														? 'border-slate-300 bg-slate-200 text-slate-500 dark:border-[#2B434E] dark:bg-[#1A2C34]'
														: 'border-[#535353]/35 bg-white text-[#535353] group-hover:border-[#1899D6] group-hover:text-[#1899D6] dark:border-[#E5E7EB]/30 dark:bg-[#1A2C34] dark:text-[#E5E7EB]'
											)}
										>
											{choice.letter}
										</span>
										<span class="flex-1 font-sans text-xs leading-snug font-extrabold sm:text-[0.84rem]">
											{choice.label}
										</span>
										{#if choice.eliminated}
											<span class="shrink-0 rounded bg-[#FFC800]/25 px-1.5 py-0.5 font-hud text-[0.58rem] font-black text-[#946200] uppercase no-underline dark:text-[#FFD633]">
												QUASHED
											</span>
										{:else if battlePhase === 'player_turn'}
											<span class="hidden shrink-0 font-hud text-[0.6rem] font-bold opacity-45 sm:inline">
												[{idx + 1}]
											</span>
										{/if}
									</button>
								{/each}
							</div>

							<!-- Glowing Bee Gold MOTION TO QUASH Ultimate Button (when 3/3 Charged or Active) -->
							{#if quashCharge >= QUASH_MAX_CHARGE || quashActiveThisTurn}
								<button
									type="button"
									disabled={battlePhase !== 'player_turn' || quashActiveThisTurn}
									onclick={activateMotionToQuash}
									class={cn(
										'flex flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-b-4 px-4 py-3 text-center transition-all',
										quashActiveThisTurn
											? 'cursor-default border-[#C96B00] bg-[#FFF5CC] text-[#946200] dark:border-[#FFC800] dark:bg-[#FFC800]/22 dark:text-[#FFE066]'
											: battlePhase === 'player_turn'
												? 'quash-glow cursor-pointer border-[#C98A00] bg-[#FFC800] text-[#1E293B] hover:brightness-103 active:translate-y-0.5 active:border-b-2'
												: 'cursor-not-allowed border-[#C98A00]/60 bg-[#FFC800]/60 text-[#1E293B]/75'
									)}
								>
									<span class="inline-flex items-center gap-1 font-pixel text-[0.62rem] leading-tight uppercase">
										<Zap class="size-4 fill-current" strokeWidth={2.5} />
										{quashActiveThisTurn ? 'QUASH ACTIVE!' : 'MOTION TO QUASH'}
									</span>
									<span class="font-hud text-[0.68rem] leading-tight font-extrabold opacity-90">
										{quashActiveThisTurn
											? '50/50 active · 2.5× CRIT primed!'
											: '50/50 Lifeline + 2.5× CRIT [Q]'}
									</span>
								</button>
							{/if}
						</div>

						<!-- Footer Row: Keyboard Hints or Next Turn CTA -->
						<div class="flex flex-wrap items-center justify-between gap-2 pt-0.5">
							<span class="font-hud text-[0.68rem] font-bold text-muted-foreground">
								{#if battlePhase === 'player_turn'}
									Keys: <kbd class="rounded border border-slate-300 bg-slate-100 px-1 py-0.5 text-[0.62rem] dark:border-[#2B434E] dark:bg-[#131F24]">A–D</kbd> or <kbd class="rounded border border-slate-300 bg-slate-100 px-1 py-0.5 text-[0.62rem] dark:border-[#2B434E] dark:bg-[#131F24]">1–4</kbd>
									{#if quashCharge >= QUASH_MAX_CHARGE && !quashActiveThisTurn}
										· <kbd class="rounded border border-[#E5B400] bg-[#FFF5CC] px-1 py-0.5 text-[0.62rem] text-[#946200] dark:bg-[#FFC800]/20 dark:text-[#FFD633]">Q</kbd> Motion to Quash!
									{/if}
								{:else if battlePhase === 'turn_result'}
									Press Space, Enter, or tap Next Turn to continue the clash.
								{:else}
									Resolving turn…
								{/if}
							</span>

							{#if battlePhase === 'turn_result'}
								<button
									type="button"
									onclick={proceedToNextTurn}
									class="inline-flex h-11 cursor-pointer items-center gap-2 rounded-2xl border-2 border-b-4 border-[#1899D6] bg-[#1CB0F6] px-5 font-hud text-xs font-black tracking-wide text-white uppercase transition-all hover:bg-[#18A2E4] active:translate-y-0.5 active:border-b-2"
								>
									[SPACE / TAP] Next Turn →
								</button>
							{/if}
						</div>
					</div>
				{/if}
			</div>
		</section>
	{/if}
</div>

<style>
	.font-pixel {
		font-family: 'Press Start 2P', 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
	}

	.font-hud {
		font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
	}

	.clash-stage {
		background-image:
			linear-gradient(
				to bottom,
				transparent 0%,
				transparent 56%,
				rgba(83, 83, 83, 0.06) 56%,
				rgba(83, 83, 83, 0.06) 100%
			),
			radial-gradient(rgba(83, 83, 83, 0.1) 1px, transparent 1px);
		background-size:
			100% 100%,
			12px 12px;
	}

	:global(.dark) .clash-stage {
		background-image:
			linear-gradient(
				to bottom,
				transparent 0%,
				transparent 56%,
				rgba(229, 231, 235, 0.04) 56%,
				rgba(229, 231, 235, 0.04) 100%
			),
			radial-gradient(rgba(229, 231, 235, 0.08) 1px, transparent 1px);
		background-size:
			100% 100%,
			12px 12px;
	}

	@keyframes clash-bob {
		0%,
		100% {
			transform: translateY(0);
		}
		50% {
			transform: translateY(-4px);
		}
	}

	.clash-idle-bob {
		animation: clash-bob 1.2s steps(2, end) infinite;
	}

	.clash-idle-bob-player {
		animation: clash-bob 1.35s steps(2, end) infinite;
	}

	@keyframes boss-hurt {
		0% {
			transform: translateX(0);
			opacity: 1;
		}
		20% {
			transform: translateX(12px) translateY(-4px);
			opacity: 0.35;
		}
		45% {
			transform: translateX(-8px);
			opacity: 1;
		}
		70% {
			transform: translateX(8px);
			opacity: 0.4;
		}
		100% {
			transform: translateX(0);
			opacity: 1;
		}
	}

	.clash-boss-hurt {
		animation: boss-hurt 0.4s steps(4, end);
	}

	@keyframes boss-lunge {
		0% {
			transform: translate(0, 0);
		}
		40% {
			transform: translate(-34px, 14px) scale(1.06);
		}
		100% {
			transform: translate(0, 0);
		}
	}

	.clash-boss-lunge {
		animation: boss-lunge 0.4s ease-out;
	}

	@keyframes boss-faint {
		0% {
			transform: translateY(0);
			opacity: 1;
		}
		100% {
			transform: translateY(44px);
			opacity: 0;
		}
	}

	.clash-boss-faint {
		animation: boss-faint 0.65s steps(6, end) forwards;
	}

	@keyframes player-lunge {
		0% {
			transform: translate(0, 0);
		}
		40% {
			transform: translate(34px, -14px) scale(1.06);
		}
		100% {
			transform: translate(0, 0);
		}
	}

	.clash-player-lunge {
		animation: player-lunge 0.38s ease-out;
	}

	@keyframes player-hurt {
		0% {
			transform: translateX(0);
			opacity: 1;
		}
		25% {
			transform: translateX(-10px);
			opacity: 0.35;
		}
		55% {
			transform: translateX(8px);
			opacity: 1;
		}
		80% {
			transform: translateX(-6px);
			opacity: 0.4;
		}
		100% {
			transform: translateX(0);
			opacity: 1;
		}
	}

	.clash-player-hurt {
		animation: player-hurt 0.42s steps(4, end);
	}

	@keyframes arena-crit-shake {
		0%,
		100% {
			transform: translate(0, 0);
		}
		15% {
			transform: translate(-6px, -4px);
		}
		30% {
			transform: translate(6px, 4px);
		}
		45% {
			transform: translate(-5px, 3px);
		}
		60% {
			transform: translate(5px, -3px);
		}
		75% {
			transform: translate(-3px, 2px);
		}
	}

	.clash-shake-crit {
		animation: arena-crit-shake 0.44s steps(6, end);
	}

	@keyframes arena-hit-shake {
		0%,
		100% {
			transform: translateX(0);
		}
		25% {
			transform: translateX(-4px);
		}
		55% {
			transform: translateX(4px);
		}
		80% {
			transform: translateX(-2px);
		}
	}

	.clash-shake-hit {
		animation: arena-hit-shake 0.3s ease-in-out;
	}

	@keyframes dmg-pop {
		0% {
			opacity: 0;
			transform: translateY(10px) scale(0.85);
		}
		25% {
			opacity: 1;
			transform: translateY(-4px) scale(1.06);
		}
		100% {
			opacity: 1;
			transform: translateY(-10px) scale(1);
		}
	}

	.clash-dmg-pop {
		animation: dmg-pop 0.45s ease-out forwards;
	}

	@keyframes quash-pulse {
		0%,
		100% {
			box-shadow: 0 0 0 0 rgba(255, 200, 0, 0.55);
		}
		50% {
			box-shadow: 0 0 0 8px rgba(255, 200, 0, 0);
		}
	}

	.quash-glow {
		animation: quash-pulse 1.5s ease-in-out infinite;
	}

	.crit-spark {
		position: absolute;
		top: 50%;
		left: 50%;
		width: 8px;
		height: 8px;
		background: #ffc800;
		border: 1px solid #946200;
		animation: spark-burst 0.48s steps(5, end) forwards;
	}
	.crit-spark-1 {
		--tx: -42px;
		--ty: -30px;
	}
	.crit-spark-2 {
		--tx: 44px;
		--ty: -28px;
	}
	.crit-spark-3 {
		--tx: -48px;
		--ty: 18px;
	}
	.crit-spark-4 {
		--tx: 46px;
		--ty: 22px;
	}
	.crit-spark-5 {
		--tx: 0px;
		--ty: -46px;
	}
	.crit-spark-6 {
		--tx: 14px;
		--ty: 36px;
	}

	@keyframes spark-burst {
		0% {
			opacity: 1;
			transform: translate(-50%, -50%) scale(1.2);
		}
		100% {
			opacity: 0;
			transform: translate(calc(-50% + var(--tx)), calc(-50% + var(--ty))) scale(0.4);
		}
	}
</style>
