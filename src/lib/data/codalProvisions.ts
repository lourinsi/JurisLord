export type CodalCategory =
	| 'Constitutional Law'
	| 'Civil Law (PFR & ObliCon)'
	| 'Criminal Law'
	| 'Criminal Procedure';

export interface CodalProvision {
	id: string;
	category: CodalCategory;
	citation: string; // e.g., "Civil Code, Art. 1156"
	title: string; // e.g., "Definition of Obligation"
	text: string; // Clean, plain ASCII punctuation (straight quotes/hyphens so typing is fair)
	clozeWords: string[]; // 4-8 key operative legal terms/words to blank out in Ghost Mode Level 2
}

export const CODAL_CATEGORIES: readonly { id: 'all' | CodalCategory; label: string; shortLabel: string }[] = [
	{ id: 'all', label: 'All Subjects', shortLabel: 'All' },
	{ id: 'Constitutional Law', label: 'Constitutional Law', shortLabel: 'Constitutional Law' },
	{ id: 'Civil Law (PFR & ObliCon)', label: 'Civil Law (PFR & ObliCon)', shortLabel: 'Civil Law' },
	{ id: 'Criminal Law', label: 'Criminal Law', shortLabel: 'Criminal Law' },
	{ id: 'Criminal Procedure', label: 'Criminal Procedure', shortLabel: 'Criminal Procedure' }
] as const;

export const CODAL_PROVISIONS: readonly CodalProvision[] = [
	// =========================================================================
	// 1. CONSTITUTIONAL LAW (1987 Constitution)
	// =========================================================================
	{
		id: 'const-art2-sec1',
		category: 'Constitutional Law',
		citation: '1987 Const., Art. II, Sec. 1',
		title: 'Democratic and Republican State',
		text: 'The Philippines is a democratic and republican State. Sovereignty resides in the people and all government authority emanates from them.',
		clozeWords: ['democratic', 'republican', 'Sovereignty', 'resides', 'people', 'authority', 'emanates']
	},
	{
		id: 'const-art2-sec2',
		category: 'Constitutional Law',
		citation: '1987 Const., Art. II, Sec. 2',
		title: 'Incorporation Clause and Renunciation of War',
		text: 'The Philippines renounces war as an instrument of national policy, adopts the generally accepted principles of international law as part of the law of the land and adheres to the policy of peace, equality, justice, freedom, cooperation, and amity with all nations.',
		clozeWords: [
			'renounces',
			'instrument',
			'generally',
			'accepted',
			'principles',
			'international',
			'adheres',
			'amity'
		]
	},
	{
		id: 'const-art3-sec1',
		category: 'Constitutional Law',
		citation: '1987 Const., Art. III, Sec. 1',
		title: 'Due Process and Equal Protection Clause',
		text: 'No person shall be deprived of life, liberty, or property without due process of law, nor shall any person be denied the equal protection of the laws.',
		clozeWords: ['deprived', 'liberty', 'property', 'process', 'denied', 'equal', 'protection']
	},
	{
		id: 'const-art3-sec2',
		category: 'Constitutional Law',
		citation: '1987 Const., Art. III, Sec. 2',
		title: 'Right Against Unreasonable Searches and Seizures',
		text: 'The right of the people to be secure in their persons, houses, papers, and effects against unreasonable searches and seizures of whatever nature and for any purpose shall be inviolable, and no search warrant or warrant of arrest shall issue except upon probable cause to be determined personally by the judge after examination under oath or affirmation of the complainant and the witnesses he may produce, and particularly describing the place to be searched and the persons or things to be seized.',
		clozeWords: [
			'unreasonable',
			'seizures',
			'inviolable',
			'warrant',
			'probable',
			'personally',
			'affirmation',
			'particularly'
		]
	},
	{
		id: 'const-art3-sec12-1',
		category: 'Constitutional Law',
		citation: '1987 Const., Art. III, Sec. 12(1)',
		title: 'Custodial Investigation (Miranda Rights)',
		text: 'Any person under investigation for the commission of an offense shall have the right to be informed of his right to remain silent and to have competent and independent counsel preferably of his own choice. If the person cannot afford the services of counsel, he must be provided with one. These rights cannot be waived except in writing and in the presence of counsel.',
		clozeWords: [
			'investigation',
			'informed',
			'silent',
			'competent',
			'independent',
			'counsel',
			'waived',
			'presence'
		]
	},
	{
		id: 'const-art3-sec14-2',
		category: 'Constitutional Law',
		citation: '1987 Const., Art. III, Sec. 14(2)',
		title: 'Presumption of Innocence and Rights of the Accused',
		text: 'In all criminal prosecutions, the accused shall be presumed innocent until the contrary is proved, and shall enjoy the right to be heard by himself and counsel, to be informed of the nature and cause of the accusation against him, to have a speedy, impartial, and public trial, to meet the witnesses face to face, and to have compulsory process to secure the attendance of witnesses and the production of evidence in his behalf. However, after arraignment, trial may proceed notwithstanding the absence of the accused provided that he has been duly notified and his failure to appear is unjustifiable.',
		clozeWords: [
			'presumed',
			'innocent',
			'contrary',
			'accusation',
			'impartial',
			'compulsory',
			'arraignment',
			'unjustifiable'
		]
	},
	{
		id: 'const-art8-sec1',
		category: 'Constitutional Law',
		citation: '1987 Const., Art. VIII, Sec. 1',
		title: 'Judicial Power and Grave Abuse of Discretion',
		text: 'The judicial power shall be vested in one Supreme Court and in such lower courts as may be established by law. Judicial power includes the duty of the courts of justice to settle actual controversies involving rights which are legally demandable and enforceable, and to determine whether or not there has been a grave abuse of discretion amounting to lack or excess of jurisdiction on the part of any branch or instrumentality of the Government.',
		clozeWords: [
			'vested',
			'controversies',
			'demandable',
			'enforceable',
			'discretion',
			'amounting',
			'jurisdiction',
			'instrumentality'
		]
	},

	// =========================================================================
	// 2. CIVIL LAW — OBLICON & PFR (Civil Code / Family Code)
	// =========================================================================
	{
		id: 'cc-art19',
		category: 'Civil Law (PFR & ObliCon)',
		citation: 'Civil Code, Art. 19',
		title: 'Abuse of Rights Principle',
		text: 'Every person must, in the exercise of his rights and in the performance of his duties, act with justice, give everyone his due, and observe honesty and good faith.',
		clozeWords: ['exercise', 'performance', 'duties', 'justice', 'observe', 'honesty', 'faith']
	},
	{
		id: 'cc-art1156',
		category: 'Civil Law (PFR & ObliCon)',
		citation: 'Civil Code, Art. 1156',
		title: 'Definition of Obligation',
		text: 'An obligation is a juridical necessity to give, to do or not to do.',
		clozeWords: ['obligation', 'juridical', 'necessity', 'give']
	},
	{
		id: 'cc-art1157',
		category: 'Civil Law (PFR & ObliCon)',
		citation: 'Civil Code, Art. 1157',
		title: 'Sources of Obligations',
		text: 'Obligations arise from: (1) Law; (2) Contracts; (3) Quasi-contracts; (4) Acts or omissions punished by law; and (5) Quasi-delicts.',
		clozeWords: ['Obligations', 'Law', 'Contracts', 'Quasi-contracts', 'omissions', 'punished', 'Quasi-delicts']
	},
	{
		id: 'cc-art1159',
		category: 'Civil Law (PFR & ObliCon)',
		citation: 'Civil Code, Art. 1159',
		title: 'Compliance in Good Faith',
		text: 'Obligations arising from contracts have the force of law between the contracting parties and should be complied with in good faith.',
		clozeWords: ['arising', 'contracts', 'force', 'contracting', 'complied', 'faith']
	},
	{
		id: 'cc-art1169',
		category: 'Civil Law (PFR & ObliCon)',
		citation: 'Civil Code, Art. 1169, par. 1',
		title: 'Default or Delay (Mora)',
		text: 'Those obliged to deliver or to do something incur in delay from the time the obligee judicially or extrajudicially demands from them the fulfillment of their obligation.',
		clozeWords: ['obliged', 'deliver', 'delay', 'obligee', 'judicially', 'extrajudicially', 'fulfillment']
	},
	{
		id: 'cc-art1174',
		category: 'Civil Law (PFR & ObliCon)',
		citation: 'Civil Code, Art. 1174',
		title: 'Fortuitous Events (Caso Fortuito)',
		text: 'Except in cases expressly specified by the law, or when it is otherwise declared by stipulation, or when the nature of the obligation requires the assumption of risk, no person shall be responsible for those events which could not be foreseen, or which, though foreseen, were inevitable.',
		clozeWords: [
			'expressly',
			'stipulation',
			'assumption',
			'responsible',
			'events',
			'foreseen',
			'inevitable'
		]
	},
	{
		id: 'cc-art1305',
		category: 'Civil Law (PFR & ObliCon)',
		citation: 'Civil Code, Art. 1305',
		title: 'Definition of Contract',
		text: 'A contract is a meeting of minds between two persons whereby one binds himself, with respect to the other, to give something or to render some service.',
		clozeWords: ['contract', 'meeting', 'minds', 'whereby', 'binds', 'render', 'service']
	},
	{
		id: 'cc-art1318',
		category: 'Civil Law (PFR & ObliCon)',
		citation: 'Civil Code, Art. 1318',
		title: 'Essential Requisites of Contracts',
		text: 'There is no contract unless the following requisites concur: (1) Consent of the contracting parties; (2) Object certain which is the subject matter of the contract; (3) Cause of the obligation which is established.',
		clozeWords: ['contract', 'requisites', 'concur', 'Consent', 'Object', 'certain', 'Cause', 'established']
	},
	{
		id: 'fc-art1',
		category: 'Civil Law (PFR & ObliCon)',
		citation: 'Family Code, Art. 1',
		title: 'Definition and Nature of Marriage',
		text: 'Marriage is a special contract of permanent union between a man and a woman entered into in accordance with law for the establishment of conjugal and family life. It is the foundation of the family and an inviolable social institution whose nature, consequences, and incidents are governed by law and not subject to stipulation, except that marriage settlements may fix the property relations during the marriage within the limits provided by this Code.',
		clozeWords: [
			'permanent',
			'conjugal',
			'foundation',
			'inviolable',
			'consequences',
			'stipulation',
			'settlements',
			'relations'
		]
	},
	{
		id: 'fc-art2',
		category: 'Civil Law (PFR & ObliCon)',
		citation: 'Family Code, Art. 2',
		title: 'Essential Requisites of Marriage',
		text: 'No marriage shall be valid, unless these essential requisites are present: (1) Legal capacity of the contracting parties who must be a male and a female; and (2) Consent freely given in the presence of the solemnizing officer.',
		clozeWords: ['valid', 'essential', 'requisites', 'capacity', 'contracting', 'Consent', 'freely', 'solemnizing']
	},
	{
		id: 'fc-art36',
		category: 'Civil Law (PFR & ObliCon)',
		citation: 'Family Code, Art. 36',
		title: 'Psychological Incapacity',
		text: 'A marriage contracted by any party who, at the time of the celebration, was psychologically incapacitated to comply with the essential marital obligations of marriage, shall likewise be void even if such incapacity becomes manifest only after its solemnization.',
		clozeWords: [
			'celebration',
			'psychologically',
			'incapacitated',
			'essential',
			'marital',
			'obligations',
			'manifest',
			'solemnization'
		]
	},

	// =========================================================================
	// 3. CRIMINAL LAW (Revised Penal Code)
	// =========================================================================
	{
		id: 'rpc-art3',
		category: 'Criminal Law',
		citation: 'Revised Penal Code, Art. 3',
		title: 'Definition of Felonies (Dolo and Culpa)',
		text: 'Acts and omissions punishable by law are felonies (delitos). Felonies are committed not only by means of deceit (dolo) but also by means of fault (culpa). There is deceit when the act is performed with deliberate intent; and there is fault when the wrongful act results from imprudence, negligence, lack of foresight, or lack of skill.',
		clozeWords: [
			'omissions',
			'punishable',
			'felonies',
			'deceit',
			'deliberate',
			'imprudence',
			'negligence',
			'foresight'
		]
	},
	{
		id: 'rpc-art4',
		category: 'Criminal Law',
		citation: 'Revised Penal Code, Art. 4',
		title: 'Criminal Liability and Impossible Crime',
		text: 'Criminal liability shall be incurred: (1) By any person committing a felony (delito) although the wrongful act done be different from that which he intended. (2) By any person performing an act which would be an offense against persons or property, were it not for the inherent impossibility of its accomplishment or on account of the employment of inadequate or ineffectual means.',
		clozeWords: [
			'liability',
			'incurred',
			'felony',
			'wrongful',
			'intended',
			'impossibility',
			'accomplishment',
			'ineffectual'
		]
	},
	{
		id: 'rpc-art6',
		category: 'Criminal Law',
		citation: 'Revised Penal Code, Art. 6',
		title: 'Consummated, Frustrated, and Attempted Felonies',
		text: 'Consummated felonies, as well as those which are frustrated and attempted, are punishable. A felony is consummated when all the elements necessary for its execution and accomplishment are present; and it is frustrated when the offender performs all the acts of execution which would produce the felony as a consequence but which, nevertheless, do not produce it by reason of causes independent of the will of the perpetrator. There is an attempt when the offender commences the commission of a felony directly by overt acts, and does not perform all the acts of execution which should produce the felony by reason of some cause or accident other than his own spontaneous desistance.',
		clozeWords: [
			'consummated',
			'frustrated',
			'execution',
			'consequence',
			'independent',
			'perpetrator',
			'spontaneous',
			'desistance'
		]
	},
	{
		id: 'rpc-art8',
		category: 'Criminal Law',
		citation: 'Revised Penal Code, Art. 8',
		title: 'Conspiracy and Proposal to Commit Felony',
		text: 'Conspiracy and proposal to commit felony are punishable only in the cases in which the law specially provides a penalty therefor. A conspiracy exists when two or more persons come to an agreement concerning the commission of a felony and decide to commit it. There is proposal when the person who has decided to commit a felony proposes its execution to some other person or persons.',
		clozeWords: [
			'Conspiracy',
			'proposal',
			'punishable',
			'specially',
			'penalty',
			'agreement',
			'commission',
			'execution'
		]
	},
	{
		id: 'rpc-art11-1',
		category: 'Criminal Law',
		citation: 'Revised Penal Code, Art. 11(1)',
		title: 'Justifying Circumstance — Self-Defense',
		text: 'The following do not incur any criminal liability: (1) Anyone who acts in defense of his person or rights, provided that the following circumstances concur: First. Unlawful aggression; Second. Reasonable necessity of the means employed to prevent or repel it; Third. Lack of sufficient provocation on the part of the person defending himself.',
		clozeWords: [
			'criminal',
			'liability',
			'defense',
			'concur',
			'Unlawful',
			'aggression',
			'Reasonable',
			'provocation'
		]
	},

	// =========================================================================
	// 4. CRIMINAL PROCEDURE (Rules of Court)
	// =========================================================================
	{
		id: 'roc-r110-sec6',
		category: 'Criminal Procedure',
		citation: 'Rules of Court, Rule 110, Sec. 6',
		title: 'Sufficiency of Complaint or Information',
		text: 'A complaint or information is sufficient if it states the name of the accused; the designation of the offense given by the statute; the acts or omissions complained of as constituting the offense; the name of the offended party; the approximate date of the commission of the offense; and the place where the offense was committed. When an offense is committed by more than one person, all of them shall be included in the complaint or information.',
		clozeWords: [
			'sufficient',
			'accused',
			'designation',
			'statute',
			'constituting',
			'offended',
			'approximate',
			'committed'
		]
	},
	{
		id: 'roc-r113-sec1',
		category: 'Criminal Procedure',
		citation: 'Rules of Court, Rule 113, Sec. 1',
		title: 'Definition of Arrest',
		text: 'Arrest is the taking of a person into custody in order that he may be bound to answer for the commission of an offense.',
		clozeWords: ['Arrest', 'custody', 'bound', 'answer', 'commission', 'offense']
	},
	{
		id: 'roc-r113-sec2',
		category: 'Criminal Procedure',
		citation: 'Rules of Court, Rule 113, Sec. 2',
		title: 'Arrest; How Made',
		text: 'An arrest is made by an actual restraint of a person to be arrested, or by his submission to the custody of the person making the arrest. No violence or unnecessary force shall be used in making an arrest. The person arrested shall not be subject to a greater restraint than is necessary for his detention.',
		clozeWords: ['restraint', 'submission', 'custody', 'violence', 'unnecessary', 'force', 'detention']
	},
	{
		id: 'roc-r113-sec5',
		category: 'Criminal Procedure',
		citation: 'Rules of Court, Rule 113, Sec. 5',
		title: 'Arrest Without Warrant (In Flagrante, Hot Pursuit, Escapee)',
		text: 'A peace officer or a private person may, without a warrant, arrest a person: (a) When, in his presence, the person to be arrested has committed, is actually committing, or is attempting to commit an offense; (b) When an offense has just been committed and he has probable cause to believe based on personal knowledge of facts or circumstances that the person to be arrested has committed it; and (c) When the person to be arrested is a prisoner who has escaped from a penal establishment or place where he is serving final judgment or is temporarily confined while his case is pending, or has escaped while being transferred from one confinement to another.',
		clozeWords: [
			'warrant',
			'presence',
			'committing',
			'probable',
			'personal',
			'knowledge',
			'prisoner',
			'escaped'
		]
	}
] as const;

/**
 * 105 high-yield Philippine Bar Exam legal terms & Latin spelling traps (clean ASCII).
 */
export const LEGAL_SPELLING_WORDS: readonly string[] = [
	'certiorari',
	'quo warranto',
	'mandamus',
	'habeas corpus',
	'habeas data',
	'writ of amparo',
	'writ of kalikasan',
	'aberratio ictus',
	'praeter intentionem',
	'error in personae',
	'solutio indebiti',
	'negotiorum gestio',
	'subpoena duces tecum',
	'subpoena ad testificandum',
	'in flagrante delicto',
	'stare decisis',
	'res judicata',
	'litis pendentia',
	'ejusdem generis',
	'noscitur a sociis',
	'expressio unius',
	'verba legis',
	'ratio decidendi',
	'obiter dicta',
	'ultra vires',
	'estoppel',
	'laches',
	'novation',
	'subrogation',
	'dacion en pago',
	'pacto de retro',
	'alevosia',
	'recidivism',
	'reiteracion',
	'quasi-recidivism',
	'demurrer',
	'arraignment',
	'jurisprudence',
	'usufruct',
	'rescissible',
	'voidable',
	'unenforceable',
	'prejudicial',
	'proximate',
	'accomplice',
	'indispensable',
	'ex post facto',
	'bill of attainder',
	'corpus delicti',
	'mala in se',
	'mala prohibita',
	'pacta sunt servanda',
	'ignorantia legis',
	'dura lex sed lex',
	'mens rea',
	'actus reus',
	'locus criminis',
	'animus lucrandi',
	'animus necandi',
	'parens patriae',
	'reclusion perpetua',
	'reclusion temporal',
	'prision mayor',
	'prision correccional',
	'arresto mayor',
	'arresto menor',
	'destierro',
	'indeterminate sentence',
	'subsidiary imprisonment',
	'antichresis',
	'commodatum',
	'mutuum',
	'fideicommissary',
	'preterition',
	'disinheritance',
	'legitime',
	'incontestability',
	'garnishment',
	'replevin',
	'interpleader',
	'escheat',
	'expropriation',
	'foreclosure',
	'forcible entry',
	'unlawful detainer',
	'accion publiciana',
	'accion reivindicatoria',
	'quantum meruit',
	'res ipsa loquitur',
	'in pari delicto',
	'damnum absque injuria',
	'lex loci celebrationis',
	'lex rei sitae',
	'forum non conveniens',
	'renvoi',
	'filiation',
	'legitimation',
	'solemnization',
	'consanguinity',
	'paraphernal',
	'solidary',
	'indivisible',
	'resolutory',
	'suspensive',
	'potestative',
	'fortuitous',
	'condonation',
	'acquisitive',
	'extinctive'
] as const;

const AUTO_CLOZE_STOPWORDS = new Set<string>([
	'about',
	'above',
	'across',
	'after',
	'again',
	'against',
	'almost',
	'alone',
	'along',
	'already',
	'although',
	'always',
	'among',
	'another',
	'anyone',
	'anything',
	'around',
	'article',
	'because',
	'become',
	'becomes',
	'before',
	'behind',
	'being',
	'below',
	'beside',
	'between',
	'beyond',
	'cannot',
	'chapter',
	'could',
	'during',
	'either',
	'enough',
	'except',
	'following',
	'further',
	'having',
	'hereby',
	'herein',
	'herself',
	'himself',
	'however',
	'itself',
	'matter',
	'neither',
	'nothing',
	'number',
	'others',
	'otherwise',
	'paragraph',
	'people',
	'person',
	'persons',
	'provided',
	'rather',
	'section',
	'several',
	'shall',
	'should',
	'something',
	'sometimes',
	'thereby',
	'therefore',
	'therein',
	'thereof',
	'thereto',
	'though',
	'through',
	'together',
	'toward',
	'towards',
	'unless',
	'whatever',
	'whenever',
	'whereas',
	'whereby',
	'wherein',
	'whether',
	'which',
	'within',
	'without',
	'would'
]);

/**
 * Normalizes pasted codal excerpts or case doctrines into clean, fair ASCII characters
 * (straight quotes, straight hyphens, single spaces) suitable for keyboard typing.
 */
export function normalizeToTypeableAscii(raw: string, maxLength = 2000): string {
	if (!raw) return '';
	const normalized = raw
		.replace(/[\u2018\u2019\u201A\u201B\u2032`]/g, "'")
		.replace(/[\u201C\u201D\u201E\u201F\u00AB\u00BB\u2033]/g, '"')
		.replace(/[\u2013\u2014\u2015\u2212\u2011]/g, '-')
		.replace(/\u2026/g, '...')
		.replace(/\u00A7\s*/g, 'Sec. ')
		.replace(/\u20B1\s*/g, 'PHP ')
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.replace(/[^\x20-\x7E]/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();

	return normalized.slice(0, maxLength).trim();
}

/**
 * Deterministically selects key operative content words (>= 6 letters, excluding common stopwords)
 * for Ghost Mode Level 2 (Cloze Recall) in Custom Sandbox texts.
 */
export function extractAutoClozeWords(text: string): string[] {
	const rawTokens = text.split(/\s+/).filter(Boolean);
	const candidates: string[] = [];
	const seen = new Set<string>();

	for (const token of rawTokens) {
		const clean = token.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '');
		const lettersOnly = clean.replace(/[^A-Za-z]/g, '');
		if (lettersOnly.length < 6) continue;
		const lower = clean.toLowerCase();
		if (AUTO_CLOZE_STOPWORDS.has(lower)) continue;
		if (!seen.has(lower)) {
			seen.add(lower);
			candidates.push(clean);
		}
	}

	if (candidates.length === 0) {
		// Fallback if snippet only contains stopwords >= 6 chars
		for (const token of rawTokens) {
			const clean = token.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '');
			if (clean.replace(/[^A-Za-z]/g, '').length >= 6 && !seen.has(clean.toLowerCase())) {
				seen.add(clean.toLowerCase());
				candidates.push(clean);
			}
		}
	}

	if (candidates.length <= 6) return candidates;

	// Pick ~45% of distinct qualifying content words evenly distributed across the provision
	const selected: string[] = [];
	for (let i = 0; i < candidates.length; i++) {
		if (i % 2 === 0) {
			selected.push(candidates[i]);
		}
	}
	return selected;
}
