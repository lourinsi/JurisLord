<script lang="ts">
	import {
		Filter,
		Gamepad2,
		Layers,
		Loader2,
		Percent,
		RotateCcw,
		Sparkles,
		Trophy,
		Volume2,
		VolumeX,
		Zap
	} from '@lucide/svelte';
	import Breadcrumbs from '$lib/components/common/Breadcrumbs.svelte';
	import ArcadeInGameNav from '$lib/components/arcade/ArcadeInGameNav.svelte';
	import {
		JURIS_RUN_BEST_TERMS_KEY,
		JURIS_RUN_HI_SCORE_KEY
	} from '$lib/config/arcadeGames';
	import { ACTIVE_SEMESTER, getSemesterMeta } from '$lib/config/semesters';
	import {
		BOSS_BY_CATEGORY,
		getEffectiveArcadeBosses,
		getEffectiveArcadeTerms,
		type ArcadePack,
		type BossProfile
	} from '$lib/data/arcadeTerms';
	import {
		buildArcadeDeckPool,
		buildCardWave,
		buildWeightedArcadeDeck,
		computeCardLikelihood,
		countMatchingTopicItems,
		getCardEffectiveWeight,
		getEffectiveArcadeMcqSemester,
		isMockOrFinalsMcq,
		loadArcadeMcqsForPack,
		SUBJECT_MAIN_LABELS,
		type ArcadeCard,
		type ArcadeDeckSource,
		type ArcadeMcqCard,
		type ArcadeLikelihoodFilter,
		type ArcadeSubjectOption,
		type ArcadeTopicFilterOption,
		type ArcadeWaveObstacle
	} from '$lib/arcadeMcqs';
	import {
		getArcadeMuted,
		playCollect,
		playCountdownTick,
		playGameOver,
		playJump,
		playSprintLaunch,
		playTrip,
		setArcadeMuted,
		silenceArcadeAudio
	} from '$lib/arcadeAudio';
	import {
		BOSS_SPRITES,
		CLOUD_SPRITE,
		CODAL_OBSTACLE_SPRITE,
		JURIS_JUMP,
		JURIS_RUN_1,
		JURIS_RUN_2,
		JURIS_TRIP,
		drawPixelBox,
		drawPixelText,
		drawSprite,
		getArcadePalette,
		measurePixelText
	} from '$lib/arcadeSprites';
	import { prefs } from '$lib/stores/prefs.svelte';
	import { userStorage } from '$lib/stores/storage.svelte';
	import { theme } from '$lib/stores/theme.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { formatWeightDelta, formatWeightMultiplier } from '$lib/unified-exam';
	import { cn } from '$lib/utils';

	const HI_SCORE_KEY = JURIS_RUN_HI_SCORE_KEY;
	const BEST_TERMS_KEY = JURIS_RUN_BEST_TERMS_KEY;
	const LOGICAL_H = 360;
	// Ground line raised to y=272 so underground MCQ floor plates have 88px of crisp multi-line height (y=272..360)
	const GROUND_Y = 272;

	const BASE_TERM_FLASH_DURATION = 5.0;
	const QUESTION_FLASH_LOCK = 1.0;

	type GamePhase = 'idle' | 'question_flash' | 'playing' | 'chomp' | 'gameover';

	interface PlateLayout {
		mode: 'pixel' | 'mono';
		fontPx: number;
		lineHeight: number;
		lines: string[];
		plateW: number;
		plateH: number;
		cachedW: number;
	}

	interface ObstacleEntity {
		uid: number;
		x: number;
		waveItem: ArcadeWaveObstacle;
		isTarget: boolean;
		resolved: boolean;
		plate?: PlateLayout;
	}

	interface Particle {
		x: number;
		y: number;
		vx: number;
		vy: number;
		size: number;
		life: number;
		maxLife: number;
		tone: 'ink' | 'mid';
	}

	interface FloatingPopup {
		x: number;
		y: number;
		vy: number;
		headline: string;
		life: number;
		maxLife: number;
		inverted?: boolean;
	}

	interface CloudEntity {
		x: number;
		y: number;
		speedFactor: number;
	}

	interface PebbleEntity {
		x: number;
		yOffset: number;
		w: number;
		h: number;
		tone: 'ink' | 'mid' | 'faint';
	}

	interface FatalMistakeRecap {
		kind: 'tripped' | 'missed';
		card: ArcadeCard;
		trippedLabel?: string;
		wantedCard?: ArcadeCard;
		syncedDelta?: number;
	}

	function readStoredInt(key: string): number {
		if (typeof localStorage === 'undefined') return 0;
		try {
			const n = Number(localStorage.getItem(key) ?? '0');
			return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
		} catch {
			return 0;
		}
	}

	function writeStoredInt(key: string, val: number): void {
		if (typeof localStorage === 'undefined') return;
		try {
			localStorage.setItem(key, String(Math.floor(val)));
		} catch {
			// Ignore private browsing / quota errors
		}
	}

	function padScore(n: number): string {
		return String(Math.max(0, Math.min(99999, Math.floor(n)))).padStart(5, '0');
	}

	// ---- Reactive UI State (Svelte 5 Runes) ----
	let selectedPack = $state<ArcadePack>('All (Chaos Mix)');
	let deckSource = $state<ArcadeDeckSource>('terms');
	let subjectFilter = $state<string>('all');
	let topicFilter = $state<string>('mock_finals');
	let likelihoodFilter = $state<ArcadeLikelihoodFilter>('all');
	let useWeightedOdds = $state<boolean>(true);
	let syncOdds = $state<boolean>(true);

	const maxQuestionChars = $derived(prefs.value.arcadeMaxQuestionChars);

	let loadingMcqs = $state<boolean>(false);
	let loadedMcqs = $state<ArcadeMcqCard[]>([]);
	let subjectFilterOptions = $state<ArcadeSubjectOption[]>([]);
	let topicFilterOptions = $state<ArcadeTopicFilterOption[]>([]);
	let weightVersion = $state<number>(0);

	let phase = $state<GamePhase>('idle');
	let hiScore = $state(readStoredInt(HI_SCORE_KEY));
	let bestTerms = $state(readStoredInt(BEST_TERMS_KEY));
	let finalScore = $state(0);
	let termsMastered = $state(0);
	let isNewRecord = $state(false);
	let muted = $state(getArcadeMuted());
	let activeBoss = $state<BossProfile>(BOSS_BY_CATEGORY['Constitutional Law']);
	let fatalRecap = $state<FatalMistakeRecap | null>(null);

	let canvasEl = $state<HTMLCanvasElement | undefined>(undefined);
	let bossPreviewCanvases: Record<string, HTMLCanvasElement | undefined> = $state({});

	let measureCanvas: HTMLCanvasElement | null = null;
	function getMeasureCtx(): CanvasRenderingContext2D | null {
		if (typeof document === 'undefined') return null;
		if (!measureCanvas) {
			measureCanvas = document.createElement('canvas');
		}
		return measureCanvas.getContext('2d');
	}

	const effectiveTermsResolution = getEffectiveArcadeTerms();
	const effectiveBossResolution = getEffectiveArcadeBosses();
	const effectiveMcqResolution = getEffectiveArcadeMcqSemester();
	const ALL_BOSSES: BossProfile[] = effectiveBossResolution.items;
	const activeSemShort = getSemesterMeta(ACTIVE_SEMESTER).shortLabel;
	const resolvedBankSemester = $derived(
		deckSource === 'mcqs' ? effectiveMcqResolution.semester : effectiveTermsResolution.semester
	);
	const isBankFallback = $derived(
		deckSource === 'mcqs' ? effectiveMcqResolution.isFallback : effectiveTermsResolution.isFallback
	);
	const resolvedBankShort = $derived(getSemesterMeta(resolvedBankSemester).shortLabel);

	const activeDeckPool = $derived.by(() => {
		// Depend on `weightVersion` so likelihood counts & filters refresh immediately after outcomes
		void weightVersion;
		return buildArcadeDeckPool(
			{
				pack: selectedPack,
				source: deckSource,
				subjectFilter,
				topicFilter,
				formatFilter: 'all',
				likelihoodFilter,
				maxQuestionChars
			},
			loadedMcqs
		);
	});

	// MCQs scoped by active maxQuestionChars (for live main-subject dropdown counts)
	const lengthScopedMcqs = $derived.by(() => {
		const cap = maxQuestionChars;
		if (cap === null || cap <= 0) return loadedMcqs;
		return loadedMcqs.filter((q) => q.question.length <= cap);
	});

	// MCQs scoped by both maxQuestionChars AND active main subject (for topic dropdown & pill counts)
	const subjectScopedMcqs = $derived.by(() => {
		if (subjectFilter === 'all') return lengthScopedMcqs;
		return lengthScopedMcqs.filter((q) => q.subjectId === subjectFilter);
	});

	const subjectOptionsWithCounts = $derived.by(() => {
		const counts = new Map<string, number>();
		for (const q of lengthScopedMcqs) {
			counts.set(q.subjectId, (counts.get(q.subjectId) ?? 0) + 1);
		}
		return subjectFilterOptions.map((s) => ({
			...s,
			filteredCount: counts.get(s.subjectId) ?? 0
		}));
	});

	const activeSubjectTopics = $derived.by(() => {
		if (subjectFilter === 'all') return [];
		return topicFilterOptions
			.filter((t) => t.subjectId === subjectFilter && t.topicId !== 'type:mcq')
			.map((t) => ({
				...t,
				filteredCount: countMatchingTopicItems(subjectScopedMcqs, t.key)
			}));
	});

	const activeSubjectTopicGroups = $derived.by(() => {
		const exams = activeSubjectTopics.filter((t) => t.group === 'exam');
		const topics = activeSubjectTopics.filter((t) => t.group === 'topic');
		const styles = activeSubjectTopics.filter((t) => t.group === 'style');
		return { exams, topics, styles };
	});

	const mcqPoolStats = $derived.by(() => {
		void weightVersion;
		let mockFinals = 0;
		let missed = 0;
		for (const q of subjectScopedMcqs) {
			if (isMockOrFinalsMcq(q)) mockFinals++;
			const attempt = userStorage.mcqAttempts[q.id];
			if (userStorage.getExamWeight(q.id) > 1.05 || (attempt !== undefined && !attempt.isCorrect)) {
				missed++;
			}
		}
		return {
			total: subjectScopedMcqs.length,
			mockFinals,
			missed
		};
	});

	let activeLoadSeq = 0;
	async function ensureMcqsLoaded(pack: ArcadePack = selectedPack, includeLloren = ui.llorenUnlocked) {
		const seq = ++activeLoadSeq;
		loadingMcqs = true;
		try {
			const { cards, subjectOptions, topicFilters } = await loadArcadeMcqsForPack(pack, includeLloren);
			if (seq !== activeLoadSeq) return;
			loadedMcqs = cards;
			subjectFilterOptions = subjectOptions;
			topicFilterOptions = topicFilters;

			if (subjectOptions.length === 1) {
				const onlySubject = subjectOptions[0].subjectId;
				if (subjectFilter !== onlySubject) {
					subjectFilter = onlySubject;
				}
			} else if (
				subjectFilter !== 'all' &&
				!subjectOptions.some((s) => s.subjectId === subjectFilter)
			) {
				subjectFilter = 'all';
			}

			if (
				topicFilter !== 'all' &&
				topicFilter !== 'mock_finals' &&
				!topicFilters.some(
					(f) => f.key === topicFilter && (subjectFilter === 'all' || f.subjectId === subjectFilter)
				)
			) {
				topicFilter = 'all';
			}
		} finally {
			if (seq === activeLoadSeq) {
				loadingMcqs = false;
			}
		}
	}

	$effect(() => {
		const pack = selectedPack;
		const src = deckSource;
		const lloren = ui.llorenUnlocked;
		if (src !== 'terms') {
			void ensureMcqsLoaded(pack, lloren);
		}
	});

	// ---- Mutable 60fps Engine State ----
	const engine = {
		logicalW: 960,
		dpr: 1,
		scoreFloat: 0,
		correctCount: 0,
		speedMultiplier: 1.0,
		speedLabel: '1.0X SPEED',
		stumbleSlowTimer: 0,

		// Phase 1: Adaptive Question Flash timer state
		flashElapsed: 0,
		flashDuration: BASE_TERM_FLASH_DURATION,
		flashTick2Played: false,
		flashTick1Played: false,

		// Player physics
		playerY: 0, // height above GROUND_Y (positive = airborne)
		playerVy: 0,
		isGrounded: true,
		jumpHeld: false,
		jumpHoldTimer: 0,
		jumpBufferTimer: 0,
		fastDrop: false,
		playerSurgeOffset: 0,
		tripTimer: 0,
		runAnimClock: 0,

		// Boss chase danger (0 = far left, 1 = chomped!)
		danger: 0.22,
		bossDisplayX: 54,
		bossAnimClock: 0,
		chompTimer: 0,
		gameOverUnlockAt: 0,

		// Camera & FX
		shakeTimer: 0,
		blinkClock: 0,
		groundScroll: 0,

		// Question & Spawner state
		deck: [] as ArcadeCard[],
		lastPlayedTermId: null as string | null,
		activePrompt: null as ArcadeCard | null,
		activeLikelihoodText: '',
		activeLikelihoodTier: 'normal' as 'high' | 'normal' | 'low',
		currentCardOutcomeRecorded: false,
		spawnQueue: [] as ArcadeWaveObstacle[],
		spawnCooldown: 0,
		nextSpawnGap: 410,
		nextUid: 1,
		lastMistake: null as FatalMistakeRecap | null,

		// World entities
		obstacles: [] as ObstacleEntity[],
		particles: [] as Particle[],
		popups: [] as FloatingPopup[],
		clouds: [] as CloudEntity[],
		pebbles: [] as PebbleEntity[]
	};

	function initBackdropEntities(w: number) {
		engine.clouds = [
			{ x: w * 0.15, y: 82, speedFactor: 0.16 },
			{ x: w * 0.45, y: 112, speedFactor: 0.12 },
			{ x: w * 0.74, y: 76, speedFactor: 0.19 },
			{ x: w * 0.96, y: 104, speedFactor: 0.14 }
		];
		const pebbles: PebbleEntity[] = [];
		const count = 30;
		for (let i = 0; i < count; i++) {
			// Place pebbles along topsoil seam (3..5px) or deep sub-floor seam (80..85px) below tall MCQ plates
			const inTopSeam = i % 2 === 0;
			pebbles.push({
				x: (i / count) * (w + 120),
				yOffset: inTopSeam ? 3 + (i % 3) : 80 + ((i * 3) % 6),
				w: 2 + ((i * 3) % 5),
				h: 2,
				tone: i % 5 === 0 ? 'ink' : i % 2 === 0 ? 'mid' : 'faint'
			});
		}
		engine.pebbles = pebbles;
	}

	function computeObstaclePlateLayout(
		ctx: CanvasRenderingContext2D | null,
		label: string,
		w: number
	): PlateLayout {
		const clean = label.trim();
		const plateTextScale = w < 540 ? 1.45 : 1.75;
		const maxSingleLineW = w < 540 ? Math.min(200, w * 0.44) : Math.min(256, w * 0.3);

		// Crisp single-line 8-bit bitmap font for classic terms, TRUE/FALSE, and short phrases
		if (clean.length <= 22) {
			const pixelW = measurePixelText(clean, plateTextScale);
			if (pixelW + 22 <= maxSingleLineW) {
				return {
					mode: 'pixel',
					fontPx: plateTextScale,
					lineHeight: Math.round(7 * plateTextScale),
					lines: [clean],
					plateW: Math.max(88, Math.round(pixelW + 22)),
					plateH: 28,
					cachedW: w
				};
			}
		}

		// Multi-line wrapped monospace plate for medium & long MCQ choices (up to 78px tall in y=280..358)
		const maxPlateW = w < 540 ? Math.min(224, Math.round(w * 0.5)) : Math.min(282, Math.round(w * 0.32));
		const maxTextW = maxPlateW - 18;
		if (!ctx) {
			return {
				mode: 'mono',
				fontPx: 9,
				lineHeight: 11,
				lines: [clean],
				plateW: maxPlateW,
				plateH: 48,
				cachedW: w
			};
		}

		for (let px = 10.5; px >= 7.0; px -= 0.5) {
			ctx.font = `800 ${px}px ui-monospace, 'JetBrains Mono', SFMono-Regular, Menlo, Consolas, monospace`;
			const lines = wrapTextLines(ctx, clean, maxTextW);
			const lineHeight = px <= 7.5 ? 9.5 : Math.round(px + 2.5);
			const neededH = Math.ceil(lines.length * lineHeight + 11);
			if (neededH <= 76 && lines.length <= 7) {
				const widest = lines.reduce((acc, l) => Math.max(acc, ctx.measureText(l).width), 0);
				return {
					mode: 'mono',
					fontPx: px,
					lineHeight,
					lines,
					plateW: Math.max(108, Math.min(maxPlateW, Math.round(widest + 20))),
					plateH: Math.max(32, neededH),
					cachedW: w
				};
			}
		}

		ctx.font = `800 7.0px ui-monospace, 'JetBrains Mono', SFMono-Regular, Menlo, Consolas, monospace`;
		const fallbackLines = wrapTextLines(ctx, clean, maxTextW).slice(0, 7);
		if (fallbackLines.length === 7) {
			const last = fallbackLines[6];
			fallbackLines[6] = last.length > 3 ? last.slice(0, -1) + '…' : last + '…';
		}
		const widest = fallbackLines.reduce((acc, l) => Math.max(acc, ctx.measureText(l).width), 0);
		return {
			mode: 'mono',
			fontPx: 7.0,
			lineHeight: 9.5,
			lines: fallbackLines,
			plateW: Math.max(118, Math.min(maxPlateW, Math.round(widest + 20))),
			plateH: 76,
			cachedW: w
		};
	}

	function getFlashDurationForCard(card: ArcadeCard): number {
		if (card.source === 'term') return BASE_TERM_FLASH_DURATION;
		const previewParts = [card.question];
		if (card.isCombo && card.comboStatements.length > 0) {
			previewParts.push(card.comboStatements.join(' '));
		} else if (card.hasPositionalSummary || card.hasLetterRef) {
			previewParts.push(card.options.join(' '));
		}
		const words = previewParts.join(' ').trim().split(/\s+/).length;
		return Math.min(12.5, Math.max(5.5, Number((3.8 + words * 0.13).toFixed(1))));
	}

	function getWaveReadEaseFactor(
		card: ArcadeCard | null,
		queue: ArcadeWaveObstacle[],
		activeObs: ObstacleEntity[]
	): number {
		if (!card || card.source === 'term') return 1.0;
		let maxLen = 0;
		for (const q of queue) {
			if (q.label.length > maxLen) maxLen = q.label.length;
		}
		for (const o of activeObs) {
			if (!o.resolved && o.waveItem.label.length > maxLen) {
				maxLen = o.waveItem.label.length;
			}
		}
		if (maxLen >= 90) return 0.88;
		if (maxLen >= 55) return 0.92;
		if (maxLen >= 34) return 0.96;
		return 1.0;
	}

	function recordMcqOutcomeIfEnabled(
		card: ArcadeCard | null,
		isCorrect: boolean,
		pickedOptionIndex?: number
	): number | undefined {
		if (!card || card.source !== 'mcq' || engine.currentCardOutcomeRecorded) return undefined;
		engine.currentCardOutcomeRecorded = true;
		if (!syncOdds) return undefined;

		const idx = isCorrect ? card.correctIndex : (pickedOptionIndex ?? -1);
		userStorage.recordMcqAttempt(card.id, idx, isCorrect);
		userStorage.recordExamSubmissionWeights([
			{
				id: card.id,
				isCorrect,
				subjectId: card.subjectId,
				kind: 'mcq',
				prompt: card.question,
				topic: card.topicName
			}
		]);
		weightVersion++;
		return isCorrect ? -50 : 50;
	}

	function refillDeck(avoidId?: string | null): boolean {
		const pool = activeDeckPool;
		if (pool.length === 0) {
			engine.deck = [];
			return false;
		}
		const ordered = buildWeightedArcadeDeck(pool, useWeightedOdds, avoidId);
		// `deck.pop()` draws from the end; reverse so index 0 (highest priority) pops first
		engine.deck = ordered.reverse();
		return true;
	}

	/** Computes a ±12% jittered horizontal spawn gap that clears jumps AND prevents wide floor plates from colliding. */
	function rollNextSpawnGap(
		w: number,
		scrollSpeed: number,
		prevPlateW = 140,
		nextPlateW = 140
	): number {
		const plateSafeMin = Math.ceil((prevPlateW + nextPlateW) / 2 + 34);
		const safeMinGap = Math.max(w < 580 ? 290 : 365, scrollSpeed * 1.44, plateSafeMin);
		const baseGap = Math.max(w < 580 ? 325 : 415, scrollSpeed * 1.64, plateSafeMin + 28);
		const jitterFactor = 1 + (Math.random() * 0.24 - 0.12); // ±12%
		return Math.max(safeMinGap, Math.round(baseGap * jitterFactor));
	}

	/** Gradual speed ramp every 4 correct answers, capped at a crisp 1.5x Chrome-Dino max. */
	function computeTierSpeed(correctCount: number): { mult: number; label: string } {
		if (correctCount >= 16) {
			return { mult: 1.5, label: '1.5X MAX SPEED' };
		}
		if (correctCount >= 12) {
			return {
				mult: Math.min(1.48, 1.38 + (correctCount - 12) * 0.025),
				label: '1.4X SPEED'
			};
		}
		if (correctCount >= 8) {
			return {
				mult: 1.26 + (correctCount - 8) * 0.025,
				label: '1.26X SPEED'
			};
		}
		if (correctCount >= 4) {
			return {
				mult: 1.14 + (correctCount - 4) * 0.025,
				label: '1.14X SPEED'
			};
		}
		return {
			mult: 1.0 + correctCount * 0.025,
			label: '1.0X SPEED'
		};
	}

	function spawnBurstParticles(
		x: number,
		y: number,
		count: number,
		spreadVx: number,
		upVy: number
	) {
		for (let i = 0; i < count; i++) {
			const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
			const speed = (0.45 + Math.random() * 0.75) * spreadVx;
			engine.particles.push({
				x: x + (Math.random() - 0.5) * 20,
				y: y + (Math.random() - 0.5) * 14,
				vx: Math.cos(angle) * speed,
				vy: Math.sin(angle) * speed - upVy * (0.35 + Math.random() * 0.65),
				size: 3 + Math.floor(Math.random() * 4),
				life: 0.42 + Math.random() * 0.26,
				maxLife: 0.68,
				tone: i % 3 === 0 ? 'mid' : 'ink'
			});
		}
	}

	/** Enters Phase 1: Adaptive Question Flash (with 1.0s input lock) for the next term or MCQ. */
	function beginNextQuestionFlash(isInitial = false): boolean {
		const prevId = engine.activePrompt?.id ?? engine.lastPlayedTermId;
		const prevBossId = activeBoss.id;

		if (engine.deck.length === 0) {
			const ok = refillDeck(prevId);
			if (!ok) {
				phase = 'idle';
				return false;
			}
		}
		const next = engine.deck.pop()!;
		engine.activePrompt = next;
		engine.lastPlayedTermId = next.id;
		engine.currentCardOutcomeRecorded = false;
		engine.flashDuration = getFlashDurationForCard(next);

		const likelihood = computeCardLikelihood(next, activeDeckPool, useWeightedOdds);
		engine.activeLikelihoodText = likelihood ? likelihood.badgeLabel : '';
		engine.activeLikelihoodTier = likelihood ? likelihood.tier : 'normal';

		const nextBoss = BOSS_BY_CATEGORY[next.category];
		activeBoss = nextBoss;

		if (!isInitial && nextBoss.id !== prevBossId) {
			spawnBurstParticles(engine.bossDisplayX + 33, GROUND_Y - 38, 14, 150, 120);
		}

		// Clear leftover obstacles & queue fresh randomized wave (2-4 obstacles tailored for terms, T/F, combo, or long MCQs)
		engine.obstacles = [];
		engine.spawnQueue = buildCardWave(next);
		engine.spawnCooldown = 0.25;
		const firstQueuePlateW = engine.spawnQueue[0]
			? computeObstaclePlateLayout(getMeasureCtx(), engine.spawnQueue[0].label, engine.logicalW).plateW
			: 140;
		engine.nextSpawnGap = rollNextSpawnGap(
			engine.logicalW,
			(engine.logicalW < 580 ? 255 : 325) * engine.speedMultiplier,
			140,
			firstQueuePlateW
		);

		// Settle Juris Lord cleanly on the ground ready for the next sprint wave
		engine.playerY = 0;
		engine.playerVy = 0;
		engine.isGrounded = true;
		engine.jumpHeld = false;
		engine.jumpHoldTimer = 0;
		engine.jumpBufferTimer = 0;
		engine.fastDrop = false;

		// Start Question Flash timer (locked for first 1.0s)
		engine.flashElapsed = 0;
		engine.flashTick2Played = false;
		engine.flashTick1Played = false;
		phase = 'question_flash';
		return true;
	}

	/** Transitions from Phase 1 (Question Flash) into Phase 2 (Sprint Wave). */
	function launchSprintWave() {
		if (phase !== 'question_flash') return;
		engine.jumpHeld = false;
		engine.jumpBufferTimer = 0;
		engine.fastDrop = false;
		engine.spawnCooldown = 0.22;
		playSprintLaunch();
		phase = 'playing';
	}

	/** Repeats a fresh randomized wave if the player accidentally jumped over the right answer. */
	function ensureTargetQueuedForRepeat() {
		if (!engine.activePrompt) return;
		const hasPendingTarget =
			engine.spawnQueue.some((item) => item.isTarget) ||
			engine.obstacles.some((obs) => !obs.resolved && obs.isTarget);
		if (!hasPendingTarget) {
			engine.spawnQueue.push(...buildCardWave(engine.activePrompt));
		}
	}

	function syncIdleBossForPack(pack: ArcadePack) {
		if (pack === 'All (Chaos Mix)') {
			activeBoss = BOSS_BY_CATEGORY['Constitutional Law'];
		} else {
			activeBoss = BOSS_BY_CATEGORY[pack];
		}
	}

	function resetToIdle(pack: ArcadePack = selectedPack) {
		phase = 'idle';
		engine.scoreFloat = 0;
		engine.correctCount = 0;
		engine.speedMultiplier = 1.0;
		engine.speedLabel = '1.0X SPEED';
		engine.stumbleSlowTimer = 0;
		engine.flashElapsed = 0;
		engine.flashDuration = BASE_TERM_FLASH_DURATION;
		engine.playerY = 0;
		engine.playerVy = 0;
		engine.isGrounded = true;
		engine.jumpHeld = false;
		engine.jumpHoldTimer = 0;
		engine.jumpBufferTimer = 0;
		engine.fastDrop = false;
		engine.playerSurgeOffset = 0;
		engine.tripTimer = 0;
		engine.danger = 0.22;
		engine.bossDisplayX = 52;
		engine.shakeTimer = 0;
		engine.obstacles = [];
		engine.particles = [];
		engine.popups = [];
		engine.activePrompt = null;
		engine.activeLikelihoodText = '';
		engine.activeLikelihoodTier = 'normal';
		engine.currentCardOutcomeRecorded = false;
		engine.spawnQueue = [];
		engine.lastMistake = null;
		termsMastered = 0;
		finalScore = 0;
		isNewRecord = false;
		fatalRecap = null;
		syncIdleBossForPack(pack);
	}

	async function startNewRun() {
		if (deckSource !== 'terms' && (loadingMcqs || loadedMcqs.length === 0)) {
			await ensureMcqsLoaded(selectedPack, ui.llorenUnlocked);
		}
		if (activeDeckPool.length === 0) {
			phase = 'idle';
			return;
		}

		engine.scoreFloat = 0;
		engine.correctCount = 0;
		const tier = computeTierSpeed(0);
		engine.speedMultiplier = tier.mult;
		engine.speedLabel = tier.label;
		engine.stumbleSlowTimer = 0;

		engine.playerY = 0;
		engine.playerVy = 0;
		engine.isGrounded = true;
		engine.jumpHeld = false;
		engine.jumpHoldTimer = 0;
		engine.jumpBufferTimer = 0;
		engine.fastDrop = false;
		engine.playerSurgeOffset = 0;
		engine.tripTimer = 0;

		engine.danger = 0.22;
		engine.bossDisplayX = 48;
		engine.chompTimer = 0;
		engine.shakeTimer = 0;

		engine.obstacles = [];
		engine.particles = [];
		engine.popups = [];
		engine.deck = [];
		engine.lastMistake = null;
		engine.currentCardOutcomeRecorded = false;

		termsMastered = 0;
		finalScore = 0;
		isNewRecord = false;
		fatalRecap = null;

		refillDeck(engine.lastPlayedTermId);
		beginNextQuestionFlash(true);
	}

	function triggerPrimaryAction() {
		if (phase === 'idle') {
			void startNewRun();
			return;
		}
		if (phase === 'question_flash') {
			// Locked during 0.0s - 1.0s; skippable after 1.0s!
			if (engine.flashElapsed >= QUESTION_FLASH_LOCK) {
				launchSprintWave();
			}
			return;
		}
		if (phase === 'gameover') {
			if (performance.now() >= engine.gameOverUnlockAt) {
				void startNewRun();
			}
			return;
		}
		if (phase !== 'playing') return;

		engine.jumpHeld = true;
		engine.fastDrop = false;

		if (engine.isGrounded) {
			engine.isGrounded = false;
			engine.playerVy = 635; // snappy Chrome-Dino vertical pop paired with brisk horizontal pace
			engine.jumpHoldTimer = 0;
			engine.jumpBufferTimer = 0;
			playJump();
		} else {
			engine.jumpBufferTimer = 0.14;
		}
	}

	function triggerJumpRelease() {
		engine.jumpHeld = false;
		if (phase === 'playing' && !engine.isGrounded && engine.playerVy > 340) {
			engine.playerVy = 340;
		}
	}

	function toggleMute(e?: MouseEvent) {
		e?.stopPropagation();
		const next = !muted;
		muted = next;
		setArcadeMuted(next);
		if (!next) {
			playJump();
		}
		(e?.currentTarget as HTMLButtonElement | null)?.blur();
	}

	function selectPack(pack: ArcadePack, e?: MouseEvent) {
		selectedPack = pack;
		subjectFilter = 'all';
		topicFilter = 'mock_finals';
		likelihoodFilter = 'all';
		resetToIdle(pack);
		(e?.currentTarget as HTMLButtonElement | null)?.blur();
	}

	function selectDeckSource(next: ArcadeDeckSource, e?: MouseEvent) {
		deckSource = next;
		if (next !== 'terms') {
			topicFilter = 'mock_finals';
			likelihoodFilter = 'all';
		}
		resetToIdle(selectedPack);
		(e?.currentTarget as HTMLButtonElement | null)?.blur();
	}

	function resetMcqFilters(e?: MouseEvent) {
		if (subjectOptionsWithCounts.length > 1) {
			subjectFilter = 'all';
		}
		topicFilter = 'all';
		likelihoodFilter = 'all';
		resetToIdle(selectedPack);
		(e?.currentTarget as HTMLButtonElement | null)?.blur();
	}

	function triggerChompGameOver() {
		phase = 'chomp';
		engine.chompTimer = 0.52;
		engine.shakeTimer = 0.4;
		playGameOver();

		const syncedDelta = recordMcqOutcomeIfEnabled(engine.activePrompt, false);
		const playerBaseX = getPlayerBaseX(engine.logicalW);
		spawnBurstParticles(playerBaseX + 20, GROUND_Y - 34, 26, 230, 180);

		const achievedScore = Math.floor(engine.scoreFloat);
		finalScore = achievedScore;
		if (achievedScore > hiScore) {
			hiScore = achievedScore;
			isNewRecord = true;
			writeStoredInt(HI_SCORE_KEY, achievedScore);
		}
		if (engine.correctCount > bestTerms) {
			bestTerms = engine.correctCount;
			writeStoredInt(BEST_TERMS_KEY, engine.correctCount);
		}

		if (engine.lastMistake) {
			fatalRecap = {
				...engine.lastMistake,
				syncedDelta: engine.lastMistake.syncedDelta ?? syncedDelta
			};
		} else if (engine.activePrompt) {
			fatalRecap = {
				kind: 'missed',
				card: engine.activePrompt,
				syncedDelta
			};
		}
	}

	function getPlayerBaseX(w: number): number {
		return Math.round(Math.min(238, Math.max(126, w * 0.25)));
	}

	function spawnUpperSkyPopup(headline: string, inverted = false) {
		const w = engine.logicalW;
		// Positioned well above the jump arc & well clear of Boss Monster nameplates on the left!
		const popupX = Math.round(Math.max(w * 0.54, Math.min(w - 140, getPlayerBaseX(w) + 185)));
		engine.popups = [
			{
				x: popupX,
				y: 78,
				vy: -14,
				headline,
				life: 1.25,
				maxLife: 1.25,
				inverted
			}
		];
	}

	function updateSimulation(dt: number) {
		engine.blinkClock += dt;

		const w = engine.logicalW;
		const playerBaseX = getPlayerBaseX(w);

		// Brisk Chrome-Dino horizontal speed (325 px/s desktop, 255 px/s compact mobile) for wide horizontal jump arcs
		const baseRunPxPerSec = w < 580 ? 255 : 325;
		const stumbleFactor = engine.stumbleSlowTimer > 0 ? 0.58 : 1.0;
		const readEaseFactor =
			phase === 'playing'
				? getWaveReadEaseFactor(engine.activePrompt, engine.spawnQueue, engine.obstacles)
				: 1.0;
		const activeScrollSpeed =
			phase === 'playing'
				? baseRunPxPerSec * engine.speedMultiplier * stumbleFactor * readEaseFactor
				: phase === 'idle'
					? 36
					: 0; // Paused during 'question_flash', 'chomp', 'gameover'

		for (const cloud of engine.clouds) {
			cloud.x -= activeScrollSpeed * cloud.speedFactor * dt;
			if (cloud.x < -90) {
				cloud.x = w + 30 + Math.random() * 80;
				cloud.y = 72 + Math.random() * 44;
			}
		}

		// Particles & popups animate smoothly even during Question Flash / Chomp
		for (let i = engine.particles.length - 1; i >= 0; i--) {
			const p = engine.particles[i];
			p.x += p.vx * dt;
			p.y += p.vy * dt;
			p.vy += 680 * dt;
			p.life -= dt;
			if (p.life <= 0) engine.particles.splice(i, 1);
		}

		for (let i = engine.popups.length - 1; i >= 0; i--) {
			const pop = engine.popups[i];
			pop.y += pop.vy * dt;
			pop.life -= dt;
			if (pop.life <= 0) engine.popups.splice(i, 1);
		}

		if (engine.shakeTimer > 0) {
			engine.shakeTimer = Math.max(0, engine.shakeTimer - dt);
		}

		if (phase === 'idle') {
			engine.runAnimClock += dt * 3.2;
			engine.bossAnimClock += dt * 3.0;
			engine.groundScroll = (engine.groundScroll + activeScrollSpeed * dt) % w;
			for (const peb of engine.pebbles) {
				peb.x -= activeScrollSpeed * dt;
				if (peb.x < -20) peb.x += w + 120;
			}
			const idleBossTarget = Math.max(16, Math.round(playerBaseX * 0.22));
			engine.bossDisplayX += (idleBossTarget - engine.bossDisplayX) * Math.min(1, dt * 8);
			return;
		}

		// ---- PHASE 1: ADAPTIVE QUESTION FLASH (PAUSED / BULLET-TIME) ----
		if (phase === 'question_flash') {
			engine.runAnimClock += dt * 2.4;
			engine.bossAnimClock += dt * 2.4;
			if (engine.playerSurgeOffset > 0.2) {
				engine.playerSurgeOffset *= Math.pow(0.08, dt);
			} else {
				engine.playerSurgeOffset = 0;
			}

			const minBossX = 14;
			const captureBossX = playerBaseX + engine.playerSurgeOffset - 30;
			const targetBossX = minBossX + engine.danger * (captureBossX - minBossX);
			engine.bossDisplayX += (targetBossX - engine.bossDisplayX) * Math.min(1, dt * 8);

			engine.flashElapsed += dt;
			const remaining = engine.flashDuration - engine.flashElapsed;

			if (remaining <= 2.0 && !engine.flashTick2Played) {
				engine.flashTick2Played = true;
				playCountdownTick(false);
			}
			if (remaining <= 1.0 && !engine.flashTick1Played) {
				engine.flashTick1Played = true;
				playCountdownTick(true);
			}
			if (engine.flashElapsed >= engine.flashDuration) {
				launchSprintWave();
			}
			return;
		}

		if (phase === 'chomp') {
			engine.chompTimer -= dt;
			const chompTargetX = playerBaseX - 18;
			engine.bossDisplayX += (chompTargetX - engine.bossDisplayX) * Math.min(1, dt * 18);
			if (engine.chompTimer <= 0) {
				phase = 'gameover';
				engine.gameOverUnlockAt = performance.now() + 380;
			}
			return;
		}

		if (phase !== 'playing') return;

		// ---- PHASE 2: SPRINT WAVE UPDATE ----
		if (engine.stumbleSlowTimer > 0) {
			engine.stumbleSlowTimer = Math.max(0, engine.stumbleSlowTimer - dt);
		}
		if (engine.tripTimer > 0) {
			engine.tripTimer = Math.max(0, engine.tripTimer - dt);
		}
		if (engine.jumpBufferTimer > 0) {
			engine.jumpBufferTimer = Math.max(0, engine.jumpBufferTimer - dt);
		}

		if (Math.abs(engine.playerSurgeOffset) > 0.2) {
			engine.playerSurgeOffset *= Math.pow(0.08, dt);
		} else {
			engine.playerSurgeOffset = 0;
		}

		// Running clocks & distance score
		engine.runAnimClock += dt * (7.2 * engine.speedMultiplier);
		engine.bossAnimClock += dt * (6.8 * engine.speedMultiplier);
		engine.scoreFloat += dt * 10 * engine.speedMultiplier;

		// Scroll ground & pebbles
		engine.groundScroll = (engine.groundScroll + activeScrollSpeed * dt) % w;
		for (const peb of engine.pebbles) {
			peb.x -= activeScrollSpeed * dt;
			if (peb.x < -20) peb.x += w + 120;
		}

		// Player vertical jump physics (snappy Chrome-Dino arc + fast drop)
		if (!engine.isGrounded) {
			if (engine.jumpHeld && engine.playerVy > 0 && engine.jumpHoldTimer < 0.18) {
				engine.jumpHoldTimer += dt;
				engine.playerVy -= 1500 * dt;
			} else if (engine.fastDrop) {
				engine.playerVy -= 5600 * dt;
			} else if (engine.playerVy > 0) {
				engine.playerVy -= 2900 * dt;
			} else {
				engine.playerVy -= 2750 * dt;
			}

			engine.playerY += engine.playerVy * dt;
			if (engine.playerY <= 0) {
				engine.playerY = 0;
				engine.playerVy = 0;
				engine.isGrounded = true;
				engine.fastDrop = false;

				if (engine.jumpBufferTimer > 0) {
					engine.isGrounded = false;
					engine.playerVy = 635;
					engine.jumpHoldTimer = 0;
					engine.jumpBufferTimer = 0;
					playJump();
				}
			}
		}

		// Gentle passive chase tension creep matched to comfortable sprint speed
		engine.danger = Math.min(1.0, engine.danger + 0.0052 * dt);

		// Generous Horizontal Wave Spawner with ±12% organic spacing & wide-plate clearance
		if (engine.spawnCooldown > 0) {
			engine.spawnCooldown -= dt;
		}
		if (engine.spawnQueue.length > 0 && engine.spawnCooldown <= 0) {
			const peekItem = engine.spawnQueue[0];
			const nextPlate = computeObstaclePlateLayout(getMeasureCtx(), peekItem.label, w);
			const spawnX = w + Math.max(96, Math.round(nextPlate.plateW / 2 + 24));
			const lastObs = engine.obstacles[engine.obstacles.length - 1];
			const prevPlateW = lastObs?.plate?.plateW ?? 140;
			const plateSafeMin = lastObs ? Math.ceil((prevPlateW + nextPlate.plateW) / 2 + 34) : 0;
			const safeMinGap = Math.max(w < 580 ? 290 : 365, activeScrollSpeed * 1.44, plateSafeMin);
			const effectiveGap = Math.max(safeMinGap, engine.nextSpawnGap);

			if (!lastObs || spawnX - lastObs.x >= effectiveGap) {
				const nextItem = engine.spawnQueue.shift()!;
				engine.obstacles.push({
					uid: engine.nextUid++,
					x: spawnX,
					waveItem: nextItem,
					isTarget: nextItem.isTarget,
					resolved: false,
					plate: nextPlate
				});
				const upcoming = engine.spawnQueue[0];
				const upcomingPlateW = upcoming
					? computeObstaclePlateLayout(getMeasureCtx(), upcoming.label, w).plateW
					: 140;
				engine.nextSpawnGap = rollNextSpawnGap(w, activeScrollSpeed, nextPlate.plateW, upcomingPlateW);
			}
		}

		// Compact low-profile obstacle movement & forgiving trap-clearance collision checks
		const playerActualX = playerBaseX + engine.playerSurgeOffset;
		const pLeft = playerActualX + 15;
		const pRight = playerActualX + 39;
		const pBottom = GROUND_Y - engine.playerY - 6;
		const pTop = GROUND_Y - engine.playerY - 50;

		for (let i = engine.obstacles.length - 1; i >= 0; i--) {
			const obs = engine.obstacles[i];
			obs.x -= activeScrollSpeed * dt;

			if (!obs.resolved) {
				// Forgiving hitbox (22px wide x 25px tall for traps; 38px x 34px for targets)
				const halfHitW = obs.isTarget ? 19 : 11;
				const hitHeight = obs.isTarget ? 34 : 25;
				const sLeft = obs.x - halfHitW;
				const sRight = obs.x + halfHitW;
				const sTop = GROUND_Y - hitHeight;
				const sBottom = GROUND_Y;

				const overlapsX = pRight >= sLeft && pLeft <= sRight;
				const overlapsY = pBottom >= sTop && pTop <= sBottom;

				if (overlapsX && overlapsY) {
					obs.resolved = true;
					if (obs.isTarget) {
						// RULE A: RIGHT ANSWER — SMASH THROUGH IT, SYNC ODDS, & TRIGGER NEXT QUESTION FLASH!
						const syncedDelta = recordMcqOutcomeIfEnabled(
							engine.activePrompt,
							true,
							obs.waveItem.optionIndex
						);
						engine.correctCount += 1;
						termsMastered = engine.correctCount;
						engine.scoreFloat += 100;

						const tierUp =
							engine.correctCount === 4 ||
							engine.correctCount === 8 ||
							engine.correctCount === 12 ||
							engine.correctCount === 16;
						const nextTier = computeTierSpeed(engine.correctCount);
						engine.speedMultiplier = nextTier.mult;
						engine.speedLabel = nextTier.label;

						engine.playerSurgeOffset = 28;
						engine.danger = Math.max(0.05, engine.danger - 0.24);
						engine.tripTimer = 0;
						engine.stumbleSlowTimer = 0;

						playCollect(tierUp);
						spawnBurstParticles(obs.x, GROUND_Y - 18, 22, 210, 175);
						const shortHit =
							obs.waveItem.label.length <= 18
								? `+100! ${obs.waveItem.label.toUpperCase()}`
								: syncedDelta !== undefined
									? '+100! (-50% ODDS)'
									: '+100! CORRECT!';
						spawnUpperSkyPopup(tierUp ? `+100! ${nextTier.label}!` : shortHit, false);

						beginNextQuestionFlash(false);
						return;
					} else {
						// RULE B: WRONG ANSWER COLLISION — TRIPPED!
						const syncedDelta = recordMcqOutcomeIfEnabled(
							engine.activePrompt,
							false,
							obs.waveItem.optionIndex
						);
						engine.tripTimer = 0.54;
						engine.stumbleSlowTimer = 0.58;
						engine.shakeTimer = 0.3;
						engine.playerSurgeOffset = -10;
						engine.danger = Math.min(1.0, engine.danger + 0.33);

						engine.lastMistake = {
							kind: 'tripped',
							card: obs.waveItem.card,
							trippedLabel: obs.waveItem.label,
							wantedCard: engine.activePrompt ?? undefined,
							syncedDelta: engine.lastMistake?.syncedDelta ?? syncedDelta
						};

						playTrip();
						spawnBurstParticles(obs.x, GROUND_Y - 18, 12, 145, 110);
						spawnUpperSkyPopup('OBJECTION! 5.0!', true);
					}
				} else if (sRight < pLeft - 6) {
					obs.resolved = true;
					if (obs.isTarget) {
						// RULE C: Jumped over Right Answer -> Boss creeps closer & wave repeats!
						engine.danger = Math.min(1.0, engine.danger + 0.15);
						engine.lastMistake = {
							kind: 'missed',
							card: obs.waveItem.card,
							wantedCard: engine.activePrompt ?? obs.waveItem.card
						};
						spawnUpperSkyPopup('MISSED TARGET! BOSS CLOSER', false);
						ensureTargetQueuedForRepeat();
					}
				}
			}

			const offLeft = Math.max(190, Math.round((obs.plate?.plateW ?? 140) / 2 + 56));
			if (obs.x < -offLeft) {
				engine.obstacles.splice(i, 1);
			}
		}

		// Safety net: if queue & active obstacles ever run dry without target smash, repeat wave
		if (engine.spawnQueue.length === 0 && engine.obstacles.length === 0) {
			ensureTargetQueuedForRepeat();
		}

		// Update Boss horizontal position (visual danger meter)
		const minBossX = 14;
		const captureBossX = playerActualX - 30;
		const targetBossX = minBossX + engine.danger * (captureBossX - minBossX);
		engine.bossDisplayX += (targetBossX - engine.bossDisplayX) * Math.min(1, dt * 9.5);

		if (engine.danger >= 1.0 || engine.bossDisplayX >= captureBossX - 2) {
			triggerChompGameOver();
		}
	}

	function wrapTextLines(
		ctx: CanvasRenderingContext2D,
		text: string,
		maxWidth: number
	): string[] {
		const paragraphs = text.replace(/\r/g, '').split(/\n+/);
		const lines: string[] = [];
		for (const para of paragraphs) {
			const words = para.trim().split(/\s+/).filter(Boolean);
			if (words.length === 0) continue;
			let current = '';
			for (const word of words) {
				const candidate = current ? `${current} ${word}` : word;
				if (ctx.measureText(candidate).width <= maxWidth) {
					current = candidate;
				} else {
					if (current) lines.push(current);
					// Break single overly long unspaced token if wider than box
					if (ctx.measureText(word).width > maxWidth) {
						let chunk = '';
						for (const ch of word) {
							if (ctx.measureText(chunk + ch).width <= maxWidth) {
								chunk += ch;
							} else {
								if (chunk) lines.push(chunk);
								chunk = ch;
							}
						}
						current = chunk;
					} else {
						current = word;
					}
				}
			}
			if (current) lines.push(current);
		}
		return lines;
	}

	function fitWrappedPrompt(
		ctx: CanvasRenderingContext2D,
		text: string,
		maxWidth: number,
		startPx: number,
		minPx: number,
		maxLines: number
	): { fontPx: number; lines: string[]; clipped: boolean } {
		for (let px = startPx; px >= minPx; px -= 0.5) {
			ctx.font = `800 ${px}px ui-monospace, 'JetBrains Mono', SFMono-Regular, Menlo, Consolas, monospace`;
			const lines = wrapTextLines(ctx, text, maxWidth);
			if (lines.length <= maxLines) {
				return { fontPx: px, lines, clipped: false };
			}
		}
		ctx.font = `800 ${minPx}px ui-monospace, 'JetBrains Mono', SFMono-Regular, Menlo, Consolas, monospace`;
		const all = wrapTextLines(ctx, text, maxWidth);
		if (all.length <= maxLines) return { fontPx: minPx, lines: all, clipped: false };
		const trimmed = all.slice(0, maxLines);
		const last = trimmed[maxLines - 1];
		trimmed[maxLines - 1] = last.length > 3 ? last.slice(0, -1).trimEnd() + '…' : last + '…';
		return { fontPx: minPx, lines: trimmed, clipped: true };
	}

	function fitSingleLineText(
		ctx: CanvasRenderingContext2D,
		text: string,
		maxWidth: number,
		startPx: number,
		minPx: number
	): { fontPx: number; text: string } {
		for (let px = startPx; px >= minPx; px -= 0.5) {
			ctx.font = `800 ${px}px ui-monospace, 'JetBrains Mono', SFMono-Regular, Menlo, Consolas, monospace`;
			if (ctx.measureText(text).width <= maxWidth) {
				return { fontPx: px, text };
			}
		}
		ctx.font = `800 ${minPx}px ui-monospace, 'JetBrains Mono', SFMono-Regular, Menlo, Consolas, monospace`;
		if (ctx.measureText(text).width <= maxWidth) return { fontPx: minPx, text };
		let trimmed = text;
		while (trimmed.length > 8 && ctx.measureText(trimmed + '…').width > maxWidth) {
			trimmed = trimmed.slice(0, -1).trimEnd();
		}
		return { fontPx: minPx, text: trimmed + '…' };
	}

	function renderFrame(ctx: CanvasRenderingContext2D) {
		const w = engine.logicalW;
		const h = LOGICAL_H;
		const dark = theme.resolved === 'dark';
		const palette = getArcadePalette(dark);

		ctx.save();
		ctx.imageSmoothingEnabled = false;

		if (engine.shakeTimer > 0) {
			const mag = phase === 'chomp' ? 6 : 4;
			const jx = Math.round((Math.random() - 0.5) * 2 * mag);
			const jy = Math.round((Math.random() - 0.5) * 2 * mag);
			ctx.translate(jx, jy);
		}

		// 1. Crisp 8-bit background fill
		ctx.fillStyle = palette.bg;
		ctx.fillRect(-10, -10, w + 20, h + 20);

		// 2. Top Pixel HUD Bar (Speed Tier + Mastered on Left, HI + Score on Right)
		const hudPixelSize = w < 520 ? 1.5 : 1.85;
		if (phase === 'idle') {
			drawPixelText(ctx, 'JURIS RUN · 8-BIT', 16, 10, hudPixelSize, palette.mid, 'left');
		} else {
			const leftHud =
				w >= 540
					? `${engine.speedLabel} · MASTERED ${engine.correctCount}`
					: engine.speedLabel;
			drawPixelText(ctx, leftHud, 16, 10, hudPixelSize, palette.mid, 'left');
		}

		const liveScore = phase === 'gameover' ? finalScore : Math.floor(engine.scoreFloat);
		const displayHi = Math.max(hiScore, liveScore);
		const scoreText = `HI ${padScore(displayHi)}  ${padScore(liveScore)}`;
		drawPixelText(ctx, scoreText, w - 58, 10, hudPixelSize, palette.ink, 'right');

		// 3. Phase 2 Adaptive Top Reminder Pill (1-3 lines + optional compact (a)/(b)/(c) strip for combo MCQs)
		if (engine.activePrompt && (phase === 'playing' || phase === 'chomp')) {
			const card = engine.activePrompt;
			const bossInfo = BOSS_BY_CATEGORY[card.category];
			const tagLabel =
				card.source === 'mcq' && card.isTrueFalse ? `[${bossInfo.shortTag} · T/F]` : `[${bossInfo.shortTag}]`;
			const tagPx = 1.3;
			const tagW = Math.round(measurePixelText(tagLabel, tagPx) + 10);

			const maxPillW = w - 24;
			const maxClueW = Math.max(140, maxPillW - tagW - 22);
			const pillX = 12;
			const pillY = 26;

			if (card.source === 'term') {
				const fitted = fitSingleLineText(ctx, card.prompt, maxClueW, w < 540 ? 11.5 : 13, 9.5);
				ctx.font = `800 ${fitted.fontPx}px ui-monospace, 'JetBrains Mono', SFMono-Regular, Menlo, Consolas, monospace`;
				const actualClueW = Math.ceil(ctx.measureText(fitted.text).width);
				const pillW = Math.min(maxPillW, tagW + actualClueW + 22);
				const pillH = 24;

				drawPixelBox(ctx, pillX, pillY, pillW, pillH, 2, palette.bannerBg, palette.ink);
				ctx.fillStyle = palette.ink;
				ctx.fillRect(pillX + 4, pillY + 4, tagW, 16);
				drawPixelText(ctx, tagLabel, pillX + 9, pillY + 7, tagPx, palette.bg, 'left');

				ctx.fillStyle = palette.ink;
				ctx.textBaseline = 'middle';
				ctx.fillText(fitted.text, pillX + tagW + 11, pillY + pillH / 2 + 0.5);
			} else {
				let fittedMcq = fitWrappedPrompt(ctx, card.question, maxClueW, w < 540 ? 10.5 : 11.5, 8.0, 3);
				if (fittedMcq.clipped) {
					// Preserve the final question/issue sentence of long scenario stems during Sprint Wave
					const parts = card.question.trim().split(/\n+/);
					const tail = parts[parts.length - 1] ?? card.question;
					const focused = tail.length >= 24 ? tail : `… ${card.question.slice(-220).replace(/^\S*\s+/, '')}`;
					fittedMcq = fitWrappedPrompt(ctx, focused, maxClueW, w < 540 ? 10.5 : 11.5, 8.0, 3);
				}
				ctx.font = `800 ${fittedMcq.fontPx}px ui-monospace, 'JetBrains Mono', SFMono-Regular, Menlo, Consolas, monospace`;
				const widestLine = fittedMcq.lines.reduce(
					(acc, line) => Math.max(acc, Math.ceil(ctx.measureText(line).width)),
					0
				);
				const lineH = Math.round(fittedMcq.fontPx + 2.5);
				const pillH = Math.max(24, fittedMcq.lines.length * lineH + 8);
				const pillW = Math.min(maxPillW, Math.max(tagW + 110, tagW + widestLine + 24));

				drawPixelBox(ctx, pillX, pillY, pillW, pillH, 2, palette.bannerBg, palette.ink);
				ctx.fillStyle = palette.ink;
				ctx.fillRect(pillX + 4, pillY + 4, tagW, 16);
				drawPixelText(ctx, tagLabel, pillX + 9, pillY + 7, tagPx, palette.bg, 'left');

				ctx.fillStyle = palette.ink;
				ctx.textBaseline = 'middle';
				const textStartY = pillY + Math.round((pillH - fittedMcq.lines.length * lineH) / 2) + lineH / 2;
				for (let li = 0; li < fittedMcq.lines.length; li++) {
					ctx.fillText(fittedMcq.lines[li], pillX + tagW + 11, textStartY + li * lineH);
				}

				// Compact (a)/(b)/(c) statement strip under reminder pill so combo answers stay clear while running
				if (card.isCombo && card.comboStatements.length > 0) {
					const stripY = pillY + pillH + 3;
					const stripSummary = card.comboStatements.join('  ·  ');
					const stripFit = fitSingleLineText(ctx, stripSummary, maxPillW - 14, 9.5, 7.5);
					ctx.font = `700 ${stripFit.fontPx}px ui-monospace, 'JetBrains Mono', SFMono-Regular, Menlo, Consolas, monospace`;
					const stripW = Math.min(maxPillW, Math.ceil(ctx.measureText(stripFit.text).width) + 14);
					drawPixelBox(ctx, pillX, stripY, stripW, 16, 1, palette.bg, palette.mid);
					ctx.fillStyle = palette.ink;
					ctx.fillText(stripFit.text, pillX + 7, stripY + 8.5);
				}
			}
		}

		// 4. Drifting 8-bit Clouds
		for (const cloud of engine.clouds) {
			drawSprite(ctx, CLOUD_SPRITE, cloud.x, cloud.y, 2, palette);
		}

		// 5. Raised Ground Line & Underground Track Space (y = 272..360)
		ctx.fillStyle = palette.ink;
		ctx.fillRect(0, GROUND_Y, w, 2);

		const notchStep = 48;
		const offset = Math.floor(engine.groundScroll) % notchStep;
		ctx.fillStyle = palette.mid;
		for (let gx = -offset; gx < w; gx += notchStep) {
			ctx.fillRect(gx + 10, GROUND_Y + 2, 6, 2);
			ctx.fillRect(gx + 30, GROUND_Y - 2, 4, 2);
		}

		for (const peb of engine.pebbles) {
			ctx.fillStyle =
				peb.tone === 'ink' ? palette.ink : peb.tone === 'mid' ? palette.mid : palette.faint;
			ctx.fillRect(Math.round(peb.x), GROUND_Y + peb.yOffset, peb.w, peb.h);
		}

		// 6. Compact Low-Profile Obstacles (Above Ground) + Adaptive Multi-Line Floor Plates (Below Ground)
		for (const obs of engine.obstacles) {
			const ox = Math.round(obs.x);
			const plate =
				obs.plate && obs.plate.cachedW === w
					? obs.plate
					: (obs.plate = computeObstaclePlateLayout(ctx, obs.waveItem.label, w));

			// A) Compact low-profile Stacked Codals + Gavel sprite above GROUND_Y (36x33 px)
			const spriteW = 36;
			const spriteH = 33;
			drawSprite(
				ctx,
				CODAL_OBSTACLE_SPRITE,
				ox - spriteW / 2,
				GROUND_Y - spriteH,
				3,
				palette
			);

			// B) Underground pixel connector stem linking obstacle directly to its floor plate below the track
			const plateY = GROUND_Y + 8;
			ctx.fillStyle = palette.ink;
			ctx.fillRect(ox - 10, GROUND_Y + 2, 4, 6);
			ctx.fillRect(ox + 6, GROUND_Y + 2, 4, 6);
			ctx.fillStyle = palette.mid;
			ctx.fillRect(ox - 6, GROUND_Y + 4, 12, 3);

			// C) Crisp 8-bit Ground-Embedded Floor Plate below GROUND_Y
			const plateX = Math.round(ox - plate.plateW / 2);

			drawPixelBox(ctx, plateX, plateY, plate.plateW, plate.plateH, 2, palette.bannerBg, palette.ink);

			// Corner pixel rivets on underground floor plate
			ctx.fillStyle = palette.mid;
			ctx.fillRect(plateX + 4, plateY + 4, 2, 2);
			ctx.fillRect(plateX + plate.plateW - 6, plateY + 4, 2, 2);
			ctx.fillRect(plateX + 4, plateY + plate.plateH - 6, 2, 2);
			ctx.fillRect(plateX + plate.plateW - 6, plateY + plate.plateH - 6, 2, 2);

			if (plate.mode === 'pixel') {
				const textY = plateY + Math.round((plate.plateH - 7 * plate.fontPx) / 2);
				drawPixelText(ctx, plate.lines[0], ox, textY, plate.fontPx, palette.ink, 'center');
			} else {
				ctx.font = `800 ${plate.fontPx}px ui-monospace, 'JetBrains Mono', SFMono-Regular, Menlo, Consolas, monospace`;
				ctx.fillStyle = palette.ink;
				ctx.textBaseline = 'middle';
				ctx.textAlign = 'center';
				const startY =
					plateY +
					Math.round((plate.plateH - plate.lines.length * plate.lineHeight) / 2) +
					plate.lineHeight / 2;
				for (let li = 0; li < plate.lines.length; li++) {
					ctx.fillText(plate.lines[li], ox, startY + li * plate.lineHeight);
				}
				ctx.textAlign = 'left';
			}
		}

		// 7. Juris Lord (Player Sprite)
		const playerBaseX = getPlayerBaseX(w);
		const playerDrawX = Math.round(playerBaseX + engine.playerSurgeOffset);
		const idleBob =
			phase === 'idle' || phase === 'question_flash'
				? Math.round(Math.sin(engine.runAnimClock) * 1.5)
				: 0;
		const playerDrawY = Math.round(GROUND_Y - 57 - engine.playerY + idleBob);

		const shadowWidth = Math.max(14, Math.round(38 - engine.playerY * 0.18));
		ctx.fillStyle = palette.faint;
		ctx.fillRect(
			playerDrawX + Math.round((54 - shadowWidth) / 2),
			GROUND_Y + 3,
			shadowWidth,
			3
		);

		let playerMatrix = JURIS_RUN_1;
		if (engine.tripTimer > 0 || phase === 'chomp' || phase === 'gameover') {
			playerMatrix = JURIS_TRIP;
		} else if (!engine.isGrounded) {
			playerMatrix = JURIS_JUMP;
		} else if (phase === 'playing') {
			playerMatrix = Math.floor(engine.runAnimClock) % 2 === 0 ? JURIS_RUN_1 : JURIS_RUN_2;
		}
		drawSprite(ctx, playerMatrix, playerDrawX, playerDrawY, 3, palette);

		// 8. Dynamic Boss Monster & Floating Pixel Nameplate (Left Chaser)
		const bossFrames = BOSS_SPRITES[activeBoss.id];
		const bossFrameIdx = Math.floor(engine.bossAnimClock) % 2;
		const bossStrideBounce =
			phase === 'playing'
				? bossFrameIdx === 0
					? 0
					: -3
				: Math.round(Math.cos(engine.bossAnimClock) * 1.5);
		const bossDrawX = Math.round(engine.bossDisplayX);
		const bossDrawY = Math.round(GROUND_Y - 69 + bossStrideBounce);

		ctx.fillStyle = palette.faint;
		ctx.fillRect(bossDrawX + 10, GROUND_Y + 3, 46, 3);

		drawSprite(ctx, bossFrames[bossFrameIdx], bossDrawX, bossDrawY, 3, palette);

		if (phase === 'chomp' || phase === 'gameover') {
			const cx = playerDrawX + 18;
			const cy = GROUND_Y - 34;
			ctx.fillStyle = palette.ink;
			for (let a = 0; a < 8; a++) {
				const rad = (Math.PI * 2 * a) / 8;
				for (let step = 18; step <= 32; step += 4) {
					ctx.fillRect(
						Math.round(cx + Math.cos(rad) * step),
						Math.round(cy + Math.sin(rad) * step),
						3,
						3
					);
				}
			}
		}

		// Floating Pixel Nameplate above Boss Monster's head
		const namePx = w < 560 ? 1.35 : 1.55;
		const nameW = measurePixelText(activeBoss.nameplate, namePx) + 14;
		const nameH = 19;
		const bossCenterX = bossDrawX + 33;
		const clampedNameX = Math.max(
			8,
			Math.min(w - nameW - 8, Math.round(bossCenterX - nameW / 2))
		);
		const nameY = bossDrawY - 25;
		const highDanger = engine.danger >= 0.68 && phase === 'playing';

		drawPixelBox(
			ctx,
			clampedNameX,
			nameY,
			nameW,
			nameH,
			2,
			highDanger ? palette.ink : palette.bg,
			palette.ink
		);
		drawPixelText(
			ctx,
			activeBoss.nameplate,
			clampedNameX + nameW / 2,
			nameY + 4,
			namePx,
			highDanger ? palette.bg : palette.ink,
			'center'
		);
		const pointerX = Math.max(
			clampedNameX + 8,
			Math.min(clampedNameX + nameW - 8, bossCenterX)
		);
		ctx.fillStyle = palette.ink;
		ctx.fillRect(pointerX - 3, nameY + nameH, 6, 2);
		ctx.fillRect(pointerX - 1, nameY + nameH + 2, 2, 2);

		// 9. 8-Bit Shatter Particles
		for (const p of engine.particles) {
			ctx.fillStyle = p.tone === 'ink' ? palette.ink : palette.mid;
			ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
		}

		// 10. Upper-Mid Sky Floating Feedback Popups (+100!, OBJECTION! 5.0! — never collides with Boss Nameplates!)
		for (const pop of engine.popups) {
			const alpha = Math.min(1, pop.life / 0.28);
			ctx.save();
			ctx.globalAlpha = alpha;

			const headPx = 1.85;
			const pillW = Math.round(measurePixelText(pop.headline, headPx) + 20);
			const pillH = 25;
			const pillX = Math.max(12, Math.min(w - pillW - 12, Math.round(pop.x - pillW / 2)));
			const pillY = Math.round(pop.y - pillH / 2);

			drawPixelBox(
				ctx,
				pillX,
				pillY,
				pillW,
				pillH,
				2,
				pop.inverted ? palette.ink : palette.bg,
				palette.ink
			);
			drawPixelText(
				ctx,
				pop.headline,
				pillX + pillW / 2,
				pillY + 6,
				headPx,
				pop.inverted ? palette.bg : palette.ink,
				'center'
			);
			ctx.restore();
		}

		// 11. PHASE 1 OVERLAY: ADAPTIVE QUESTION FLASH CARD (WITH 1-SECOND INPUT LOCK & ODDS BADGE)
		if (phase === 'question_flash' && engine.activePrompt) {
			const card = engine.activePrompt;
			// Subtle translucent backdrop wash so characters stay visible while card pops sharply
			ctx.fillStyle = dark ? 'rgba(19, 31, 36, 0.56)' : 'rgba(247, 247, 247, 0.64)';
			ctx.fillRect(0, 26, w, h - 26);

			const cardW = card.source === 'mcq' ? Math.min(w - 20, 680) : Math.min(w - 24, 580);
			const bodyMaxW = cardW - 36;
			const questionStr = card.source === 'term' ? card.prompt : card.question;

			// Compute extra preview rows for Combo (a)/(b)/(c) statements or Positional A-D preview
			const hasSubRows =
				card.source === 'mcq' &&
				((card.isCombo && card.comboStatements.length > 0) ||
					card.hasPositionalSummary ||
					card.hasLetterRef);

			const fittedFlash = fitWrappedPrompt(
				ctx,
				questionStr,
				bodyMaxW,
				card.source === 'term' ? (w < 520 ? 15 : 17) : w < 520 ? 12.5 : 14,
				card.source === 'term' ? 12 : 7.5,
				card.source === 'term' ? 2 : hasSubRows ? 7 : 10
			);
			const qLineH = Math.max(10, Math.round(fittedFlash.fontPx + (fittedFlash.lines.length >= 7 ? 3.2 : 4.5)));
			const qBlockH = Math.max(40, fittedFlash.lines.length * qLineH + 10);

			let subLines: string[] = [];
			let subFontPx = 9.5;
			if (card.source === 'mcq') {
				if (card.isCombo && card.comboStatements.length > 0) {
					const joined = card.comboStatements.map((s) => s.trim());
					ctx.font = `700 9.5px ui-monospace, 'JetBrains Mono', SFMono-Regular, Menlo, Consolas, monospace`;
					const perStmtLines = joined.flatMap((s) => wrapTextLines(ctx, s, bodyMaxW - 14));
					if (perStmtLines.length <= 5) {
						subLines = perStmtLines;
						subFontPx = 9.5;
					} else {
						subFontPx = 8.25;
						ctx.font = `700 ${subFontPx}px ui-monospace, 'JetBrains Mono', SFMono-Regular, Menlo, Consolas, monospace`;
						subLines = joined.flatMap((s) => wrapTextLines(ctx, s, bodyMaxW - 14)).slice(0, 6);
					}
				} else if (card.hasPositionalSummary || card.hasLetterRef) {
					const optsLine = card.options
						.map((o, idx) => `${String.fromCharCode(65 + idx)}) ${o}`)
						.join('  ·  ');
					const fitOpts = fitWrappedPrompt(ctx, optsLine, bodyMaxW - 14, 9.5, 8.0, 3);
					subLines = fitOpts.lines;
					subFontPx = fitOpts.fontPx;
				}
			}

			const subLineH = Math.round(subFontPx + 3.5);
			const subBoxH = subLines.length > 0 ? subLines.length * subLineH + 10 : 0;
			const tfPillH = card.source === 'mcq' && card.isTrueFalse ? 18 : 0;

			const headerH = 40;
			const footerH = 60;
			const rawCardH = headerH + qBlockH + (subBoxH > 0 ? subBoxH + 6 : 0) + (tfPillH > 0 ? tfPillH + 4 : 0) + footerH;
			const cardH = Math.max(card.source === 'term' ? 168 : 186, Math.min(h - 32, rawCardH));
			const cardX = Math.round((w - cardW) / 2);
			const cardY = Math.max(24, Math.round((h - cardH) / 2));

			// Solid 8-bit pixel drop-shadow + crisp card frame
			ctx.fillStyle = palette.ink;
			ctx.fillRect(cardX + 5, cardY + 5, cardW, cardH);
			drawPixelBox(ctx, cardX, cardY, cardW, cardH, 3, palette.bg, palette.ink);

			// Header Row: Subject Badge + Exam/Topic/Boss + Likelihood Badge + Countdown Seconds
			const bossInfo = BOSS_BY_CATEGORY[card.category];
			const subjBadge = `[${bossInfo.shortTag}]`;
			const badgePx = 1.45;
			const badgeW = Math.round(measurePixelText(subjBadge, badgePx) + 12);

			ctx.fillStyle = palette.ink;
			ctx.fillRect(cardX + 14, cardY + 12, badgeW, 19);
			drawPixelText(ctx, subjBadge, cardX + 20, cardY + 16, badgePx, palette.bg, 'left');

			const headerMidText =
				card.source === 'mcq'
					? card.topicName.toUpperCase().slice(0, w >= 580 ? 28 : 16)
					: `VS. ${bossInfo.nameplate}`;
			if (w >= 460) {
				drawPixelText(
					ctx,
					headerMidText,
					cardX + 14 + badgeW + 9,
					cardY + 17,
					1.25,
					palette.mid,
					'left'
				);
			}

			const remainingSec = Math.max(0, engine.flashDuration - engine.flashElapsed);
			const secText = `${remainingSec.toFixed(1)}S`;
			drawPixelText(
				ctx,
				secText,
				cardX + cardW - 14,
				cardY + 16,
				1.5,
				remainingSec <= 2.0 ? palette.ink : palette.mid,
				'right'
			);

			// Likelihood ("Percentage of Coming Up") Badge left of timer when playing MCQs
			if (engine.activeLikelihoodText && w >= 500) {
				const oddsPx = 1.15;
				const oddsW = Math.round(measurePixelText(engine.activeLikelihoodText, oddsPx) + 10);
				const secW = measurePixelText(secText, 1.5);
				const oddsX = cardX + cardW - 22 - Math.round(secW) - oddsW;
				if (oddsX > cardX + badgeW + 95) {
					drawPixelBox(
						ctx,
						oddsX,
						cardY + 12,
						oddsW,
						17,
						1,
						engine.activeLikelihoodTier === 'high' ? palette.ink : palette.bannerBg,
						palette.ink
					);
					drawPixelText(
						ctx,
						engine.activeLikelihoodText,
						oddsX + 5,
						cardY + 16,
						oddsPx,
						engine.activeLikelihoodTier === 'high' ? palette.bg : palette.ink,
						'left'
					);
				}
			}

			// Divider rule
			ctx.fillStyle = palette.faint;
			ctx.fillRect(cardX + 14, cardY + 37, cardW - 28, 2);

			// Question Body
			const bodyTopY = cardY + 44;
			const barY = cardY + cardH - 56;
			const availableBodyEnd = barY - 6 - (subBoxH > 0 ? subBoxH + 6 : 0) - (tfPillH > 0 ? tfPillH + 4 : 0);
			const totalQTextH = fittedFlash.lines.length * qLineH;
			const qStartY =
				bodyTopY +
				Math.max(qLineH / 2, Math.round((availableBodyEnd - bodyTopY - totalQTextH) / 2) + qLineH / 2);

			ctx.font = `800 ${fittedFlash.fontPx}px ui-monospace, 'JetBrains Mono', SFMono-Regular, Menlo, Consolas, monospace`;
			ctx.fillStyle = palette.ink;
			ctx.textBaseline = 'middle';
			ctx.textAlign = 'center';
			for (let i = 0; i < fittedFlash.lines.length; i++) {
				ctx.fillText(fittedFlash.lines[i], cardX + cardW / 2, qStartY + i * qLineH);
			}
			ctx.textAlign = 'left';

			// Optional Combo / Positional Choices inset box or T/F Wave Indicator
			if (subLines.length > 0) {
				const subY = availableBodyEnd + 4;
				drawPixelBox(ctx, cardX + 18, subY, cardW - 36, subBoxH, 1, palette.bannerBg, palette.mid);
				ctx.font = `700 ${subFontPx}px ui-monospace, 'JetBrains Mono', SFMono-Regular, Menlo, Consolas, monospace`;
				ctx.fillStyle = palette.ink;
				ctx.textBaseline = 'middle';
				const sY = subY + Math.round((subBoxH - subLines.length * subLineH) / 2) + subLineH / 2;
				for (let si = 0; si < subLines.length; si++) {
					ctx.fillText(subLines[si], cardX + 25, sY + si * subLineH);
				}
			} else if (card.source === 'mcq' && card.isTrueFalse) {
				const tfLabel = '[TRUE OR FALSE · 2 OBSTACLES]';
				const tfW = Math.round(measurePixelText(tfLabel, 1.2) + 14);
				const tfX = Math.round(cardX + (cardW - tfW) / 2);
				const tfY = barY - 22;
				drawPixelBox(ctx, tfX, tfY, tfW, 17, 1, palette.bannerBg, palette.mid);
				drawPixelText(ctx, tfLabel, cardX + cardW / 2, tfY + 4, 1.2, palette.ink, 'center');
			}

			// Shrinking 8-Bit Pixel Progress Bar
			const barX = cardX + 20;
			const barW = cardW - 40;
			const barH = 12;
			drawPixelBox(ctx, barX, barY, barW, barH, 2, palette.bannerBg, palette.ink);

			const pctLeft = Math.max(0, Math.min(1, remainingSec / Math.max(1, engine.flashDuration)));
			const innerMaxW = barW - 8;
			const filledW = Math.round(innerMaxW * pctLeft);
			ctx.fillStyle = palette.ink;
			for (let sx = 0; sx < filledW; sx += 7) {
				const segW = Math.min(5, filledW - sx);
				if (segW > 0) {
					ctx.fillRect(barX + 4 + sx, barY + 4, segW, barH - 8);
				}
			}

			// Footer Status: 0.0s - 1.0s Locked ("READ QUESTION...") vs >=1.0s Skippable ("[SPACE / TAP] TO SPRINT!")
			const isLocked = engine.flashElapsed < QUESTION_FLASH_LOCK;
			if (isLocked) {
				drawPixelText(
					ctx,
					'READ QUESTION...',
					cardX + cardW / 2,
					barY + 23,
					1.6,
					palette.mid,
					'center'
				);
			} else {
				const ctaText = '[SPACE / TAP] TO SPRINT!';
				const ctaPx = w < 480 ? 1.45 : 1.65;
				const ctaW = Math.round(measurePixelText(ctaText, ctaPx) + 22);
				const ctaX = Math.round(cardX + (cardW - ctaW) / 2);
				const ctaY = barY + 18;
				const pulseInvert = Math.floor(engine.blinkClock * 4) % 2 === 0;

				if (pulseInvert) {
					ctx.fillStyle = palette.ink;
					ctx.fillRect(ctaX, ctaY, ctaW, 25);
					drawPixelText(
						ctx,
						ctaText,
						cardX + cardW / 2,
						ctaY + 7,
						ctaPx,
						palette.bg,
						'center'
					);
				} else {
					drawPixelBox(ctx, ctaX, ctaY, ctaW, 25, 2, palette.bg, palette.ink);
					drawPixelText(
						ctx,
						ctaText,
						cardX + cardW / 2,
						ctaY + 7,
						ctaPx,
						palette.ink,
						'center'
					);
				}
			}
		}

		// 12. Idle Title Marquee on Canvas
		if (phase === 'idle') {
			const cardW = Math.min(w - 36, 480);
			const cardH = 132;
			const cardX = Math.round((w - cardW) / 2);
			const cardY = 44;

			drawPixelBox(ctx, cardX, cardY, cardW, cardH, 3, palette.bannerBg, palette.ink);
			drawPixelText(
				ctx,
				'JURIS RUN',
				w / 2,
				cardY + 16,
				w < 480 ? 3 : 3.5,
				palette.ink,
				'center'
			);
			drawPixelText(
				ctx,
				'RUN THROUGH RIGHT · JUMP OVER WRONG',
				w / 2,
				cardY + 51,
				w < 480 ? 1.25 : 1.5,
				palette.mid,
				'center'
			);

			const deckMeta =
				loadingMcqs
					? 'LOADING SUBJECT MCQS...'
					: activeDeckPool.length === 0
						? '0 QUESTIONS MATCH FILTERS'
						: `${activeDeckPool.length} READY · ${useWeightedOdds && deckSource !== 'terms' ? 'MOCK EXAM ODDS' : 'UNIFORM SHUFFLE'}`;
			drawPixelText(ctx, deckMeta, w / 2, cardY + 69, 1.2, palette.mid, 'center');

			if (loadingMcqs) {
				const waitText = 'LOADING BANK...';
				const btnW = measurePixelText(waitText, 1.5) + 22;
				const btnX = Math.round((w - btnW) / 2);
				const btnY = cardY + 90;
				drawPixelBox(ctx, btnX, btnY, btnW, 24, 2, palette.bg, palette.mid);
				drawPixelText(ctx, waitText, w / 2, btnY + 6, 1.5, palette.mid, 'center');
			} else if (activeDeckPool.length === 0) {
				const emptyText = 'RESET FILTERS ABOVE TO PLAY';
				const btnW = measurePixelText(emptyText, 1.3) + 20;
				const btnX = Math.round((w - btnW) / 2);
				const btnY = cardY + 90;
				drawPixelBox(ctx, btnX, btnY, btnW, 24, 2, palette.bg, palette.ink);
				drawPixelText(ctx, emptyText, w / 2, btnY + 6, 1.3, palette.ink, 'center');
			} else if (Math.floor(engine.blinkClock * 2.4) % 2 === 0) {
				const btnText = '[SPACE] OR TAP TO START';
				const btnW = measurePixelText(btnText, 1.7) + 22;
				const btnX = Math.round((w - btnW) / 2);
				const btnY = cardY + 89;
				ctx.fillStyle = palette.ink;
				ctx.fillRect(btnX, btnY, btnW, 26);
				drawPixelText(ctx, btnText, w / 2, btnY + 7, 1.7, palette.bg, 'center');
			}
		}

		ctx.restore();
	}

	// Render mini 8-bit Boss portraits in the "Meet the Chasers" strip
	$effect(() => {
		const dark = theme.resolved === 'dark';
		const palette = getArcadePalette(dark);
		for (const boss of ALL_BOSSES) {
			const c = bossPreviewCanvases[boss.id];
			if (!c) continue;
			const ctx = c.getContext('2d');
			if (!ctx) continue;
			ctx.imageSmoothingEnabled = false;
			ctx.clearRect(0, 0, c.width, c.height);
			drawSprite(ctx, BOSS_SPRITES[boss.id][0], 2, 2, 2, palette);
		}
	});

	// Main Canvas ResizeObserver + requestAnimationFrame game loop with clean unmount teardown
	$effect(() => {
		const canvas = canvasEl;
		if (!canvas) return;
		const ctx = canvas.getContext('2d');
		if (!ctx) return;

		const syncCanvasSize = () => {
			const rect = canvas.getBoundingClientRect();
			const cssW = Math.max(300, rect.width || 800);
			const cssH = Math.max(260, rect.height || 340);
			const dpr = Math.min(window.devicePixelRatio || 1, 2);

			const logicalW = Math.max(400, Math.round(LOGICAL_H * (cssW / cssH)));
			engine.logicalW = logicalW;
			engine.dpr = dpr;

			canvas.width = Math.round(logicalW * dpr);
			canvas.height = Math.round(LOGICAL_H * dpr);
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
			ctx.imageSmoothingEnabled = false;

			if (engine.clouds.length === 0) {
				initBackdropEntities(logicalW);
			}
		};

		syncCanvasSize();
		const ro = new ResizeObserver(() => syncCanvasSize());
		ro.observe(canvas);

		let rafId = 0;
		let lastTime = performance.now();

		const loop = (now: number) => {
			const rawDt = (now - lastTime) / 1000;
			lastTime = now;

			const modalActive = ui.searchOpen || ui.disclaimerOpen;
			const dt = modalActive ? 0 : Math.min(0.05, Math.max(0, rawDt));

			updateSimulation(dt);
			renderFrame(ctx);
			rafId = requestAnimationFrame(loop);
		};

		rafId = requestAnimationFrame(loop);

		return () => {
			cancelAnimationFrame(rafId);
			ro.disconnect();
			silenceArcadeAudio();
		};
	});

	function isOverlayOrInputFocused(e: KeyboardEvent): boolean {
		if (ui.searchOpen || ui.disclaimerOpen) return true;
		if (document.querySelector('[role="dialog"]')) return true;
		const t = e.target as HTMLElement | null;
		if (!t) return false;
		return (
			t.isContentEditable ||
			['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) ||
			!!t.closest('input, textarea, select, [contenteditable]')
		);
	}

	function handleKeyDown(e: KeyboardEvent) {
		if (e.metaKey || e.ctrlKey || e.altKey) return;
		if (isOverlayOrInputFocused(e)) return;

		const isJumpKey =
			e.code === 'Space' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W';
		const isDropKey = e.key === 'ArrowDown' || e.key === 's' || e.key === 'S';

		if (isJumpKey) {
			e.preventDefault();
			if (!e.repeat) {
				triggerPrimaryAction();
			}
		} else if (isDropKey && phase === 'playing' && !engine.isGrounded) {
			e.preventDefault();
			engine.fastDrop = true;
			engine.jumpHeld = false;
		}
	}

	function handleKeyUp(e: KeyboardEvent) {
		const isJumpKey =
			e.code === 'Space' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W';
		if (isJumpKey) {
			triggerJumpRelease();
		}
	}

	function handleCanvasPointerDown(e: PointerEvent) {
		if (phase === 'gameover') return;
		e.preventDefault();
		(e.currentTarget as HTMLElement)?.setPointerCapture?.(e.pointerId);
		triggerPrimaryAction();
	}

	function handleCanvasPointerUp(e: PointerEvent) {
		if (phase === 'gameover') return;
		e.preventDefault();
		triggerJumpRelease();
	}
</script>

<svelte:head>
	<title>Juris Run · Arcade — Juris Lord</title>
</svelte:head>

<svelte:window onkeydown={handleKeyDown} onkeyup={handleKeyUp} />

<div class="mx-auto flex max-w-[74rem] flex-col gap-6 px-4 pt-6 pb-14 sm:px-8 sm:pt-8">
	<!-- Top Header & HI Score Badge -->
	<div class="flex flex-col gap-3">
		<Breadcrumbs
			items={[
				{ label: 'Home', href: '/' },
				{ label: 'Arcade', href: '/arcade' },
				{ label: 'Juris Run' }
			]}
		/>

		<div class="flex flex-wrap items-end justify-between gap-4">
			<div class="flex flex-col gap-1.5">
				<div class="flex flex-wrap items-center gap-2">
					<span
						class="inline-flex items-center gap-1.5 rounded-full border-2 border-[#A55EEA]/40 bg-[#F3E8FF] px-3 py-0.5 text-xs font-extrabold tracking-wide text-[#8930C9] uppercase dark:border-[#CE82FF]/40 dark:bg-[#CE82FF]/20 dark:text-[#DDA6FF]"
					>
						<Gamepad2 class="size-3.5" strokeWidth={2.5} /> 8-Bit Law Arcade
					</span>
					<span
						class="inline-flex items-center gap-1 rounded-full border-2 border-slate-200 bg-white px-2.5 py-0.5 font-mono text-[0.7rem] font-extrabold tracking-wider text-slate-600 uppercase dark:border-[#2B434E] dark:bg-[#1A2C34] dark:text-slate-300"
					>
						Chaser: {selectedPack === 'All (Chaos Mix)' ? 'Dynamic Chaos Mix' : activeBoss.displayName}
					</span>
					{#if isBankFallback}
						<span
							class="inline-flex items-center gap-1 rounded-full border-2 border-[#E5B400]/50 bg-[#FFF5CC] px-2.5 py-0.5 text-[0.7rem] font-extrabold tracking-wide text-[#946200] dark:border-[#FFC800]/40 dark:bg-[#FFC800]/15 dark:text-[#FFD633]"
						>
							{deckSource === 'mcqs' ? 'MCQ Bank' : 'Term Bank'}: {resolvedBankShort} ({activeSemShort} coming soon)
						</span>
					{/if}
				</div>
				<h1 class="font-brand text-3xl leading-tight font-extrabold sm:text-4xl">
					Juris <span class="text-[#58CC02]">Run</span>
				</h1>
				<p class="max-w-2xl text-sm font-semibold text-muted-foreground sm:text-base">
					Read the clue, launch into the sprint wave, run through right answers, and jump over traps—now powered by Arcade Terms &amp; real Bar/Subject MCQs!
				</p>
			</div>

			<!-- HI Score & Sound Controls -->
			<div class="flex flex-wrap items-center gap-2.5">
				<div
					class="inline-flex h-11 items-center gap-2.5 rounded-2xl border-2 border-[#E5B400] border-b-4 bg-[#FFF5CC] px-4 text-xs font-extrabold tracking-wider text-[#946200] uppercase tabular-nums dark:border-[#FFC800]/50 dark:bg-[#FFC800]/15 dark:text-[#FFD633]"
					title="All-time Juris Run High Score"
				>
					<Trophy class="size-4 shrink-0 text-[#E5A000] dark:text-[#FFD633]" strokeWidth={2.5} />
					<span class="font-mono text-sm font-black">HI {padScore(hiScore)}</span>
					{#if bestTerms > 0}
						<span class="border-l-2 border-[#E5B400]/40 pl-2 text-[0.7rem] opacity-85">
							{bestTerms} terms
						</span>
					{/if}
				</div>

				<button
					type="button"
					onclick={toggleMute}
					aria-pressed={!muted}
					aria-label={muted ? 'Unmute 8-bit arcade audio' : 'Mute 8-bit arcade audio'}
					class={cn(
						'inline-flex h-11 cursor-pointer items-center gap-2 rounded-2xl border-2 border-b-4 px-3.5 text-xs font-extrabold tracking-wide uppercase transition-all active:border-b-2 active:translate-y-0.5',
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
	<ArcadeInGameNav currentGameId="juris-run" />

	<!-- 8-Bit Game Cabinet Frame -->
	<div
		class="relative overflow-hidden rounded-3xl border-2 border-b-4 border-slate-200 bg-[#F7F7F7] shadow-xs dark:border-[#2B434E] dark:bg-[#131F24]"
	>
		<!-- Top-Right Cabinet Mute/Unmute Toggle Icon -->
		<button
			type="button"
			onclick={toggleMute}
			onpointerdown={(e) => e.stopPropagation()}
			aria-label={muted ? 'Unmute game cabinet sound' : 'Mute game cabinet sound'}
			title={muted ? 'Unmute 8-bit SFX' : 'Mute 8-bit SFX'}
			class="absolute top-2.5 right-2.5 z-20 grid size-9 cursor-pointer place-items-center rounded-xl border-2 border-[#535353]/35 bg-[#F7F7F7]/90 text-[#535353] transition-transform hover:scale-105 active:scale-95 dark:border-[#E5E7EB]/35 dark:bg-[#131F24]/90 dark:text-[#E5E7EB]"
		>
			{#if muted}
				<VolumeX class="size-4" strokeWidth={2.5} />
			{:else}
				<Volume2 class="size-4" strokeWidth={2.5} />
			{/if}
		</button>

		<!-- Responsive 8-Bit HTML5 Canvas -->
		<canvas
			bind:this={canvasEl}
			onpointerdown={handleCanvasPointerDown}
			onpointerup={handleCanvasPointerUp}
			onpointercancel={handleCanvasPointerUp}
			aria-label="Juris Run 8-bit endless law chase game canvas. Read the 5-second question card, press Space or tap to sprint, stay grounded to smash right answers, and jump over wrong answers."
			class="block aspect-[16/6] min-h-[340px] w-full cursor-pointer touch-none select-none"
		></canvas>

		<!-- Game Over Study Recap Overlay -->
		{#if phase === 'gameover'}
			<div
				role="region"
				aria-live="polite"
				aria-label="Game over recap"
				class="absolute inset-0 z-10 flex items-center justify-center bg-[#F7F7F7]/88 p-3 backdrop-blur-[1.5px] sm:p-5 dark:bg-[#131F24]/88"
			>
				<div
					class="flex w-full max-w-xl flex-col gap-3.5 rounded-2xl border-2 border-b-4 border-[#535353] bg-[#F7F7F7] p-4 font-mono text-[#535353] shadow-xl sm:p-5 dark:border-[#E5E7EB] dark:bg-[#131F24] dark:text-[#E5E7EB]"
				>
					<div class="flex flex-wrap items-start justify-between gap-2 border-b-2 border-[#535353]/25 pb-2.5 dark:border-[#E5E7EB]/25">
						<div>
							<p class="text-[0.7rem] font-extrabold tracking-widest uppercase opacity-75">
								GAME OVER · 5.0 RECITATION
							</p>
							<h2 class="text-lg leading-snug font-black sm:text-xl">
								Devoured by <span class="underline decoration-2 underline-offset-4">{activeBoss.displayName}</span>!
							</h2>
						</div>

						<div class="flex items-center gap-2">
							{#if isNewRecord}
								<span
									class="rounded-md bg-[#535353] px-2 py-0.5 text-[0.68rem] font-black tracking-wider text-[#F7F7F7] uppercase dark:bg-[#E5E7EB] dark:text-[#131F24]"
								>
									NEW HI!
								</span>
							{/if}
							<div class="text-right text-xs font-extrabold tabular-nums">
								<div>SCORE {padScore(finalScore)}</div>
								<div class="opacity-75">MASTERED {termsMastered}</div>
							</div>
						</div>
					</div>

					{#if fatalRecap}
						{@const card = fatalRecap.card}
						<div
							class="flex max-h-[210px] flex-col gap-1.5 overflow-y-auto rounded-xl border-2 border-[#535353]/35 bg-black/[0.03] p-3 dark:border-[#E5E7EB]/35 dark:bg-white/[0.04]"
						>
							<div class="flex flex-wrap items-center justify-between gap-1.5">
								<span class="text-[0.68rem] font-black tracking-wider uppercase opacity-80">
									{fatalRecap.kind === 'tripped'
										? '⚠️ FATAL MISTAKE (TRIPPED ON TRAP)'
										: '⚠️ FATAL MISTAKE (MISSED TARGET)'}
								</span>
								<div class="flex items-center gap-1.5">
									{#if card.source === 'mcq'}
										{@const w = getCardEffectiveWeight(card)}
										<span class="rounded bg-[#535353]/12 px-1.5 py-0.5 text-[0.64rem] font-black uppercase dark:bg-[#E5E7EB]/15">
											{formatWeightMultiplier(w)} ODDS
											{#if fatalRecap.syncedDelta}
												({formatWeightDelta(userStorage.getExamWeight(card.id))})
											{/if}
										</span>
									{/if}
									<span class="text-[0.68rem] font-bold uppercase opacity-75">
										[{BOSS_BY_CATEGORY[card.category].shortTag}]
									</span>
								</div>
							</div>

							{#if card.source === 'term'}
								<p class="text-sm font-black tracking-wide uppercase">
									{card.term}
								</p>
								<p class="font-sans text-xs leading-relaxed font-bold sm:text-[0.8125rem]">
									{card.definition}
								</p>
								{#if fatalRecap.kind === 'tripped' && fatalRecap.wantedCard && fatalRecap.wantedCard.id !== card.id}
									{@const wanted = fatalRecap.wantedCard}
									<p class="mt-0.5 border-t border-[#535353]/20 pt-1.5 font-sans text-[0.72rem] font-bold opacity-80 dark:border-[#E5E7EB]/20">
										Active prompt wanted:
										<span class="font-mono font-black">
											{wanted.source === 'term' ? wanted.term : wanted.options[wanted.correctIndex]}
										</span>
										— {wanted.source === 'term' ? wanted.definition : wanted.explanation}
									</p>
								{/if}
							{:else}
								<p class="font-sans text-xs leading-snug font-extrabold sm:text-[0.8125rem]">
									{card.question}
								</p>
								{#if card.isCombo && card.comboStatements.length > 0}
									<p class="font-sans text-[0.7rem] leading-snug font-semibold opacity-80">
										{card.comboStatements.join(' · ')}
									</p>
								{/if}
								{#if fatalRecap.kind === 'tripped' && fatalRecap.trippedLabel}
									<p class="font-sans text-[0.72rem] font-bold text-[#B91C1C] dark:text-[#FCA5A5]">
										Tripped on: {fatalRecap.trippedLabel}
									</p>
								{/if}
								<p class="font-sans text-[0.75rem] font-extrabold text-[#15803D] dark:text-[#86EFAC]">
									Correct answer: {card.options[card.correctIndex]}
								</p>
								{#if card.explanation}
									<p class="font-sans text-[0.72rem] leading-relaxed font-semibold opacity-90">
										{card.explanation}
									</p>
								{/if}
								{#if card.legalBasis}
									<p class="font-sans text-[0.68rem] font-bold opacity-70">
										Basis: {card.legalBasis}
									</p>
								{/if}
							{/if}
						</div>
					{/if}

					<div class="flex flex-wrap items-center justify-between gap-3 pt-0.5">
						<span class="text-[0.7rem] font-bold tracking-wide uppercase opacity-75">
							HI {padScore(hiScore)} · {selectedPack}
						</span>
						<button
							type="button"
							onclick={() => startNewRun()}
							class="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border-2 border-b-4 border-[#535353] bg-[#535353] px-4 font-mono text-xs font-black tracking-wider text-[#F7F7F7] uppercase transition-all hover:opacity-92 active:border-b-2 active:translate-y-0.5 dark:border-[#E5E7EB] dark:bg-[#E5E7EB] dark:text-[#131F24]"
						>
							<RotateCcw class="size-3.5" strokeWidth={2.75} /> [SPACE] PLAY AGAIN
						</button>
					</div>
				</div>
			</div>
		{/if}
	</div>

	<!-- Crisp "HOW TO PLAY" Micro-Legend -->
	<div
		class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-b-4 border-slate-200 bg-card px-4 py-3.5 sm:px-5 dark:border-[#2B434E]"
	>
		<div class="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-extrabold sm:text-sm">
			<span class="inline-flex items-center gap-2 text-foreground">
				<span
					class="inline-grid size-7 place-items-center rounded-lg border-2 border-[#46A302]/40 bg-[#D7FFB8] text-sm dark:border-[#58CC02]/40 dark:bg-[#58CC02]/20"
					aria-hidden="true">🏃</span
				>
				<span><strong class="text-[#46A302] dark:text-[#7BE328]">RUN THROUGH</strong> = Right Answer (+100 &amp; Next Clue)</span>
			</span>

			<span class="inline-flex items-center gap-2 text-foreground">
				<span
					class="inline-grid size-7 place-items-center rounded-lg border-2 border-[#1899D6]/40 bg-[#DDF4FF] text-sm dark:border-[#1CB0F6]/40 dark:bg-[#1CB0F6]/20"
					aria-hidden="true">⬆️</span
				>
				<span><strong class="text-[#1899D6] dark:text-[#66D1FF]">SPACE / TAP</strong> = Skip Flash (after 1s) &amp; Jump Traps</span>
			</span>
		</div>

		<span class="inline-flex items-center gap-1.5 text-xs font-extrabold tracking-wide text-muted-foreground uppercase">
			<Zap class="size-3.5 text-[#FF9600]" strokeWidth={2.5} /> Smooth ramp every 4 answers (up to 1.5x Max!)
		</span>
	</div>

	<!-- Deck Bank Source & MCQ Filters (Cleanly Positioned Below the Game Cabinet) -->
	<div
		class="flex flex-col gap-2.5 rounded-2xl border-2 border-b-4 border-slate-200 bg-card p-3 sm:px-4 dark:border-[#2B434E]"
	>
		<div class="flex flex-wrap items-center justify-between gap-2">
			<!-- Source Mode Switcher (Default: Quick Terms Only) -->
			<div role="group" aria-label="Select question bank source" class="flex flex-wrap items-center gap-1.5">
				<span class="mr-1 inline-flex items-center gap-1 text-[0.68rem] font-extrabold tracking-wider text-muted-foreground uppercase">
					<Layers class="size-3.5" strokeWidth={2.5} /> Bank:
				</span>
				<button
					type="button"
					aria-pressed={deckSource === 'terms'}
					onclick={(e) => selectDeckSource('terms', e)}
					class={cn(
						'h-8 cursor-pointer rounded-xl border-2 border-b-[3px] px-2.5 text-[0.7rem] font-extrabold tracking-wide uppercase transition-all active:border-b-2 active:translate-y-0.5',
						deckSource === 'terms'
							? 'border-[#8930C9] bg-[#A55EEA] text-white'
							: 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[#2B434E] dark:bg-[#131F24] dark:text-slate-300'
					)}
				>
					Quick Terms Only
				</button>
				<button
					type="button"
					aria-pressed={deckSource === 'mcqs'}
					onclick={(e) => selectDeckSource('mcqs', e)}
					class={cn(
						'h-8 cursor-pointer rounded-xl border-2 border-b-[3px] px-2.5 text-[0.7rem] font-extrabold tracking-wide uppercase transition-all active:border-b-2 active:translate-y-0.5',
						deckSource === 'mcqs'
							? 'border-[#1899D6] bg-[#1CB0F6] text-white'
							: 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[#2B434E] dark:bg-[#131F24] dark:text-slate-300'
					)}
				>
					Subject MCQs
				</button>
				<button
					type="button"
					aria-pressed={deckSource === 'mix'}
					onclick={(e) => selectDeckSource('mix', e)}
					class={cn(
						'h-8 cursor-pointer rounded-xl border-2 border-b-[3px] px-2.5 text-[0.7rem] font-extrabold tracking-wide uppercase transition-all active:border-b-2 active:translate-y-0.5',
						deckSource === 'mix'
							? 'border-[#46A302] bg-[#58CC02] text-white'
							: 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[#2B434E] dark:bg-[#131F24] dark:text-slate-300'
					)}
				>
					Mix (Terms + MCQs)
				</button>
			</div>

			<!-- Adaptive Likelihood ("Percentage of Coming Up") Toggles & Live Count -->
			<div class="flex flex-wrap items-center gap-1.5">
				{#if deckSource !== 'terms'}
					<button
						type="button"
						aria-pressed={useWeightedOdds}
						onclick={(e) => {
							useWeightedOdds = !useWeightedOdds;
							resetToIdle(selectedPack);
							(e.currentTarget as HTMLButtonElement)?.blur();
						}}
						title="Weight question frequency using Mock Exam probabilities (Finals weights + missed/mastered odds)"
						class={cn(
							'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border-2 border-b-[3px] px-2.5 text-[0.7rem] font-extrabold tracking-wide uppercase transition-all active:border-b-2 active:translate-y-0.5',
							useWeightedOdds
								? 'border-[#E5A000] bg-[#FFF5CC] text-[#946200] dark:border-[#FFC800]/60 dark:bg-[#FFC800]/15 dark:text-[#FFD633]'
								: 'border-slate-200 bg-white text-slate-500 dark:border-[#2B434E] dark:bg-[#131F24] dark:text-slate-400'
						)}
					>
						<Percent class="size-3.5" strokeWidth={2.5} />
						{useWeightedOdds ? 'Mock Exam Odds: ON' : 'Uniform Shuffle'}
					</button>

					<button
						type="button"
						aria-pressed={syncOdds}
						onclick={(e) => {
							syncOdds = !syncOdds;
							(e.currentTarget as HTMLButtonElement)?.blur();
						}}
						title="Update Mock Exam & Juris Run question likelihood (-50% on clean smash, +50% on trip/miss)"
						class={cn(
							'inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl border-2 border-b-[3px] px-2.5 text-[0.7rem] font-extrabold tracking-wide uppercase transition-all active:border-b-2 active:translate-y-0.5',
							syncOdds
								? 'border-[#46A302]/60 bg-[#D7FFB8]/80 text-[#3F8D02] dark:border-[#58CC02]/50 dark:bg-[#58CC02]/15 dark:text-[#7BE328]'
								: 'border-slate-200 bg-white text-slate-500 dark:border-[#2B434E] dark:bg-[#131F24] dark:text-slate-400'
						)}
					>
						<Sparkles class="size-3" strokeWidth={2.5} />
						{syncOdds ? 'Sync Odds' : 'No Sync'}
					</button>
				{/if}

				<span
					class="inline-flex h-8 items-center gap-1.5 rounded-xl border-2 border-slate-200 bg-slate-50 px-2.5 font-mono text-[0.7rem] font-extrabold text-slate-600 tabular-nums dark:border-[#2B434E] dark:bg-[#131F24] dark:text-slate-300"
				>
					{#if loadingMcqs}
						<Loader2 class="size-3.5 animate-spin text-[#1CB0F6]" /> Loading…
					{:else}
						{activeDeckPool.length} ready
					{/if}
				</span>
			</div>
		</div>

		<!-- Contextual MCQ Subject + Topic Dropdowns & Quick Filters (All, Mock, Missed) -->
		{#if deckSource !== 'terms'}
			<div class="flex flex-col gap-2 border-t border-slate-200/80 pt-2.5 dark:border-[#2B434E]">
				<!-- Row A: Dropdown 1 (Main Subject) + Dropdown 2 (Specific Topics for Subject) -->
				<div class="flex flex-wrap items-center gap-2">
					<!-- Dropdown 1: Main Subject Only -->
					<label class="flex items-center gap-1.5 text-[0.68rem] font-extrabold text-muted-foreground uppercase">
						<span>Subject:</span>
						<select
							aria-label="Filter MCQs by main subject"
							value={subjectFilter}
							onchange={(e) => {
								const nextSubj = e.currentTarget.value;
								subjectFilter = nextSubj;
								if (nextSubj !== 'all') deckSource = 'mcqs';
								topicFilter = 'mock_finals';
								resetToIdle(selectedPack);
								e.currentTarget.blur();
							}}
							class="h-8 max-w-[215px] cursor-pointer rounded-xl border-2 border-slate-200 bg-white px-2.5 text-[0.72rem] font-extrabold text-slate-700 dark:border-[#2B434E] dark:bg-[#131F24] dark:text-slate-200"
						>
							{#if subjectOptionsWithCounts.length !== 1}
								<option value="all">
									All Subjects ({lengthScopedMcqs.length})
								</option>
							{/if}
							{#each subjectOptionsWithCounts as subj (subj.subjectId)}
								<option value={subj.subjectId}>
									{subj.label} ({subj.filteredCount})
								</option>
							{/each}
						</select>
					</label>

					<!-- Dropdown 2: Specific Topics / Exams for Chosen Subject -->
					<label class="flex items-center gap-1.5 text-[0.68rem] font-extrabold text-muted-foreground uppercase">
						<span>Topic:</span>
						<select
							aria-label="Filter MCQs by specific topic"
							value={topicFilter}
							onchange={(e) => {
								const nextTopic = e.currentTarget.value;
								if (nextTopic !== 'all') deckSource = 'mcqs';
								topicFilter = nextTopic;
								resetToIdle(selectedPack);
								e.currentTarget.blur();
							}}
							class="h-8 max-w-[250px] cursor-pointer rounded-xl border-2 border-slate-200 bg-white px-2.5 text-[0.72rem] font-extrabold text-slate-700 dark:border-[#2B434E] dark:bg-[#131F24] dark:text-slate-200"
						>
							{#if subjectFilter === 'all'}
								<option value="all">All Topics ({mcqPoolStats.total})</option>
								<option value="mock_finals">★ Mock Exams &amp; Finals ({mcqPoolStats.mockFinals})</option>
								<option disabled>── Select a subject to browse its topics ──</option>
							{:else}
								<option value="all">
									All {SUBJECT_MAIN_LABELS[subjectFilter] ?? 'Subject'} ({mcqPoolStats.total})
								</option>
								<option value="mock_finals">★ Mock Exams &amp; Finals ({mcqPoolStats.mockFinals})</option>
								{#if activeSubjectTopicGroups.exams.length > 0}
									<optgroup label="Exams & Quizzes">
										{#each activeSubjectTopicGroups.exams as tf (tf.key)}
											<option value={tf.key}>
												★ {tf.label} ({tf.filteredCount})
											</option>
										{/each}
									</optgroup>
								{/if}
								{#if activeSubjectTopicGroups.topics.length > 0}
									<optgroup label="Specific Topics & Rules">
										{#each activeSubjectTopicGroups.topics as tf (tf.key)}
											<option value={tf.key}>
												{tf.label} ({tf.filteredCount})
											</option>
										{/each}
									</optgroup>
								{/if}
								{#if activeSubjectTopicGroups.styles.length > 0}
									<optgroup label="Question Style & Tags">
										{#each activeSubjectTopicGroups.styles as tf (tf.key)}
											<option value={tf.key}>
												{tf.label} ({tf.filteredCount})
											</option>
										{/each}
									</optgroup>
								{/if}
							{/if}
						</select>
					</label>
				</div>

				<!-- Row B: Quick Filters (All, Mock, Missed) -->
				<div class="flex flex-wrap items-center gap-1.5">
					<span class="mr-0.5 inline-flex items-center gap-1 text-[0.68rem] font-extrabold tracking-wider text-muted-foreground uppercase">
						<Filter class="size-3.5" strokeWidth={2.5} /> Quick:
					</span>

					<button
						type="button"
						aria-pressed={topicFilter === 'all' && likelihoodFilter === 'all'}
						onclick={resetMcqFilters}
						class={cn(
							'h-7 cursor-pointer rounded-lg border px-2.5 text-[0.68rem] font-extrabold uppercase transition-colors',
							topicFilter === 'all' && likelihoodFilter === 'all'
								? 'border-[#1899D6] bg-[#DDF4FF] text-[#1899D6] dark:border-[#1CB0F6] dark:bg-[#1CB0F6]/20 dark:text-[#66D1FF]'
								: 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[#2B434E] dark:bg-[#131F24] dark:text-slate-300'
						)}
					>
						All ({mcqPoolStats.total})
					</button>

					<button
						type="button"
						aria-pressed={topicFilter === 'mock_finals'}
						onclick={(e) => {
							topicFilter = topicFilter === 'mock_finals' ? 'all' : 'mock_finals';
							resetToIdle(selectedPack);
							(e.currentTarget as HTMLButtonElement)?.blur();
						}}
						class={cn(
							'h-7 cursor-pointer rounded-lg border px-2.5 text-[0.68rem] font-extrabold uppercase transition-colors',
							topicFilter === 'mock_finals'
								? 'border-[#E5A000] bg-[#FFF5CC] text-[#946200] dark:border-[#FFC800] dark:bg-[#FFC800]/20 dark:text-[#FFD633]'
								: 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[#2B434E] dark:bg-[#131F24] dark:text-slate-300'
						)}
					>
						Mock ({mcqPoolStats.mockFinals})
					</button>

					<button
						type="button"
						aria-pressed={likelihoodFilter === 'missed'}
						onclick={(e) => {
							likelihoodFilter = likelihoodFilter === 'missed' ? 'all' : 'missed';
							resetToIdle(selectedPack);
							(e.currentTarget as HTMLButtonElement)?.blur();
						}}
						class={cn(
							'h-7 cursor-pointer rounded-lg border px-2.5 text-[0.68rem] font-extrabold uppercase transition-colors',
							likelihoodFilter === 'missed'
								? 'border-[#EA2B2B] bg-[#FFE4E4] text-[#C62828] dark:border-[#FF4B4B] dark:bg-[#FF4B4B]/20 dark:text-[#FF7878]'
								: 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[#2B434E] dark:bg-[#131F24] dark:text-slate-300'
						)}
					>
						Missed ({mcqPoolStats.missed})
					</button>
				</div>
			</div>
		{/if}
	</div>

	<!-- 8-Bit Faculty Boss Roster (All + 5 Bosses, Interactive Subject Filter) -->
	<section aria-label="Boss monster roster" class="flex flex-col gap-2.5">
		<div class="flex items-center justify-between">
			<h2 class="label-caps">The Chasers · Click All or a Boss to Drill Their Subject</h2>
			<span class="text-xs font-bold text-muted-foreground">{effectiveTermsResolution.items.length} quick terms + full subject MCQs</span>
		</div>
		<div class="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
			<button
				type="button"
				aria-pressed={selectedPack === 'All (Chaos Mix)'}
				onclick={(e) => selectPack('All (Chaos Mix)', e)}
				class={cn(
					'group flex cursor-pointer items-center gap-3 rounded-2xl border-2 border-b-4 p-3 text-left transition-all duration-150 hover:-translate-y-0.5 active:border-b-2 active:translate-y-0.5',
					selectedPack === 'All (Chaos Mix)'
						? 'border-[#1899D6] bg-[#DDF4FF]/65 dark:border-[#1CB0F6] dark:bg-[#1CB0F6]/15'
						: 'border-slate-200 bg-card hover:border-[#1CB0F6]/50 dark:border-[#2B434E]'
				)}
			>
				<div
					class="grid size-13 shrink-0 place-items-center rounded-xl border-2 border-slate-200 bg-[#F7F7F7] text-[#1899D6] dark:border-[#2B434E] dark:bg-[#131F24] dark:text-[#66D1FF]"
				>
					<Gamepad2 class="size-6" strokeWidth={2.5} />
				</div>
				<div class="min-w-0 flex-1">
					<p class="truncate font-mono text-xs font-black tracking-tight text-foreground uppercase">
						ALL (CHAOS MIX)
					</p>
					<p class="truncate text-[0.7rem] font-extrabold tracking-wide text-[#1899D6] uppercase dark:text-[#66D1FF]">
						ALL 5 SUBJECTS
					</p>
					<p class="line-clamp-1 text-[0.68rem] font-semibold text-muted-foreground">
						Rotate all bosses dynamically
					</p>
				</div>
			</button>

			{#each ALL_BOSSES as boss (boss.id)}
				{@const isSelected = selectedPack === boss.category}
				<button
					type="button"
					aria-pressed={isSelected}
					onclick={(e) => selectPack(boss.category, e)}
					class={cn(
						'group flex cursor-pointer items-center gap-3 rounded-2xl border-2 border-b-4 p-3 text-left transition-all duration-150 hover:-translate-y-0.5 active:border-b-2 active:translate-y-0.5',
						isSelected
							? 'border-[#1899D6] bg-[#DDF4FF]/65 dark:border-[#1CB0F6] dark:bg-[#1CB0F6]/15'
							: 'border-slate-200 bg-card hover:border-[#1CB0F6]/50 dark:border-[#2B434E]'
					)}
				>
					<div
						class="grid size-13 shrink-0 place-items-center rounded-xl border-2 border-slate-200 bg-[#F7F7F7] dark:border-[#2B434E] dark:bg-[#131F24]"
					>
						<canvas
							bind:this={bossPreviewCanvases[boss.id]}
							width="48"
							height="52"
							aria-hidden="true"
							class="size-11 [image-rendering:pixelated]"
						></canvas>
					</div>
					<div class="min-w-0 flex-1">
						<p class="truncate font-mono text-xs font-black tracking-tight text-foreground uppercase">
							{boss.nameplate}
						</p>
						<p class="truncate text-[0.7rem] font-extrabold tracking-wide text-[#1899D6] uppercase dark:text-[#66D1FF]">
							{boss.shortTag}
						</p>
						<p class="line-clamp-1 text-[0.68rem] font-semibold text-muted-foreground">
							{boss.epithet}
						</p>
					</div>
				</button>
			{/each}
		</div>
	</section>
</div>
