<script lang="ts">
	import { Gamepad2, RotateCcw, Trophy, Volume2, VolumeX, Zap } from '@lucide/svelte';
	import Breadcrumbs from '$lib/components/common/Breadcrumbs.svelte';
	import {
		ARCADE_PACK_OPTIONS,
		BOSS_BY_CATEGORY,
		buildRandomizedWave,
		getTermsForPack,
		shuffleArray,
		type ArcadePack,
		type ArcadeTerm,
		type BossProfile
	} from '$lib/data/arcadeTerms';
	import {
		getArcadeMuted,
		playCollect,
		playCountdownTick,
		playGameOver,
		playJump,
		playSprintLaunch,
		playTrip,
		setArcadeMuted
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
	import { theme } from '$lib/stores/theme.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import { cn } from '$lib/utils';

	const HI_SCORE_KEY = 'juris_run_hi_score';
	const BEST_TERMS_KEY = 'juris_run_best_terms';
	const LOGICAL_H = 360;
	// Raised ground line leaving 60px of clean underground track space (y = 300..360) for answer plates
	const GROUND_Y = 300;

	const QUESTION_FLASH_DURATION = 5.0;
	const QUESTION_FLASH_LOCK = 1.0;

	type GamePhase = 'idle' | 'question_flash' | 'playing' | 'chomp' | 'gameover';

	interface ObstacleEntity {
		uid: number;
		x: number;
		termObj: ArcadeTerm;
		isTarget: boolean;
		resolved: boolean;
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
		term: ArcadeTerm;
		wantedTerm?: ArcadeTerm;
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

	const ALL_BOSSES: BossProfile[] = [
		BOSS_BY_CATEGORY['Constitutional Law'],
		BOSS_BY_CATEGORY['Criminal Law'],
		BOSS_BY_CATEGORY['Civil Law (PFR & ObliCon)'],
		BOSS_BY_CATEGORY['Criminal Procedure'],
		BOSS_BY_CATEGORY['StatCon & Legal Maxims']
	];

	// ---- Mutable 60fps Engine State ----
	const engine = {
		logicalW: 960,
		dpr: 1,
		scoreFloat: 0,
		correctCount: 0,
		speedMultiplier: 1.0,
		speedLabel: '1.0X SPEED',
		stumbleSlowTimer: 0,

		// Phase 1: 5-Second Question Flash timer state
		flashElapsed: 0,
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
		deck: [] as ArcadeTerm[],
		lastPlayedTermId: null as string | null,
		activePrompt: null as ArcadeTerm | null,
		spawnQueue: [] as { term: ArcadeTerm; isTarget: boolean }[],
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
			// Place pebbles in topsoil seam (3..6px) or deep bed (43..53px) so underground floor plates stay crisp
			const inTopSeam = i % 2 === 0;
			pebbles.push({
				x: (i / count) * (w + 120),
				yOffset: inTopSeam ? 3 + (i % 3) : 43 + ((i * 5) % 10),
				w: 2 + ((i * 3) % 5),
				h: 2,
				tone: i % 5 === 0 ? 'ink' : i % 2 === 0 ? 'mid' : 'faint'
			});
		}
		engine.pebbles = pebbles;
	}

	function refillDeck(pack: ArcadePack, avoidId?: string | null) {
		const pool = shuffleArray([...getTermsForPack(pack)]);
		// `deck.pop()` draws from the end; ensure the first term drawn from a refilled bag never repeats `avoidId`.
		if (avoidId && pool.length > 1 && pool[pool.length - 1].id === avoidId) {
			const swapIdx = Math.floor(Math.random() * (pool.length - 1));
			[pool[swapIdx], pool[pool.length - 1]] = [pool[pool.length - 1], pool[swapIdx]];
		}
		engine.deck = pool;
	}

	/** Computes a ±12% jittered horizontal spawn gap, clamped above a safe jump-and-land distance. */
	function rollNextSpawnGap(w: number, scrollSpeed: number): number {
		const baseGap = Math.max(w < 580 ? 325 : 415, scrollSpeed * 1.64);
		const safeMinGap = Math.max(w < 580 ? 290 : 365, scrollSpeed * 1.44);
		const jitterFactor = 1 + (Math.random() * 0.24 - 0.12); // ±12%
		return Math.max(safeMinGap, Math.round(baseGap * jitterFactor));
	}

	/** Gradual speed ramp every 4 correct answers, capped at a comfortable, playable 1.65x. */
	function computeTierSpeed(correctCount: number): { mult: number; label: string } {
		if (correctCount >= 16) {
			return { mult: 1.65, label: '1.65X MAX SPEED' };
		}
		if (correctCount >= 12) {
			return {
				mult: Math.min(1.62, 1.48 + (correctCount - 12) * 0.03),
				label: '1.5X SPEED'
			};
		}
		if (correctCount >= 8) {
			return {
				mult: 1.3 + (correctCount - 8) * 0.03,
				label: '1.3X SPEED'
			};
		}
		if (correctCount >= 4) {
			return {
				mult: 1.15 + (correctCount - 4) * 0.025,
				label: '1.15X SPEED'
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

	/** Enters Phase 1: 5-Second Question Flash (with 1.0s input lock) for a newly selected question. */
	function beginNextQuestionFlash(isInitial = false) {
		const prevId = engine.activePrompt?.id ?? engine.lastPlayedTermId;
		const prevBossId = activeBoss.id;

		if (engine.deck.length === 0) {
			refillDeck(selectedPack, prevId);
		}
		const next = engine.deck.pop()!;
		engine.activePrompt = next;
		engine.lastPlayedTermId = next.id;

		const nextBoss = BOSS_BY_CATEGORY[next.category];
		activeBoss = nextBoss;

		if (!isInitial && nextBoss.id !== prevBossId) {
			spawnBurstParticles(engine.bossDisplayX + 33, GROUND_Y - 38, 14, 150, 120);
		}

		// Clear leftover obstacles from previous wave & queue randomized wave (1-3 traps + 1 right answer)
		engine.obstacles = [];
		engine.spawnQueue = buildRandomizedWave(next);
		engine.spawnCooldown = 0.25;
		engine.nextSpawnGap = rollNextSpawnGap(engine.logicalW, (engine.logicalW < 580 ? 185 : 235) * engine.speedMultiplier);

		// Settle Juris Lord cleanly on the ground ready for the next sprint wave
		engine.playerY = 0;
		engine.playerVy = 0;
		engine.isGrounded = true;
		engine.jumpHeld = false;
		engine.jumpHoldTimer = 0;
		engine.jumpBufferTimer = 0;
		engine.fastDrop = false;

		// Start 5-second Question Flash timer (locked for first 1.0s)
		engine.flashElapsed = 0;
		engine.flashTick2Played = false;
		engine.flashTick1Played = false;
		phase = 'question_flash';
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
			engine.spawnQueue.push(...buildRandomizedWave(engine.activePrompt));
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
		engine.spawnQueue = [];
		engine.lastMistake = null;
		termsMastered = 0;
		finalScore = 0;
		isNewRecord = false;
		fatalRecap = null;
		syncIdleBossForPack(pack);
	}

	function startNewRun() {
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

		termsMastered = 0;
		finalScore = 0;
		isNewRecord = false;
		fatalRecap = null;

		refillDeck(selectedPack, engine.lastPlayedTermId);
		beginNextQuestionFlash(true);
	}

	function triggerPrimaryAction() {
		if (phase === 'idle') {
			startNewRun();
			return;
		}
		if (phase === 'question_flash') {
			// Locked during 0.0s - 1.0s; skippable during 1.0s - 5.0s!
			if (engine.flashElapsed >= QUESTION_FLASH_LOCK) {
				launchSprintWave();
			}
			return;
		}
		if (phase === 'gameover') {
			if (performance.now() >= engine.gameOverUnlockAt) {
				startNewRun();
			}
			return;
		}
		if (phase !== 'playing') return;

		engine.jumpHeld = true;
		engine.fastDrop = false;

		if (engine.isGrounded) {
			engine.isGrounded = false;
			engine.playerVy = 635; // snappy Chrome-Dino jump impulse
			engine.jumpHoldTimer = 0;
			engine.jumpBufferTimer = 0;
			playJump();
		} else {
			engine.jumpBufferTimer = 0.11;
		}
	}

	function triggerJumpRelease() {
		engine.jumpHeld = false;
		if (phase === 'playing' && !engine.isGrounded && engine.playerVy > 250) {
			engine.playerVy = 250;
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
		resetToIdle(pack);
		(e?.currentTarget as HTMLButtonElement | null)?.blur();
	}

	function triggerChompGameOver() {
		phase = 'chomp';
		engine.chompTimer = 0.52;
		engine.shakeTimer = 0.4;
		playGameOver();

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
			fatalRecap = engine.lastMistake;
		} else if (engine.activePrompt) {
			fatalRecap = {
				kind: 'missed',
				term: engine.activePrompt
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

		// ~30% gentler starting speed (235 px/s desktop, 185 px/s compact mobile)
		const baseRunPxPerSec = w < 580 ? 185 : 235;
		const stumbleFactor = engine.stumbleSlowTimer > 0 ? 0.58 : 1.0;
		const activeScrollSpeed =
			phase === 'playing'
				? baseRunPxPerSec * engine.speedMultiplier * stumbleFactor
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

		// ---- PHASE 1: 5-SECOND QUESTION FLASH (PAUSED / BULLET-TIME) ----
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
			const remaining = QUESTION_FLASH_DURATION - engine.flashElapsed;

			if (remaining <= 2.0 && !engine.flashTick2Played) {
				engine.flashTick2Played = true;
				playCountdownTick(false);
			}
			if (remaining <= 1.0 && !engine.flashTick1Played) {
				engine.flashTick1Played = true;
				playCountdownTick(true);
			}
			if (engine.flashElapsed >= QUESTION_FLASH_DURATION) {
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

		// Player vertical jump physics (variable height + fast drop)
		if (!engine.isGrounded) {
			if (engine.jumpHeld && engine.playerVy > 0 && engine.jumpHoldTimer < 0.2) {
				engine.jumpHoldTimer += dt;
				engine.playerVy -= 1580 * dt;
			} else if (engine.fastDrop) {
				engine.playerVy -= 5600 * dt;
			} else if (engine.playerVy > 0) {
				engine.playerVy -= 2950 * dt;
			} else {
				engine.playerVy -= 2550 * dt;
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

		// Generous Horizontal Wave Spawner with ±12% organic spacing jitter
		if (engine.spawnCooldown > 0) {
			engine.spawnCooldown -= dt;
		}
		if (engine.spawnQueue.length > 0 && engine.spawnCooldown <= 0) {
			const spawnX = w + 96;
			const safeMinGap = Math.max(w < 580 ? 290 : 365, activeScrollSpeed * 1.44);
			const effectiveGap = Math.max(safeMinGap, engine.nextSpawnGap);
			const lastObs = engine.obstacles[engine.obstacles.length - 1];
			if (!lastObs || spawnX - lastObs.x >= effectiveGap) {
				const nextItem = engine.spawnQueue.shift()!;
				engine.obstacles.push({
					uid: engine.nextUid++,
					x: spawnX,
					termObj: nextItem.term,
					isTarget: nextItem.isTarget,
					resolved: false
				});
				engine.nextSpawnGap = rollNextSpawnGap(w, activeScrollSpeed);
			}
		}

		// Compact low-profile obstacle movement & tight Chrome-Dino collision checks
		const playerActualX = playerBaseX + engine.playerSurgeOffset;
		const pLeft = playerActualX + 14;
		const pRight = playerActualX + 40;
		const pBottom = GROUND_Y - engine.playerY - 4;
		const pTop = GROUND_Y - engine.playerY - 50;

		for (let i = engine.obstacles.length - 1; i >= 0; i--) {
			const obs = engine.obstacles[i];
			obs.x -= activeScrollSpeed * dt;

			if (!obs.resolved) {
				// Tight low-profile hitbox (26px wide x 28px tall for traps; 36px x 33px for targets)
				const halfHitW = obs.isTarget ? 18 : 13;
				const hitHeight = obs.isTarget ? 33 : 28;
				const sLeft = obs.x - halfHitW;
				const sRight = obs.x + halfHitW;
				const sTop = GROUND_Y - hitHeight;
				const sBottom = GROUND_Y;

				const overlapsX = pRight >= sLeft && pLeft <= sRight;
				const overlapsY = pBottom >= sTop && pTop <= sBottom;

				if (overlapsX && overlapsY) {
					obs.resolved = true;
					if (obs.isTarget) {
						// RULE A: RIGHT ANSWER — SMASH THROUGH IT & TRIGGER NEXT QUESTION FLASH!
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
						spawnUpperSkyPopup(
							tierUp ? `+100! ${nextTier.label}!` : `+100! ${obs.termObj.term}`,
							false
						);

						beginNextQuestionFlash(false);
						return;
					} else {
						// RULE B: WRONG ANSWER COLLISION — TRIPPED!
						engine.tripTimer = 0.54;
						engine.stumbleSlowTimer = 0.58;
						engine.shakeTimer = 0.3;
						engine.playerSurgeOffset = -10;
						engine.danger = Math.min(1.0, engine.danger + 0.33);

						engine.lastMistake = {
							kind: 'tripped',
							term: obs.termObj,
							wantedTerm: engine.activePrompt ?? undefined
						};

						playTrip();
						spawnBurstParticles(obs.x, GROUND_Y - 18, 12, 145, 110);
						// Clean high-altitude feedback popup — zero redundant "Trap: ..." clutter!
						spawnUpperSkyPopup('OBJECTION! 5.0!', true);
					}
				} else if (sRight < pLeft - 6) {
					obs.resolved = true;
					if (obs.isTarget) {
						// RULE C: Jumped over Right Answer -> Boss creeps closer & wave repeats!
						engine.danger = Math.min(1.0, engine.danger + 0.15);
						engine.lastMistake = {
							kind: 'missed',
							term: obs.termObj
						};
						spawnUpperSkyPopup('MISSED TARGET! BOSS CLOSER', false);
						ensureTargetQueuedForRepeat();
					}
				}
			}

			if (obs.x < -190) {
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
		const words = text.split(' ');
		const lines: string[] = [];
		let current = '';
		for (const word of words) {
			const candidate = current ? `${current} ${word}` : word;
			if (ctx.measureText(candidate).width <= maxWidth) {
				current = candidate;
			} else {
				if (current) lines.push(current);
				current = word;
			}
		}
		if (current) lines.push(current);
		return lines;
	}

	function fitWrappedPrompt(
		ctx: CanvasRenderingContext2D,
		text: string,
		maxWidth: number,
		startPx: number,
		minPx: number,
		maxLines: number
	): { fontPx: number; lines: string[] } {
		for (let px = startPx; px >= minPx; px -= 0.5) {
			ctx.font = `800 ${px}px ui-monospace, 'JetBrains Mono', SFMono-Regular, Menlo, Consolas, monospace`;
			const lines = wrapTextLines(ctx, text, maxWidth);
			if (lines.length <= maxLines) {
				return { fontPx: px, lines };
			}
		}
		ctx.font = `800 ${minPx}px ui-monospace, 'JetBrains Mono', SFMono-Regular, Menlo, Consolas, monospace`;
		return { fontPx: minPx, lines: wrapTextLines(ctx, text, maxWidth).slice(0, maxLines) };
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

		// 3. Phase 2 Compact Single-Line Top Reminder Pill (scales smoothly so full natural text fits!)
		if (engine.activePrompt && (phase === 'playing' || phase === 'chomp')) {
			const bossInfo = BOSS_BY_CATEGORY[engine.activePrompt.category];
			const tagLabel = `[${bossInfo.shortTag}]`;
			const tagPx = 1.35;
			const tagW = Math.round(measurePixelText(tagLabel, tagPx) + 10);

			const maxPillW = w - 24;
			const maxClueW = maxPillW - tagW - 22;
			const fitted = fitSingleLineText(
				ctx,
				engine.activePrompt.prompt,
				maxClueW,
				w < 540 ? 11.5 : 13,
				9.5
			);
			ctx.font = `800 ${fitted.fontPx}px ui-monospace, 'JetBrains Mono', SFMono-Regular, Menlo, Consolas, monospace`;
			const actualClueW = Math.ceil(ctx.measureText(fitted.text).width);
			const pillW = Math.min(maxPillW, tagW + actualClueW + 22);
			const pillX = 12;
			const pillY = 28;
			const pillH = 24;

			drawPixelBox(ctx, pillX, pillY, pillW, pillH, 2, palette.bannerBg, palette.ink);

			// Subject tag chip inside pill
			ctx.fillStyle = palette.ink;
			ctx.fillRect(pillX + 4, pillY + 4, tagW, 16);
			drawPixelText(ctx, tagLabel, pillX + 9, pillY + 7, tagPx, palette.bg, 'left');

			// Single-line crisp clue reminder
			ctx.fillStyle = palette.ink;
			ctx.textBaseline = 'middle';
			ctx.fillText(fitted.text, pillX + tagW + 11, pillY + pillH / 2 + 0.5);
		}

		// 4. Drifting 8-bit Clouds
		for (const cloud of engine.clouds) {
			drawSprite(ctx, CLOUD_SPRITE, cloud.x, cloud.y, 2, palette);
		}

		// 5. Raised Ground Line & Underground Track Space (y = 300..360)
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

		// 6. Compact Low-Profile Obstacles (Above Ground) + Ground-Embedded Answer Floor Plates (Below Ground)
		const plateTextScale = w < 540 ? 1.45 : 1.75;
		for (const obs of engine.obstacles) {
			const ox = Math.round(obs.x);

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
			const plateY = GROUND_Y + 9;
			ctx.fillStyle = palette.ink;
			ctx.fillRect(ox - 10, GROUND_Y + 2, 4, 7);
			ctx.fillRect(ox + 6, GROUND_Y + 2, 4, 7);
			ctx.fillStyle = palette.mid;
			ctx.fillRect(ox - 6, GROUND_Y + 4, 12, 3);

			// C) Crisp 8-bit Ground-Embedded Floor Plate below GROUND_Y
			const labelW = measurePixelText(obs.termObj.term, plateTextScale);
			const plateW = Math.max(84, Math.round(labelW + 20));
			const plateH = 28;
			const plateX = Math.round(ox - plateW / 2);

			drawPixelBox(ctx, plateX, plateY, plateW, plateH, 2, palette.bannerBg, palette.ink);

			// Corner pixel rivets on underground floor plate
			ctx.fillStyle = palette.mid;
			ctx.fillRect(plateX + 4, plateY + 4, 2, 2);
			ctx.fillRect(plateX + plateW - 6, plateY + 4, 2, 2);
			ctx.fillRect(plateX + 4, plateY + plateH - 6, 2, 2);
			ctx.fillRect(plateX + plateW - 6, plateY + plateH - 6, 2, 2);

			const textY = plateY + Math.round((plateH - 7 * plateTextScale) / 2);
			drawPixelText(ctx, obs.termObj.term, ox, textY, plateTextScale, palette.ink, 'center');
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

		// 11. PHASE 1 OVERLAY: 5-SECOND QUESTION FLASH CARD (WITH 1-SECOND INPUT LOCK)
		if (phase === 'question_flash' && engine.activePrompt) {
			// Subtle translucent backdrop wash so characters stay visible while card pops sharply
			ctx.fillStyle = dark ? 'rgba(19, 31, 36, 0.56)' : 'rgba(247, 247, 247, 0.64)';
			ctx.fillRect(0, 26, w, h - 26);

			const cardW = Math.min(w - 24, 580);
			const cardH = 168;
			const cardX = Math.round((w - cardW) / 2);
			const cardY = Math.round((GROUND_Y - cardH) / 2 + 10);

			// Solid 8-bit pixel drop-shadow + crisp card frame
			ctx.fillStyle = palette.ink;
			ctx.fillRect(cardX + 5, cardY + 5, cardW, cardH);
			drawPixelBox(ctx, cardX, cardY, cardW, cardH, 3, palette.bg, palette.ink);

			// Header Row: Subject Badge + "VS. <BOSS>" + Countdown Seconds
			const bossInfo = BOSS_BY_CATEGORY[engine.activePrompt.category];
			const subjBadge = `[${bossInfo.shortTag}]`;
			const badgePx = 1.5;
			const badgeW = Math.round(measurePixelText(subjBadge, badgePx) + 12);

			ctx.fillStyle = palette.ink;
			ctx.fillRect(cardX + 14, cardY + 13, badgeW, 19);
			drawPixelText(ctx, subjBadge, cardX + 20, cardY + 17, badgePx, palette.bg, 'left');

			const vsText = `VS. ${bossInfo.nameplate}`;
			if (w >= 460) {
				drawPixelText(
					ctx,
					vsText,
					cardX + 14 + badgeW + 10,
					cardY + 17,
					1.45,
					palette.ink,
					'left'
				);
			}

			const remainingSec = Math.max(0, QUESTION_FLASH_DURATION - engine.flashElapsed);
			drawPixelText(
				ctx,
				`${remainingSec.toFixed(1)}S`,
				cardX + cardW - 14,
				cardY + 17,
				1.5,
				remainingSec <= 2.0 ? palette.ink : palette.mid,
				'right'
			);

			// Divider rule
			ctx.fillStyle = palette.faint;
			ctx.fillRect(cardX + 14, cardY + 38, cardW - 28, 2);

			// Large, high-contrast natural English Question Prompt (auto-scales smoothly so zero words are cut off)
			const fittedFlash = fitWrappedPrompt(
				ctx,
				engine.activePrompt.prompt,
				cardW - 36,
				w < 520 ? 15 : 17,
				12.5,
				2
			);
			ctx.font = `800 ${fittedFlash.fontPx}px ui-monospace, 'JetBrains Mono', SFMono-Regular, Menlo, Consolas, monospace`;
			ctx.fillStyle = palette.ink;
			ctx.textBaseline = 'middle';
			ctx.textAlign = 'center';

			if (fittedFlash.lines.length === 1) {
				ctx.fillText(fittedFlash.lines[0], cardX + cardW / 2, cardY + 72);
			} else {
				ctx.fillText(fittedFlash.lines[0], cardX + cardW / 2, cardY + 61);
				ctx.fillText(fittedFlash.lines[1], cardX + cardW / 2, cardY + 84);
			}
			ctx.textAlign = 'left';

			// Shrinking 8-Bit Pixel Progress Bar (5.0s -> 0.0s)
			const barX = cardX + 20;
			const barY = cardY + 107;
			const barW = cardW - 40;
			const barH = 12;
			drawPixelBox(ctx, barX, barY, barW, barH, 2, palette.bannerBg, palette.ink);

			const pctLeft = Math.max(0, Math.min(1, remainingSec / QUESTION_FLASH_DURATION));
			const innerMaxW = barW - 8;
			const filledW = Math.round(innerMaxW * pctLeft);
			// Chunky 6px 8-bit progress segments
			ctx.fillStyle = palette.ink;
			for (let sx = 0; sx < filledW; sx += 7) {
				const segW = Math.min(5, filledW - sx);
				if (segW > 0) {
					ctx.fillRect(barX + 4 + sx, barY + 4, segW, barH - 8);
				}
			}

			// Footer Status: 0.0s - 1.0s Locked ("READ QUESTION...") vs 1.0s - 5.0s Skippable ("[SPACE / TAP] TO SPRINT!")
			const isLocked = engine.flashElapsed < QUESTION_FLASH_LOCK;
			if (isLocked) {
				drawPixelText(
					ctx,
					'READ QUESTION...',
					cardX + cardW / 2,
					cardY + 134,
					1.6,
					palette.mid,
					'center'
				);
			} else {
				const ctaText = '[SPACE / TAP] TO SPRINT!';
				const ctaPx = w < 480 ? 1.45 : 1.65;
				const ctaW = Math.round(measurePixelText(ctaText, ctaPx) + 22);
				const ctaX = Math.round(cardX + (cardW - ctaW) / 2);
				const ctaY = cardY + 127;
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
			const cardW = Math.min(w - 36, 460);
			const cardH = 122;
			const cardX = Math.round((w - cardW) / 2);
			const cardY = 56;

			drawPixelBox(ctx, cardX, cardY, cardW, cardH, 3, palette.bannerBg, palette.ink);
			drawPixelText(
				ctx,
				'JURIS RUN',
				w / 2,
				cardY + 18,
				w < 480 ? 3 : 3.6,
				palette.ink,
				'center'
			);
			drawPixelText(
				ctx,
				'RUN THROUGH RIGHT · JUMP OVER WRONG',
				w / 2,
				cardY + 54,
				w < 480 ? 1.3 : 1.55,
				palette.mid,
				'center'
			);

			if (Math.floor(engine.blinkClock * 2.4) % 2 === 0) {
				const btnText = '[SPACE] OR TAP TO START';
				const btnW = measurePixelText(btnText, 1.7) + 22;
				const btnX = Math.round((w - btnW) / 2);
				const btnY = cardY + 78;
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
		<Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Arcade' }]} />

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
				</div>
				<h1 class="font-brand text-3xl leading-tight font-extrabold sm:text-4xl">
					Juris <span class="text-[#58CC02]">Run</span>
				</h1>
				<p class="max-w-2xl text-sm font-semibold text-muted-foreground sm:text-base">
					Read the 5-second case clue, launch into the sprint wave, run straight through the matching answer, and hop over wrong traps!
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

	<!-- Tactile Duolingo-Style Subject Pack Selector Pills -->
	<div role="group" aria-label="Select law subject pack" class="flex flex-wrap gap-2">
		{#each ARCADE_PACK_OPTIONS as opt (opt.value)}
			{@const active = selectedPack === opt.value}
			<button
				type="button"
				aria-pressed={active}
				onclick={(e) => selectPack(opt.value, e)}
				class={cn(
					'h-10 cursor-pointer rounded-2xl border-2 border-b-4 px-3.5 text-xs font-extrabold tracking-wide uppercase transition-all duration-150 active:border-b-2 active:translate-y-0.5',
					active
						? 'border-[#1899D6] bg-[#1CB0F6] text-white shadow-xs'
						: 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 dark:border-[#2B434E] dark:bg-[#1A2C34] dark:text-slate-300 dark:hover:bg-[#223842]'
				)}
			>
				{opt.label}
			</button>
		{/each}
	</div>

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
						<div
							class="flex flex-col gap-1.5 rounded-xl border-2 border-[#535353]/35 bg-black/[0.03] p-3 dark:border-[#E5E7EB]/35 dark:bg-white/[0.04]"
						>
							<div class="flex flex-wrap items-center justify-between gap-1.5">
								<span class="text-[0.68rem] font-black tracking-wider uppercase opacity-80">
									{fatalRecap.kind === 'tripped'
										? '⚠️ FATAL MISTAKE (TRIPPED ON TRAP)'
										: '⚠️ FATAL MISTAKE (MISSED TARGET)'}
								</span>
								<span class="text-[0.68rem] font-bold uppercase opacity-75">
									[{BOSS_BY_CATEGORY[fatalRecap.term.category].shortTag}]
								</span>
							</div>
							<p class="text-sm font-black tracking-wide uppercase">
								{fatalRecap.term.term}
							</p>
							<p class="font-sans text-xs leading-relaxed font-bold sm:text-[0.8125rem]">
								{fatalRecap.term.definition}
							</p>
							{#if fatalRecap.kind === 'tripped' && fatalRecap.wantedTerm && fatalRecap.wantedTerm.id !== fatalRecap.term.id}
								<p class="mt-0.5 border-t border-[#535353]/20 pt-1.5 font-sans text-[0.72rem] font-bold opacity-80 dark:border-[#E5E7EB]/20">
									Active prompt wanted: <span class="font-mono font-black">{fatalRecap.wantedTerm.term}</span> — {fatalRecap.wantedTerm.definition}
								</p>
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
			<Zap class="size-3.5 text-[#FF9600]" strokeWidth={2.5} /> Smooth ramp every 4 terms (up to 1.65x Max!)
		</span>
	</div>

	<!-- 8-Bit Faculty Boss Roster (Interactive Quick-Select Strip, Rendered via Canvas Pixel Matrices) -->
	<section aria-label="Boss monster roster" class="flex flex-col gap-2.5">
		<div class="flex items-center justify-between">
			<h2 class="label-caps">The Chasers · Click a Boss to Drill Their Subject</h2>
			<span class="text-xs font-bold text-muted-foreground">80 high-yield PH law terms</span>
		</div>
		<div class="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
			{#each ALL_BOSSES as boss (boss.id)}
				{@const isSelected = selectedPack === boss.category}
				<button
					type="button"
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
