import {
	BOSS_BY_CATEGORY,
	getDistractorsForTerm,
	shuffleArray,
	type ArcadeCategory,
	type BossId,
	type BossProfile
} from '$lib/data/arcadeTerms';
import type { ArcadeCard, ArcadeMcqCard, ArcadeTermCard } from '$lib/arcadeMcqs';

export type ClashOpponentId = BossId | 'gauntlet';
export type ClashSourceMode = 'terms' | 'mcqs';

export interface ClashBossProfile extends BossProfile {
	level: number;
	signatureMove: string;
	subjectSubtitle: string;
	defaultSubjectId: string;
}

export const CLASH_BOSSES: readonly ClashBossProfile[] = [
	{
		...BOSS_BY_CATEGORY['Constitutional Law'],
		level: 95,
		signatureMove: 'GRAVE ABUSE!',
		subjectSubtitle: 'Constitutional Law',
		defaultSubjectId: 'consti1'
	},
	{
		...BOSS_BY_CATEGORY['Criminal Law'],
		level: 96,
		signatureMove: 'RECLUSION PERPETUA!',
		subjectSubtitle: 'Criminal Law',
		defaultSubjectId: 'crim1'
	},
	{
		...BOSS_BY_CATEGORY['Civil Law (PFR & ObliCon)'],
		level: 99,
		signatureMove: '5.0 CURVEBALL!',
		subjectSubtitle: 'Civil Law — PFR & ObliCon',
		defaultSubjectId: 'pfr'
	},
	{
		...BOSS_BY_CATEGORY['Criminal Procedure'],
		level: 97,
		signatureMove: 'WARRANTLESS ARREST!',
		subjectSubtitle: 'Criminal Procedure',
		defaultSubjectId: 'crimpro'
	},
	{
		...BOSS_BY_CATEGORY['StatCon & Legal Maxims'],
		level: 98,
		signatureMove: 'COLD CALL!',
		subjectSubtitle: 'StatCon & Legal Maxims',
		defaultSubjectId: 'statcon'
	}
] as const;

export const CLASH_BOSS_MAP: Readonly<Record<BossId, ClashBossProfile>> = {
	juju: CLASH_BOSSES[0],
	lulu: CLASH_BOSSES[1],
	sabbotage: CLASH_BOSSES[2],
	lynnch: CLASH_BOSSES[3],
	stoney: CLASH_BOSSES[4]
};

export interface GradeTier {
	hp: number;
	grade: string;
	badge: string;
	fullLabel: string;
	tone: 'safe' | 'lime' | 'gold' | 'danger' | 'critical' | 'failed';
}

export const PLAYER_MAX_HP = 5;
export const BOSS_MAX_HP = 100;
export const QUASH_MAX_CHARGE = 3;
export const GAUNTLET_SWAP_INTERVAL = 3;

export const GRADE_LADDER: readonly GradeTier[] = [
	{ hp: 0, grade: '5.00', badge: 'FAILED', fullLabel: '5.00 FAILED', tone: 'failed' },
	{ hp: 1, grade: '4.00', badge: 'CONDITIONAL', fullLabel: '4.00 CONDITIONAL', tone: 'critical' },
	{ hp: 2, grade: '3.00', badge: 'DANGER', fullLabel: '3.00 DANGER', tone: 'danger' },
	{ hp: 3, grade: '2.50', badge: 'HOLDING', fullLabel: '2.50', tone: 'gold' },
	{ hp: 4, grade: '1.75', badge: 'SOLID', fullLabel: '1.75', tone: 'lime' },
	{ hp: 5, grade: '1.00', badge: "DEAN'S LIST", fullLabel: '1.00', tone: 'safe' }
] as const;

export function getGradeTier(hp: number): GradeTier {
	const clamped = Math.max(0, Math.min(PLAYER_MAX_HP, Math.round(hp)));
	return GRADE_LADDER[clamped];
}

export interface ClashChoice {
	id: string;
	letter: string;
	label: string;
	isCorrect: boolean;
	eliminated: boolean;
	optionIndex?: number;
}

export interface ClashTurnQuestion {
	card: ArcadeCard;
	promptText: string;
	subStatements: string[];
	categoryLabel: string;
	topicLabel: string;
	correctLabel: string;
	explanationLine: string;
	legalBasisLine?: string;
	choices: ClashChoice[];
}

export interface MissedClashItem {
	turn: number;
	bossName: string;
	prompt: string;
	pickedLabel: string;
	correctLabel: string;
	explanation: string;
	legalBasis?: string;
	categoryLabel: string;
}

const CHOICE_LETTERS = ['A', 'B', 'C', 'D'] as const;

function stripLeadingOptionLetter(text: string): string {
	return text.replace(/^\s*(?:\([a-hA-H]\)|[a-hA-H][.)])\s+/, '').trim();
}

function buildTermChoices(card: ArcadeTermCard): ClashChoice[] {
	const distractors = getDistractorsForTerm(card, 3);
	const raw = shuffleArray([
		{ id: card.id, label: card.term, isCorrect: true },
		...distractors.map((d) => ({ id: d.id, label: d.term, isCorrect: false }))
	]);
	return raw.slice(0, 4).map((item, idx) => ({
		id: `${card.id}-opt-${idx}`,
		letter: CHOICE_LETTERS[idx] ?? String(idx + 1),
		label: item.label,
		isCorrect: item.isCorrect,
		eliminated: false
	}));
}

function buildMcqChoices(card: ArcadeMcqCard): ClashChoice[] {
	const opts = card.options;
	const targetIdx = Math.max(0, Math.min(opts.length - 1, card.correctIndex));

	const formatOptLabel = (optIdx: number): string => {
		const raw = opts[optIdx];
		if ((card.isCombo || card.hasLetterRef) && optIdx < 3) {
			const letter = String.fromCharCode(97 + optIdx);
			return `(${letter}) ${stripLeadingOptionLetter(raw)}`;
		}
		return raw;
	};

	// Standard 2-to-4 option MCQs keep coherent order (especially for positional & letter-ref questions)
	if (opts.length <= 4) {
		const indices = opts.map((_, i) => i);
		const ordered =
			card.hasPositionalSummary || card.hasLetterRef || card.isTrueFalse
				? indices
				: shuffleArray([...indices]);
		return ordered.map((optIdx, pos) => ({
			id: `${card.id}-opt-${optIdx}`,
			letter: CHOICE_LETTERS[pos] ?? String(pos + 1),
			label: formatOptLabel(optIdx),
			isCorrect: optIdx === targetIdx,
			eliminated: false,
			optionIndex: optIdx
		}));
	}

	// 5+ option Combo MCQs (e.g. A–G): keep correct option + 3 distinct distractors so it fits the 2x2 Move Grid
	const wrongIndices = opts.map((_, i) => i).filter((i) => i !== targetIdx);
	let chosenWrong: number[];
	if (card.isCombo) {
		const comboWrong = shuffleArray(wrongIndices.filter((i) => i >= 3));
		const stmtWrong = shuffleArray(wrongIndices.filter((i) => i < 3));
		chosenWrong = [...comboWrong, ...stmtWrong].slice(0, 3);
	} else {
		chosenWrong = shuffleArray([...wrongIndices]).slice(0, 3);
	}

	const combined = shuffleArray([targetIdx, ...chosenWrong]);
	return combined.map((optIdx, pos) => ({
		id: `${card.id}-opt-${optIdx}`,
		letter: CHOICE_LETTERS[pos] ?? String(pos + 1),
		label: formatOptLabel(optIdx),
		isCorrect: optIdx === targetIdx,
		eliminated: false,
		optionIndex: optIdx
	}));
}

export function buildClashTurnQuestion(card: ArcadeCard): ClashTurnQuestion {
	if (card.source === 'term') {
		const choices = buildTermChoices(card);
		return {
			card,
			promptText: card.prompt,
			subStatements: [],
			categoryLabel: BOSS_BY_CATEGORY[card.category].shortTag,
			topicLabel: card.category,
			correctLabel: card.term,
			explanationLine: card.definition,
			choices
		};
	}

	const choices = buildMcqChoices(card);
	const correctChoice = choices.find((c) => c.isCorrect);
	const fallbackExpl =
		card.explanation ||
		(card.legalBasis
			? `Legal Basis: ${card.legalBasis}`
			: `Correct answer: ${correctChoice?.label ?? card.options[card.correctIndex]}`);

	return {
		card,
		promptText: card.question,
		subStatements: card.isCombo ? card.comboStatements : [],
		categoryLabel: card.subjectTitle,
		topicLabel: card.topicName,
		correctLabel: correctChoice?.label ?? card.options[card.correctIndex] ?? '',
		explanationLine: fallbackExpl,
		legalBasisLine: card.legalBasis,
		choices
	};
}

/** Rolls normal hit damage (12–15 HP) or 2.5x critical hit damage (30–38 HP) when Motion to Quash is active. */
export function rollClashDamage(isCrit: boolean): number {
	const base = 12 + Math.floor(Math.random() * 4); // 12, 13, 14, or 15
	return isCrit ? Math.round(base * 2.5) : base; // 30, 33, 35, or 38
}

/** Eliminates up to 2 wrong choices (1 wrong choice for 2-3 choice questions) for Motion to Quash lifeline. */
export function applyMotionToQuashLifeline(choices: ClashChoice[]): ClashChoice[] {
	const wrongIndices = choices
		.map((c, idx) => (!c.isCorrect && !c.eliminated ? idx : -1))
		.filter((idx) => idx >= 0);

	const eliminateCount = choices.length >= 4 ? Math.min(2, wrongIndices.length) : Math.min(1, wrongIndices.length);
	const pickedToEliminate = new Set(shuffleArray([...wrongIndices]).slice(0, eliminateCount));

	return choices.map((c, idx) =>
		pickedToEliminate.has(idx) ? { ...c, eliminated: true } : c
	);
}

/** Maps a built-in subject ID to the closest matching ArcadeCategory (for deck metadata). */
export function categoryForSubjectId(subjectId: string): ArcadeCategory {
	switch (subjectId) {
		case 'consti1':
			return 'Constitutional Law';
		case 'crim1':
		case 'crim1_lloren':
			return 'Criminal Law';
		case 'pfr':
			return 'Civil Law (PFR & ObliCon)';
		case 'crimpro':
			return 'Criminal Procedure';
		case 'statcon':
		case 'philo':
			return 'StatCon & Legal Maxims';
		default:
			return 'Constitutional Law';
	}
}
