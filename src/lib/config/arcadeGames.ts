import type { BossId } from '$lib/data/arcadeTerms';

export type ArcadeGameStatus = 'playable' | 'coming-soon';
export type ArcadePreviewKind = 'juris-run' | 'juris-clash' | 'juris-type' | 'coming-soon';
export type ArcadeStatLoaderKey =
	| 'juris_run_hi_score'
	| 'juris_clash_stats'
	| 'juris_type_stats'
	| null;

export interface ArcadeGameConfig {
	id: string;
	title: string;
	slug: string;
	href?: string;
	emoji: string;
	tagline: string;
	genreTags: readonly string[];
	status: ArcadeGameStatus;
	accentColor: string;
	accentDarkColor: string;
	ctaLabel: string;
	previewKind: ArcadePreviewKind;
	statLoaderKey: ArcadeStatLoaderKey;
}

export const JURIS_RUN_HI_SCORE_KEY = 'juris_run_hi_score';
export const JURIS_RUN_BEST_TERMS_KEY = 'juris_run_best_terms';
export const JURIS_CLASH_STATS_KEY = 'juris_clash_stats';
export const JURIS_TYPE_STATS_KEY = 'juris_type_stats';
export const JURIS_TYPE_CUSTOM_SNIPPETS_KEY = 'juris_type_custom_snippets';

export const TOTAL_CLASH_BOSSES = 5;

const VALID_BOSS_IDS: readonly BossId[] = ['juju', 'lulu', 'sabbotage', 'lynnch', 'stoney'];

export interface JurisRunStats {
	hiScore: number;
	bestTerms: number;
}

export interface JurisClashStats {
	clashesWon: number;
	clashesPlayed: number;
	bossesDefeated: BossId[];
	gauntletWins: number;
	bestGrade: string | null;
	bestAccuracy: number;
}

const DEFAULT_CLASH_STATS: JurisClashStats = {
	clashesWon: 0,
	clashesPlayed: 0,
	bossesDefeated: [],
	gauntletWins: 0,
	bestGrade: null,
	bestAccuracy: 0
};

export interface JurisTypeStats {
	bestWpm: number;
	bestAccuracy: number;
	provisionsCompleted: number;
	totalWordsTyped: number;
}

const DEFAULT_TYPE_STATS: JurisTypeStats = {
	bestWpm: 0,
	bestAccuracy: 0,
	provisionsCompleted: 0,
	totalWordsTyped: 0
};

/**
 * Centralized Juris Arcade registry.
 * Adding a future mini-game only requires appending an entry here and adding its route under `/arcade/<slug>`.
 */
export const ARCADE_GAMES: readonly ArcadeGameConfig[] = [
	{
		id: 'juris-run',
		title: 'Juris Run',
		slug: 'juris-run',
		href: '/arcade/juris-run',
		emoji: '🏃',
		tagline:
			'Outrun faculty bosses in an 8-bit Chrome-Dino law sprint. Smash through right answers and leap over legal traps!',
		genreTags: ['Endless Chase', 'Reflex'],
		status: 'playable',
		accentColor: '#58CC02',
		accentDarkColor: '#46A302',
		ctaLabel: 'Play Juris Run',
		previewKind: 'juris-run',
		statLoaderKey: JURIS_RUN_HI_SCORE_KEY
	},
	{
		id: 'juris-clash',
		title: 'Juris Clash',
		slug: 'juris-clash',
		href: '/arcade/juris-clash',
		emoji: '⚔️',
		tagline:
			'Battle all 5 law bosses in an 8-bit turn-based RPG duel. Charge Motion to Quash crits with Quick Terms, MCQs, or Custom Decks!',
		genreTags: ['Turn-Based RPG', 'Terms & Full MCQs'],
		status: 'playable',
		accentColor: '#1CB0F6',
		accentDarkColor: '#1899D6',
		ctaLabel: 'Play Juris Clash',
		previewKind: 'juris-clash',
		statLoaderKey: JURIS_CLASH_STATS_KEY
	},
	{
		id: 'juris-type',
		title: 'Juris Type',
		slug: 'juris-type',
		href: '/arcade/juris-type',
		emoji: '⌨️',
		tagline:
			'Drill verbatim Philippine codals & Latin spelling traps in a Monkeytype-style trainer with 3-level Ghost Mode recall and a Paste-Any-Provision sandbox!',
		genreTags: ['Typing', 'Codal Recall', 'WPM'],
		status: 'playable',
		accentColor: '#A560E8',
		accentDarkColor: '#8442C2',
		ctaLabel: 'Play Juris Type',
		previewKind: 'juris-type',
		statLoaderKey: JURIS_TYPE_STATS_KEY
	}
] as const;

export function getPlayableArcadeGames(): ArcadeGameConfig[] {
	return ARCADE_GAMES.filter((g) => g.status === 'playable' && Boolean(g.href));
}

export function getOtherPlayableGames(currentId: string): ArcadeGameConfig[] {
	return getPlayableArcadeGames().filter((g) => g.id !== currentId);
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

export function loadJurisRunStats(): JurisRunStats {
	return {
		hiScore: readStoredInt(JURIS_RUN_HI_SCORE_KEY),
		bestTerms: readStoredInt(JURIS_RUN_BEST_TERMS_KEY)
	};
}

export function loadJurisClashStats(): JurisClashStats {
	if (typeof localStorage === 'undefined') return { ...DEFAULT_CLASH_STATS, bossesDefeated: [] };
	try {
		const raw = localStorage.getItem(JURIS_CLASH_STATS_KEY);
		if (!raw) return { ...DEFAULT_CLASH_STATS, bossesDefeated: [] };
		const parsed = JSON.parse(raw) as Partial<JurisClashStats>;
		const bossesDefeated = Array.isArray(parsed.bossesDefeated)
			? Array.from(
					new Set(
						parsed.bossesDefeated.filter((id): id is BossId =>
							VALID_BOSS_IDS.includes(id as BossId)
						)
					)
				)
			: [];
		return {
			clashesWon:
				typeof parsed.clashesWon === 'number' && Number.isFinite(parsed.clashesWon) && parsed.clashesWon > 0
					? Math.floor(parsed.clashesWon)
					: 0,
			clashesPlayed:
				typeof parsed.clashesPlayed === 'number' &&
				Number.isFinite(parsed.clashesPlayed) &&
				parsed.clashesPlayed > 0
					? Math.floor(parsed.clashesPlayed)
					: 0,
			bossesDefeated,
			gauntletWins:
				typeof parsed.gauntletWins === 'number' &&
				Number.isFinite(parsed.gauntletWins) &&
				parsed.gauntletWins > 0
					? Math.floor(parsed.gauntletWins)
					: 0,
			bestGrade: typeof parsed.bestGrade === 'string' ? parsed.bestGrade : null,
			bestAccuracy:
				typeof parsed.bestAccuracy === 'number' && Number.isFinite(parsed.bestAccuracy)
					? Math.max(0, Math.min(100, Math.round(parsed.bestAccuracy)))
					: 0
		};
	} catch {
		return { ...DEFAULT_CLASH_STATS, bossesDefeated: [] };
	}
}

function gradeRank(grade: string | null): number {
	if (!grade) return 99;
	const n = Number(grade);
	return Number.isFinite(n) ? n : 99;
}

export function recordJurisClashResult(result: {
	won: boolean;
	bossIdsDefeated: BossId[];
	isGauntlet: boolean;
	grade: string;
	accuracyPct: number;
}): { stats: JurisClashStats; newlyUnlockedBosses: BossId[] } {
	const current = loadJurisClashStats();
	const prevSet = new Set<BossId>(current.bossesDefeated);
	const newlyUnlockedBosses: BossId[] = [];

	if (result.won) {
		for (const id of result.bossIdsDefeated) {
			if (VALID_BOSS_IDS.includes(id) && !prevSet.has(id)) {
				prevSet.add(id);
				newlyUnlockedBosses.push(id);
			}
		}
	}

	const nextBestGrade =
		result.won && gradeRank(result.grade) < gradeRank(current.bestGrade)
			? result.grade
			: current.bestGrade;

	const next: JurisClashStats = {
		clashesWon: current.clashesWon + (result.won ? 1 : 0),
		clashesPlayed: current.clashesPlayed + 1,
		bossesDefeated: Array.from(prevSet),
		gauntletWins: current.gauntletWins + (result.won && result.isGauntlet ? 1 : 0),
		bestGrade: nextBestGrade,
		bestAccuracy: Math.max(current.bestAccuracy, Math.max(0, Math.min(100, Math.round(result.accuracyPct))))
	};

	if (typeof localStorage !== 'undefined') {
		try {
			localStorage.setItem(JURIS_CLASH_STATS_KEY, JSON.stringify(next));
		} catch {
			// Ignore private mode / storage quota errors
		}
	}

	return { stats: next, newlyUnlockedBosses };
}

export function loadJurisTypeStats(): JurisTypeStats {
	if (typeof localStorage === 'undefined') return { ...DEFAULT_TYPE_STATS };
	try {
		const raw = localStorage.getItem(JURIS_TYPE_STATS_KEY);
		if (!raw) return { ...DEFAULT_TYPE_STATS };
		const parsed = JSON.parse(raw) as Partial<JurisTypeStats>;
		return {
			bestWpm:
				typeof parsed.bestWpm === 'number' && Number.isFinite(parsed.bestWpm) && parsed.bestWpm > 0
					? Math.round(parsed.bestWpm)
					: 0,
			bestAccuracy:
				typeof parsed.bestAccuracy === 'number' && Number.isFinite(parsed.bestAccuracy)
					? Math.max(0, Math.min(100, Math.round(parsed.bestAccuracy)))
					: 0,
			provisionsCompleted:
				typeof parsed.provisionsCompleted === 'number' &&
				Number.isFinite(parsed.provisionsCompleted) &&
				parsed.provisionsCompleted > 0
					? Math.floor(parsed.provisionsCompleted)
					: 0,
			totalWordsTyped:
				typeof parsed.totalWordsTyped === 'number' &&
				Number.isFinite(parsed.totalWordsTyped) &&
				parsed.totalWordsTyped > 0
					? Math.floor(parsed.totalWordsTyped)
					: 0
		};
	} catch {
		return { ...DEFAULT_TYPE_STATS };
	}
}

export function recordJurisTypeResult(result: {
	wpm: number;
	accuracyPct: number;
	wordsTyped: number;
}): { stats: JurisTypeStats; isNewBestWpm: boolean } {
	const current = loadJurisTypeStats();
	const safeWpm = Number.isFinite(result.wpm) && result.wpm > 0 ? Math.round(result.wpm) : 0;
	const safeAcc = Number.isFinite(result.accuracyPct)
		? Math.max(0, Math.min(100, Math.round(result.accuracyPct)))
		: 0;
	const safeWords =
		Number.isFinite(result.wordsTyped) && result.wordsTyped > 0 ? Math.floor(result.wordsTyped) : 0;

	const isNewBestWpm = safeWpm > 0 && safeWpm > current.bestWpm;

	const next: JurisTypeStats = {
		bestWpm: Math.max(current.bestWpm, safeWpm),
		bestAccuracy: Math.max(current.bestAccuracy, safeAcc),
		provisionsCompleted: current.provisionsCompleted + 1,
		totalWordsTyped: current.totalWordsTyped + safeWords
	};

	if (typeof localStorage !== 'undefined') {
		try {
			localStorage.setItem(JURIS_TYPE_STATS_KEY, JSON.stringify(next));
		} catch {
			// Ignore private mode / storage quota errors
		}
	}

	return { stats: next, isNewBestWpm };
}
