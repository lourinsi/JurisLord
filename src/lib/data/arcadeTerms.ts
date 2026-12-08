import {
	ACTIVE_SEMESTER,
	getEffectiveSemesterContent,
	type EffectiveSemesterResult,
	type SemesterId
} from '$lib/config/semesters';

export type ArcadeCategory =
	| 'Constitutional Law'
	| 'Criminal Law'
	| 'Civil Law (PFR & ObliCon)'
	| 'Criminal Procedure'
	| 'StatCon & Legal Maxims';

export type ArcadePack = 'All (Chaos Mix)' | ArcadeCategory;

export type BossId = 'juju' | 'lulu' | 'sabbotage' | 'lynnch' | 'stoney';

export interface ArcadeTerm {
	id: string;
	category: ArcadeCategory;
	/** Semester this term belongs to (defaults to `'1st-sem'` if omitted). */
	semester?: SemesterId;
	term: string; // Concise uppercase answer label (max 20 chars)
	prompt: string; // Punchy 8-12 word bar-exam clue
	definition: string; // 1-line explanation shown on Game Over recap
}

export interface BossProfile {
	id: BossId;
	category: ArcadeCategory;
	semester?: SemesterId;
	shortTag: string;
	pillLabel: string;
	nameplate: string;
	displayName: string;
	epithet: string;
}

export const BOSS_BY_CATEGORY: Record<ArcadeCategory, BossProfile> = {
	'Constitutional Law': {
		id: 'juju',
		category: 'Constitutional Law',
		semester: '1st-sem',
		shortTag: 'CONSTI LAW',
		pillLabel: 'Consti Law (Judge Juju)',
		nameplate: 'JUDGE JUJU',
		displayName: 'Judge Juju',
		epithet: 'Towering-wigged guardian of the 1987 Constitution'
	},
	'Criminal Law': {
		id: 'lulu',
		category: 'Criminal Law',
		semester: '1st-sem',
		shortTag: 'CRIM LAW',
		pillLabel: 'Crim Law (Judge Lulu)',
		nameplate: 'JUDGE LULU',
		displayName: 'Judge Lulu',
		epithet: 'Gavel-swinging terror of the Revised Penal Code'
	},
	'Civil Law (PFR & ObliCon)': {
		id: 'sabbotage',
		category: 'Civil Law (PFR & ObliCon)',
		semester: '1st-sem',
		shortTag: 'CIVIL LAW',
		pillLabel: 'Civil Law (Dean Sabbotage)',
		nameplate: 'DEAN SABBOTAGE',
		displayName: 'Dean Sabbotage',
		epithet: 'Caped master of Civil Code traps & recitations'
	},
	'Criminal Procedure': {
		id: 'lynnch',
		category: 'Criminal Procedure',
		semester: '1st-sem',
		shortTag: 'CRIMPRO',
		pillLabel: 'CrimPro (Prosecutor Lynnch)',
		nameplate: 'PROSECUTOR LYNNCH',
		displayName: 'Prosecutor Lynnch',
		epithet: 'Sharp-suited inquisitor armed with subpoenas'
	},
	'StatCon & Legal Maxims': {
		id: 'stoney',
		category: 'StatCon & Legal Maxims',
		semester: '1st-sem',
		shortTag: 'STATCON / MAXIMS',
		pillLabel: 'StatCon & Maxims (Dean Stoney)',
		nameplate: 'DEAN STONEY',
		displayName: 'Dean Stoney',
		epithet: 'Stone-faced keeper of Latin maxims & canons'
	}
};

export const ARCADE_PACK_OPTIONS: { value: ArcadePack; label: string; bossHint: string }[] = [
	{ value: 'All (Chaos Mix)', label: 'All (Chaos Mix)', bossHint: 'All 5 Bosses' },
	{
		value: 'Constitutional Law',
		label: 'Consti Law (Judge Juju)',
		bossHint: 'Judge Juju'
	},
	{
		value: 'Criminal Law',
		label: 'Crim Law (Judge Lulu)',
		bossHint: 'Judge Lulu'
	},
	{
		value: 'Civil Law (PFR & ObliCon)',
		label: 'Civil Law (Dean Sabbotage)',
		bossHint: 'Dean Sabbotage'
	},
	{
		value: 'Criminal Procedure',
		label: 'CrimPro (Prosecutor Lynnch)',
		bossHint: 'Prosecutor Lynnch'
	},
	{
		value: 'StatCon & Legal Maxims',
		label: 'StatCon & Maxims (Dean Stoney)',
		bossHint: 'Dean Stoney'
	}
];

/** Built-in 2nd Semester arcade terms (currently empty — add 2nd Sem entries here with `semester: '2nd-sem'`). */
export const SECOND_SEM_ARCADE_TERMS: ArcadeTerm[] = [];

const FIRST_SEM_ARCADE_TERMS: ArcadeTerm[] = [
	// =========================================================================
	// 1. CONSTITUTIONAL LAW (Chaser: Judge Juju) — 16 terms
	// =========================================================================
	{
		id: 'consti-state-immunity',
		category: 'Constitutional Law',
		term: 'STATE IMMUNITY',
		prompt: 'The State cannot be sued without its consent',
		definition: 'Royal prerogative of dishonesty — no suit lies against the State without its consent.'
	},
	{
		id: 'consti-police-power',
		category: 'Constitutional Law',
		term: 'POLICE POWER',
		prompt: 'The power to regulate liberty and property for the general welfare',
		definition: 'Most pervasive and least limitable inherent power, grounded on salus populi est suprema lex.'
	},
	{
		id: 'consti-eminent-domain',
		category: 'Constitutional Law',
		term: 'EMINENT DOMAIN',
		prompt: 'Taking private property for public use with just compensation',
		definition: 'Expropriation requires genuine public use, due process, and full fair-market compensation.'
	},
	{
		id: 'consti-taxation',
		category: 'Constitutional Law',
		term: 'POWER OF TAXATION',
		prompt: 'The power to impose proportional contributions to raise public revenue',
		definition: 'Taxes are the lifeblood of the government and must be uniform, equitable, and progressive.'
	},
	{
		id: 'consti-incorporation',
		category: 'Constitutional Law',
		term: 'INCORPORATION CLAUSE',
		prompt: 'Customary international law automatically becomes part of Philippine law',
		definition: 'Art. II, Sec. 2 adopts customary international law as part of the law of the land.'
	},
	{
		id: 'consti-transformation',
		category: 'Constitutional Law',
		term: 'TRANSFORMATION',
		prompt: 'Treaties bind domestically only after Senate concurrence or legislation',
		definition: 'Treaties require concurrence by at least two-thirds of all Members of the Senate.'
	},
	{
		id: 'consti-political-question',
		category: 'Constitutional Law',
		term: 'POLITICAL QUESTION',
		prompt: 'A question of policy wisdom left solely to the political branches',
		definition: 'Concerns the wisdom, not the legality, of official action beyond ordinary judicial review.'
	},
	{
		id: 'consti-grave-abuse',
		category: 'Constitutional Law',
		term: 'GRAVE ABUSE',
		prompt: 'A capricious and whimsical exercise of judgment amounting to lack of jurisdiction',
		definition: 'Triggers expanded judicial power under Art. VIII, Sec. 1 even against political branches.'
	},
	{
		id: 'consti-hierarchy-rights',
		category: 'Constitutional Law',
		term: 'HIERARCHY OF RIGHTS',
		prompt: 'Civil and political liberties occupy a higher rank than property rights',
		definition: 'Free expression and human liberty occupy a preferred position above economic interests.'
	},
	{
		id: 'consti-ex-post-facto',
		category: 'Constitutional Law',
		term: 'EX POST FACTO',
		prompt: 'A retroactive criminal law that punishes an earlier innocent act',
		definition: 'Constitutionally prohibited retroactive penal measure prejudicial to the accused.'
	},
	{
		id: 'consti-bill-attainder',
		category: 'Constitutional Law',
		term: 'BILL OF ATTAINDER',
		prompt: 'A law that inflicts punishment without a judicial trial',
		definition: 'Usurps judicial power by pronouncing guilt and imposing penalty directly by statute.'
	},
	{
		id: 'consti-miranda-rights',
		category: 'Constitutional Law',
		term: 'MIRANDA RIGHTS',
		prompt: 'The right to remain silent and have counsel during custodial investigation',
		definition: 'Art. III, Sec. 12 warnings cannot be waived except in writing and in the presence of counsel.'
	},
	{
		id: 'consti-poisonous-tree',
		category: 'Constitutional Law',
		term: 'POISONOUS TREE',
		prompt: 'Secondary evidence derived from an illegal search is inadmissible',
		definition: 'Fruit of the poisonous tree: once the primary source is tainted, its derivatives are inadmissible.'
	},
	{
		id: 'consti-academic-freedom',
		category: 'Constitutional Law',
		term: 'ACADEMIC FREEDOM',
		prompt: 'A university’s right to choose who teaches, what, how, and who studies',
		definition: 'Encompasses the four essential institutional freedoms guaranteed under Art. XIV, Sec. 5(2).'
	},
	{
		id: 'consti-equal-protection',
		category: 'Constitutional Law',
		term: 'EQUAL PROTECTION',
		prompt: 'Persons who are similarly situated must be treated alike by law',
		definition: 'Requires substantial distinctions germane to the law, not limited to existing conditions.'
	},
	{
		id: 'consti-prior-restraint',
		category: 'Constitutional Law',
		term: 'PRIOR RESTRAINT',
		prompt: 'Government restrictions on speech or the press before actual publication',
		definition: 'Any system of prior censorship bears a heavy presumption against its constitutional validity.'
	},

	// =========================================================================
	// 2. CRIMINAL LAW (Chaser: Judge Lulu) — 16 terms
	// =========================================================================
	{
		id: 'crim-aberratio-ictus',
		category: 'Criminal Law',
		term: 'ABERRATIO ICTUS',
		prompt: 'Mistake in the blow where an unintended victim is hit',
		definition: 'Mistake in the blow; frequently produces a complex crime under Art. 48 of the RPC.'
	},
	{
		id: 'crim-error-in-personae',
		category: 'Criminal Law',
		term: 'ERROR IN PERSONAE',
		prompt: 'Mistake in the identity of the person attacked',
		definition: 'Governed by Art. 49 RPC: the lesser penalty is imposed in its maximum period if crimes differ.'
	},
	{
		id: 'crim-praeter-intentionem',
		category: 'Criminal Law',
		term: 'PRAETER INTENTIONEM',
		prompt: 'The wrongful act caused a graver harm than intended',
		definition: 'Mitigating circumstance of lack of intent to commit so grave a wrong (Art. 13[3], RPC).'
	},
	{
		id: 'crim-treachery',
		category: 'Criminal Law',
		term: 'TREACHERY',
		prompt: 'A sudden, conscious attack that leaves the victim unable to defend himself',
		definition: 'Alevosia — qualifies killing to murder when present at the inception of the attack.'
	},
	{
		id: 'crim-premeditation',
		category: 'Criminal Law',
		term: 'PREMEDITATION',
		prompt: 'A deliberate criminal plan persisted in after cool reflection',
		definition: 'Evident premeditation requires cool reflection and clinging to the criminal resolution.'
	},
	{
		id: 'crim-unlawful-aggression',
		category: 'Criminal Law',
		term: 'UNLAWFUL AGGRESSION',
		prompt: 'An actual or imminent physical attack required for valid self-defense',
		definition: 'Sine qua non for incomplete or complete self-defense, defense of relatives, or strangers.'
	},
	{
		id: 'crim-proximate-cause',
		category: 'Criminal Law',
		term: 'PROXIMATE CAUSE',
		prompt: 'A natural, continuous chain of events that directly produces the injury',
		definition: 'He who is the cause of the cause is the cause of the evil caused (Art. 4[1], RPC).'
	},
	{
		id: 'crim-mala-in-se',
		category: 'Criminal Law',
		term: 'MALA IN SE',
		prompt: 'Crimes inherently wrong by nature where good faith is a defense',
		definition: 'Acts inherently immoral; good faith and lack of criminal intent are valid defenses.'
	},
	{
		id: 'crim-mala-prohibita',
		category: 'Criminal Law',
		term: 'MALA PROHIBITA',
		prompt: 'Acts wrong solely because prohibited by statute, regardless of good faith',
		definition: 'Only intent to perpetrate the prohibited act is inquired into; good faith is no defense.'
	},
	{
		id: 'crim-corpus-delicti',
		category: 'Criminal Law',
		term: 'CORPUS DELICTI',
		prompt: 'The body or substance showing that a crime was actually committed',
		definition: 'Means the actual commission of the crime charged — never the physical corpse alone.'
	},
	{
		id: 'crim-recidivism',
		category: 'Criminal Law',
		term: 'RECIDIVISM',
		prompt: 'A prior final conviction for another crime under the same RPC Title',
		definition: 'Generic aggravating circumstance under Art. 14(9) RPC that never prescribes.'
	},
	{
		id: 'crim-reiteracion',
		category: 'Criminal Law',
		term: 'REITERACION',
		prompt: 'The offender previously served a sentence for an earlier felony',
		definition: 'Under Art. 14(10) RPC, prior service of sentence (not mere conviction) is required.'
	},
	{
		id: 'crim-habitual-delinquent',
		category: 'Criminal Law',
		term: 'HABITUAL DELINQUENT',
		prompt: 'A third conviction within ten years for theft, robbery, or estafa',
		definition: 'Carries an additional penalty under Art. 62(5) of the Revised Penal Code.'
	},
	{
		id: 'crim-conspiracy',
		category: 'Criminal Law',
		term: 'CONSPIRACY',
		prompt: 'Two or more persons agree and decide to commit a felony',
		definition: 'Once executed, the act of one conspirator is the criminal act of all.'
	},
	{
		id: 'crim-entrapment',
		category: 'Criminal Law',
		term: 'ENTRAPMENT',
		prompt: 'Police trap where criminal intent came from the offender',
		definition: 'Valid law enforcement trap — unlike instigation, where officers induce the crime and absolve accused.'
	},
	{
		id: 'crim-impossible-crime',
		category: 'Criminal Law',
		term: 'IMPOSSIBLE CRIME',
		prompt: 'An act that fails due to inherent impossibility or ineffectual means',
		definition: 'Punished under Art. 4(2) RPC to suppress criminal propensity when no other RPC provision is violated.'
	},

	// =========================================================================
	// 3. CIVIL LAW (PFR & OBLICON) (Chaser: Dean Sabbotage) — 16 terms
	// =========================================================================
	{
		id: 'civil-psych-incapacity',
		category: 'Civil Law (PFR & ObliCon)',
		term: 'PSYCH INCAPACITY',
		prompt: 'A spouse is truly incapable of fulfilling essential marital obligations',
		definition: 'Art. 36 Family Code legal (not medical) ground for nullity, clarified in Tan-Andal v. Andal.'
	},
	{
		id: 'civil-void-ab-initio',
		category: 'Civil Law (PFR & ObliCon)',
		term: 'VOID AB INITIO',
		prompt: 'A marriage or contract that is invalid from the very beginning',
		definition: 'Cannot be ratified, produces no legal effect, and the action to declare nullity is imprescriptible.'
	},
	{
		id: 'civil-voidable-marriage',
		category: 'Civil Law (PFR & ObliCon)',
		term: 'VOIDABLE MARRIAGE',
		prompt: 'A marriage considered valid until annulled by a final court decree',
		definition: 'Art. 45 Family Code defects existing at celebration, curable by free cohabitation.'
	},
	{
		id: 'civil-presumptive-death',
		category: 'Civil Law (PFR & ObliCon)',
		term: 'PRESUMPTIVE DEATH',
		prompt: 'A court declaration after four years of absence allowing remarriage',
		definition: 'Art. 41 FC requires well-founded belief of death and a summary judicial proceeding before remarriage.'
	},
	{
		id: 'civil-culpable-violation',
		category: 'Civil Law (PFR & ObliCon)',
		term: 'ABUSE OF RIGHTS',
		prompt: 'Everyone must act with justice, give everyone his due, and observe honesty',
		definition: 'Art. 19 Civil Code cardinal standard against willful or bad-faith exercise of a legal right.'
	},
	{
		id: 'civil-novation',
		category: 'Civil Law (PFR & ObliCon)',
		term: 'NOVATION',
		prompt: 'Extinguishing an old obligation by replacing it with a new one',
		definition: 'Never presumed; requires unequivocal declaration or total incompatibility between old and new.'
	},
	{
		id: 'civil-subrogation',
		category: 'Civil Law (PFR & ObliCon)',
		term: 'SUBROGATION',
		prompt: 'A third person steps into all the legal rights of the creditor',
		definition: 'Places the payor directly in the legal shoes of the original creditor (Art. 1303, Civil Code).'
	},
	{
		id: 'civil-fortuitous-event',
		category: 'Civil Law (PFR & ObliCon)',
		term: 'FORTUITOUS EVENT',
		prompt: 'An extraordinary event that could not be foreseen or avoided',
		definition: 'Caso fortuito (Art. 1174) extinguishes determinate delivery unless obligor is in delay or at fault.'
	},
	{
		id: 'civil-solutio-indebiti',
		category: 'Civil Law (PFR & ObliCon)',
		term: 'SOLUTIO INDEBITI',
		prompt: 'Duty to return a payment that was received purely by mistake',
		definition: 'Art. 2154 quasi-contract preventing unjust enrichment from erroneous payment.'
	},
	{
		id: 'civil-negotiorum-gestio',
		category: 'Civil Law (PFR & ObliCon)',
		term: 'NEGOTIORUM GESTIO',
		prompt: 'Voluntarily managing another person’s abandoned property or business without authority',
		definition: 'Art. 2144 quasi-contract binding the officious manager until the owner can take charge.'
	},
	{
		id: 'civil-mora-solvendi',
		category: 'Civil Law (PFR & ObliCon)',
		term: 'MORA SOLVENDI',
		prompt: 'Legal delay by the debtor after the creditor demands fulfillment',
		definition: 'No demand, no delay — subject to the narrow exceptions in Art. 1169 of the Civil Code.'
	},
	{
		id: 'civil-mora-accipiendi',
		category: 'Civil Law (PFR & ObliCon)',
		term: 'MORA ACCIPIENDI',
		prompt: 'Legal default by a creditor who unjustifiably refuses valid payment',
		definition: 'Shifts risk of loss to the creditor and entitles the debtor to release via consignation.'
	},
	{
		id: 'civil-dacion-en-pago',
		category: 'Civil Law (PFR & ObliCon)',
		term: 'DACION EN PAGO',
		prompt: 'Delivering property to a creditor to satisfy an existing money debt',
		definition: 'Special form of payment under Art. 1245 governed by the law on sales.'
	},
	{
		id: 'civil-compensation',
		category: 'Civil Law (PFR & ObliCon)',
		term: 'COMPENSATION',
		prompt: 'Offsetting two debts when two persons are mutual debtors and creditors',
		definition: 'Legal compensation takes effect by operation of law once all Art. 1279 requisites concur.'
	},
	{
		id: 'civil-rescissible',
		category: 'Civil Law (PFR & ObliCon)',
		term: 'RESCISSIBLE',
		prompt: 'A valid contract set aside as a last resort for economic lesion',
		definition: 'Art. 1381 subsidiary action available only when the injured party has no other legal means.'
	},
	{
		id: 'civil-consignation',
		category: 'Civil Law (PFR & ObliCon)',
		term: 'CONSIGNATION',
		prompt: 'Depositing the thing due in court after the creditor refuses tender',
		definition: 'Extinguishes the debt only when preceded by valid tender (generally) and two mandatory notices.'
	},

	// =========================================================================
	// 4. CRIMINAL PROCEDURE (Chaser: Prosecutor Lynnch) — 16 terms
	// =========================================================================
	{
		id: 'crimpro-in-flagrante',
		category: 'Criminal Procedure',
		term: 'IN FLAGRANTE DELICTO',
		prompt: 'Caught in the very act of committing a crime',
		definition: 'Rule 113, Sec. 5(a) requires an overt criminal act personally witnessed by the arresting person.'
	},
	{
		id: 'crimpro-hot-pursuit',
		category: 'Criminal Procedure',
		term: 'HOT PURSUIT',
		prompt: 'Warrantless arrest right after a crime based on personal knowledge',
		definition: 'Rule 113, Sec. 5(b) strictly requires immediacy and personal knowledge of facts or circumstances.'
	},
	{
		id: 'crimpro-escaped-prisoner',
		category: 'Criminal Procedure',
		term: 'ESCAPED PRISONER',
		prompt: 'Warrantless recapture of a convict who fled from prison or custody',
		definition: 'Rule 113, Sec. 5(c) allows recapture without warrant because the escapee commits a continuing evasion.'
	},
	{
		id: 'crimpro-prelim-inv',
		category: 'Criminal Procedure',
		term: 'PRELIM INVESTIGATION',
		prompt: 'DOJ inquiry for crimes punishable by at least 6 years and 1 day',
		definition: 'DOJ DC No. 15 (2024) executive screening requiring prima facie evidence with reasonable certainty of conviction (at least 6 years and 1 day).'
	},
	{
		id: 'crimpro-inquest',
		category: 'Criminal Procedure',
		term: 'INQUEST PROCEEDING',
		prompt: 'Summary prosecutor review to verify the legality of a warrantless arrest',
		definition: 'Determines whether the warrantless arrest was valid or the detainee must be released for regular PI.'
	},
	{
		id: 'crimpro-information',
		category: 'Criminal Procedure',
		term: 'INFORMATION',
		prompt: 'A written criminal accusation subscribed by a prosecutor and filed in court',
		definition: 'Unlike a Complaint, an Information requires no oath because the prosecutor acts under official oath.'
	},
	{
		id: 'crimpro-motion-to-quash',
		category: 'Criminal Procedure',
		term: 'MOTION TO QUASH',
		prompt: 'A pre-plea motion seeking to dismiss a fatally defective criminal charge',
		definition: 'Rule 117 motion before arraignment; unraised grounds are waived save for 4 non-waivable exceptions.'
	},
	{
		id: 'crimpro-double-jeopardy',
		category: 'Criminal Procedure',
		term: 'DOUBLE JEOPARDY',
		prompt: 'Protection against being tried twice for the same offense',
		definition: 'Rule 117, Sec. 7 shields an accused from being twice put in peril of punishment for the same offense.'
	},
	{
		id: 'crimpro-demurrer',
		category: 'Criminal Procedure',
		term: 'DEMURRER TO EVIDENCE',
		prompt: 'A motion to dismiss after the prosecution rests for insufficient evidence',
		definition: 'Rule 119, Sec. 23: filing without leave of court waives the accused right to present evidence.'
	},
	{
		id: 'crimpro-prejudicial-q',
		category: 'Criminal Procedure',
		term: 'PREJUDICIAL QUESTION',
		prompt: 'A prior civil issue that must be resolved before the criminal case',
		definition: 'Rule 111, Sec. 7 merely suspends the criminal proceeding — it never authorizes outright dismissal.'
	},
	{
		id: 'crimpro-bail-of-right',
		category: 'Criminal Procedure',
		term: 'BAIL OF RIGHT',
		prompt: 'Mandatory provisional liberty before conviction for a non-capital offense',
		definition: 'Rule 114, Sec. 4 grants bail as a matter of right regardless of the strength of prosecution evidence.'
	},
	{
		id: 'crimpro-arraignment',
		category: 'Criminal Procedure',
		term: 'ARRAIGNMENT',
		prompt: 'Open-court reading of the charge where the accused enters a plea',
		definition: 'Rule 116: if the accused refuses to plead or enters a conditional plea, a plea of not guilty is entered.'
	},
	{
		id: 'crimpro-plea-bargaining',
		category: 'Criminal Procedure',
		term: 'PLEA BARGAINING',
		prompt: 'Pleading guilty to a lesser offense with prosecutor and victim consent',
		definition: 'Rule 116, Sec. 2 requires consent of both the offended party and the prosecutor, plus court approval.'
	},
	{
		id: 'crimpro-search-incident',
		category: 'Criminal Procedure',
		term: 'INCIDENT TO ARREST',
		prompt: 'Warrantless search of a suspect and immediate reach after a lawful arrest',
		definition: 'Rule 126, Sec. 13: a valid arrest must precede the search — the process cannot be reversed.'
	},
	{
		id: 'crimpro-plain-view',
		category: 'Criminal Procedure',
		term: 'PLAIN VIEW DOCTRINE',
		prompt: 'Warrantless seizure of contraband inadvertently spotted in open sight',
		definition: 'Requires prior valid intrusion, inadvertent discovery, and immediate apparency without further search.'
	},
	{
		id: 'crimpro-stop-and-frisk',
		category: 'Criminal Procedure',
		term: 'STOP AND FRISK',
		prompt: 'A brief protective pat-down for weapons based on suspicious conduct',
		definition: 'Terry search requires more than a hunch, grounded on specific observable facts and officer experience.'
	},

	// =========================================================================
	// 5. STATCON & LEGAL MAXIMS (Chaser: Dean Stoney) — 16 terms
	// =========================================================================
	{
		id: 'statcon-verba-legis',
		category: 'StatCon & Legal Maxims',
		term: 'VERBA LEGIS',
		prompt: 'When the words of the law are clear, apply them literally',
		definition: 'Index animi sermo — where the law speaks in clear and categorical language, there is no room for interpretation.'
	},
	{
		id: 'statcon-ratio-legis',
		category: 'StatCon & Legal Maxims',
		term: 'RATIO LEGIS',
		prompt: 'Interpret an ambiguous statute according to its spirit and purpose',
		definition: 'Ratio legis est anima — the reason of the law is its soul and prevails over a literal reading that defeats it.'
	},
	{
		id: 'statcon-ejusdem-generis',
		category: 'StatCon & Legal Maxims',
		term: 'EJUSDEM GENERIS',
		prompt: 'General words following specific ones cover only the same class',
		definition: 'Literally "of the same kind" — confines catch-all words to items akin to the preceding enumeration.'
	},
	{
		id: 'statcon-expressio-unius',
		category: 'StatCon & Legal Maxims',
		term: 'EXPRESSIO UNIUS',
		prompt: 'The express mention of one thing implies the exclusion of others',
		definition: 'Expressio unius est exclusio alterius — whatever is omitted from an enumeration is deemed excluded.'
	},
	{
		id: 'statcon-noscitur-a-sociis',
		category: 'StatCon & Legal Maxims',
		term: 'NOSCITUR A SOCIIS',
		prompt: 'An unclear word is understood by the company of words around it',
		definition: 'A word is known by the company it keeps within the statutory provision.'
	},
	{
		id: 'statcon-casus-omissus',
		category: 'StatCon & Legal Maxims',
		term: 'CASUS OMISSUS',
		prompt: 'An item omitted from a statute is deemed intentionally excluded',
		definition: 'Casus omissus pro omisso habendus est — courts cannot supply legislative omissions.'
	},
	{
		id: 'statcon-reddendo-singula',
		category: 'StatCon & Legal Maxims',
		term: 'REDDENDO SINGULA',
		prompt: 'Refer each statutory phrase to its proper corresponding antecedent',
		definition: 'Reddendo singula singulis — rendering each to each so parallel terms pair sensibly.'
	},
	{
		id: 'statcon-stare-decisis',
		category: 'StatCon & Legal Maxims',
		term: 'STARE DECISIS',
		prompt: 'Let the decision stand and follow settled judicial precedents',
		definition: 'Stare decisis et non quieta movere ensures stability, certainty, and equal treatment in law.'
	},
	{
		id: 'statcon-res-judicata',
		category: 'StatCon & Legal Maxims',
		term: 'RES JUDICATA',
		prompt: 'A final judgment on the merits bars a second lawsuit',
		definition: 'A matter adjudged; bars relitigation of the same cause of action or conclusively settled issue.'
	},
	{
		id: 'statcon-ignorantia-legis',
		category: 'StatCon & Legal Maxims',
		term: 'IGNORANTIA LEGIS',
		prompt: 'Ignorance of the law excuses no one from compliance',
		definition: 'Ignorantia legis non excusat (Art. 3, Civil Code) — conclusive presumption of knowledge after publication.'
	},
	{
		id: 'statcon-dura-lex',
		category: 'StatCon & Legal Maxims',
		term: 'DURA LEX',
		prompt: 'The law may be harsh, but it is the law',
		definition: 'Dura lex sed lex — judges are sworn to apply clear statutes as written.'
	},
	{
		id: 'statcon-in-dubio-pro-reo',
		category: 'StatCon & Legal Maxims',
		term: 'PRO REO RULE',
		prompt: 'When in doubt, criminal laws are construed in favor of the accused',
		definition: 'In dubio pro reo — penal laws are strictly construed against the State and for the accused.'
	},
	{
		id: 'statcon-nullum-crimen',
		category: 'StatCon & Legal Maxims',
		term: 'NULLUM CRIMEN',
		prompt: 'There is no crime when there is no law punishing it',
		definition: 'Nullum crimen, nulla poena sine lege — criminal liability is purely statutory in the Philippines.'
	},
	{
		id: 'statcon-ultra-vires',
		category: 'StatCon & Legal Maxims',
		term: 'ULTRA VIRES',
		prompt: 'An official or corporate act performed beyond the powers given by law',
		definition: 'Literally "beyond the powers" — acts exceeding statutory or corporate authority are void or unenforceable.'
	},
	{
		id: 'statcon-ratio-decidendi',
		category: 'StatCon & Legal Maxims',
		term: 'RATIO DECIDENDI',
		prompt: 'The core legal reason behind a court decision that sets precedent',
		definition: 'Distinguished from obiter dictum, an incidental remark not necessary to decide the case.'
	},
	{
		id: 'statcon-ubi-lex',
		category: 'StatCon & Legal Maxims',
		term: 'UBI LEX RULE',
		prompt: 'Where the law does not distinguish, neither should we',
		definition: 'Ubi lex non distinguit nec nos distinguere debemus — general words apply generally.'
	}
];

export const ARCADE_TERMS: ArcadeTerm[] = [
	...SECOND_SEM_ARCADE_TERMS.map((t) => ({ ...t, semester: t.semester ?? ('2nd-sem' as const) })),
	...FIRST_SEM_ARCADE_TERMS.map((t) => ({ ...t, semester: t.semester ?? ('1st-sem' as const) }))
];

/**
 * Resolves the active semester's arcade terms via `getEffectiveSemesterContent`,
 * prioritizing `ACTIVE_SEMESTER` ('2nd-sem') and falling back to '1st-sem' while empty.
 */
export function getEffectiveArcadeTerms(
	preferred: SemesterId = ACTIVE_SEMESTER
): EffectiveSemesterResult<ArcadeTerm> {
	return getEffectiveSemesterContent(ARCADE_TERMS, (t) => t.semester, preferred);
}

/**
 * Resolves the active semester's arcade boss roster via `getEffectiveSemesterContent`.
 */
export function getEffectiveArcadeBosses(
	preferred: SemesterId = ACTIVE_SEMESTER
): EffectiveSemesterResult<BossProfile> {
	return getEffectiveSemesterContent(Object.values(BOSS_BY_CATEGORY), (b) => b.semester, preferred);
}

/** In-place Fisher-Yates shuffle. */
export function shuffleArray<T>(items: T[]): T[] {
	for (let i = items.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		[items[i], items[j]] = [items[j], items[i]];
	}
	return items;
}

/**
 * Builds a randomized wave of 1–3 unique same-category trap answers + 1 right answer.
 * Weighted trap count: 30% one trap, 45% two traps, 25% three traps.
 * Shuffled via Fisher-Yates so the right answer has an equal chance of any slot (1st–4th).
 */
export function buildRandomizedWave(
	target: ArcadeTerm
): { term: ArcadeTerm; isTarget: boolean }[] {
	const roll = Math.random();
	const trapCount = roll < 0.3 ? 1 : roll < 0.75 ? 2 : 3;
	const traps = getDistractorsForTerm(target, trapCount);
	const wave = [
		...traps.map((t) => ({ term: t, isTarget: false })),
		{ term: target, isTarget: true }
	];
	return shuffleArray(wave);
}

export function getTermsForPack(
	pack: ArcadePack,
	preferred: SemesterId = ACTIVE_SEMESTER
): ArcadeTerm[] {
	const activeTerms = getEffectiveArcadeTerms(preferred).items;
	if (pack === 'All (Chaos Mix)') return activeTerms;
	return activeTerms.filter((t) => t.category === pack);
}

/** Picks `count` unique random distractors from the same subject category as `target`. */
export function getDistractorsForTerm(target: ArcadeTerm, count: number): ArcadeTerm[] {
	const activeTerms = getEffectiveArcadeTerms().items;
	const seenTerms = new Set<string>([target.term]);
	const pool: ArcadeTerm[] = [];
	const collectFrom = (source: readonly ArcadeTerm[]) => {
		for (const candidate of source) {
			if (
				candidate.category === target.category &&
				candidate.id !== target.id &&
				!seenTerms.has(candidate.term)
			) {
				seenTerms.add(candidate.term);
				pool.push(candidate);
			}
		}
	};
	collectFrom(activeTerms);
	if (pool.length < count) {
		collectFrom(ARCADE_TERMS);
	}
	return shuffleArray(pool).slice(0, count);
}
