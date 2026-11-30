import type { McqQuestion, ModuleTopic } from '$lib/types';

export const constiFinalsExamTopic: ModuleTopic = {
	id: 'finals_exam',
	name: 'FINALS EXAM',
	eyebrow: 'FINALS EXAM · 27 ITEMS (PART 1 & PART 2)',
	desc: 'Complete 27-item Constitutional Law I Finals Exam — Part 1 (12 actual questions that went up in the finals) and Part 2 (15 generated questions similar based on them).'
};

export const constiFinalsActualTopic: ModuleTopic = {
	id: 'finals_actual',
	name: 'Actual Finals Questions (Part 1)',
	eyebrow: 'FINALS EXAM · PART 1 · 12 ITEMS',
	desc: 'Actual questions that went up in the Constitutional Law I Finals Exam (Q1–Q12).'
};

export const constiFinalsSimilarTopic: ModuleTopic = {
	id: 'finals_similar',
	name: 'Similar Generated Questions (Part 2)',
	eyebrow: 'FINALS EXAM · PART 2 · 15 ITEMS',
	desc: 'Generated questions similar based on the actual Constitutional Law I Finals Exam questions (Q13–Q27).'
};

export const constiFinalsExamWatchFor = `<strong>Watch for: transitory dates, convening vs. organizing, and accountability traps (Q1–Q27).</strong>
<ul>
  <li><strong>Part 1 — Actual Finals Questions (Q1–Q12):</strong> Ratification takes effect on plebiscite day — <strong>February 2, 1987</strong> (<em>De Leon v. Esguerra</em>), immediately ending Freedom Constitution OIC replacement power; May 11, 1987 was election day only, whereas Congress convened on <strong>July 27, 1987</strong>, ending President Aquino's Art. XVIII, Sec. 6 lawmaking power upon <em>convening</em> (not organizing), leaving July 25–26, 1987 EOs valid; <em>Lawyers League v. Aquino</em> settled the revolutionary government as <em>de jure</em>; <em>Lim v. Pacquing</em> upheld EO 169 repealing PD 771; Sandiganbayan is a statutory court, not constitutional; Ombudsman has independent prosecutorial authority unbound by DOJ DC No. 015 (2024).</li>
  <li><strong>Part 2 — Similar Generated Questions (Q13–Q27):</strong> Senate President presides in all impeachment trials except when the President is on trial (Chief Justice presides but <strong>never votes</strong>); Art. XI, Sec. 15 imprescriptibility covers <em>civil recovery</em> only (criminal Plunder still prescribes in 20 years); one-year bar triggers upon filing + referral (<em>Francisco</em>); resignation does not moot perpetual disqualification; SC prior administrative referral is required before Ombudsman investigates a judge (<em>Maceda</em>, <em>Caoibes</em>); Sandiganbayan tries private co-conspirators jointly; Ombudsman preventive suspension max is <strong>6 months</strong>; Con-Con plebiscite submission needs a <strong>majority</strong> vote; People's Initiative needs <strong>12%</strong> nationwide (3% per district) and not oftener than once every <strong>5 years</strong>; Single Submission Rule (<em>Tolentino</em>); 1987 Senators served <strong>5 years</strong>; suffrage belongs to both natural-born and naturalized citizens.</li>
</ul>`;

export const constiFinalsActualWatchFor = `<strong>Part 1 — Actual Questions That Went Up in the Finals (Q1–Q12).</strong>
<ul>
  <li><strong>Key Dates:</strong> Feb. 2, 1987 (ratification &amp; effectivity under <em>De Leon v. Esguerra</em>, ending Freedom Constitution OIC power); Feb. 11, 1987 (proclamation only — OIC appointment on this date is void); May 11, 1987 (election day only); July 25, 1987 (EOs still valid statutes); July 27, 1987 (First Congress physically <em>convened</em>, terminating Art. XVIII, Sec. 6 legislative power).</li>
  <li><strong>Accountability &amp; Courts:</strong> Sandiganbayan is statutory (only SC is created directly by the Constitution); Ombudsman has direct constitutional/statutory criminal prosecution authority (Art. XI, Sec. 13(1); R.A. 6770; <em>Zaldivar</em>) and is independent of DOJ Circular No. 015, Series of 2024.</li>
</ul>`;

export const constiFinalsSimilarWatchFor = `<strong>Part 2 — Similar Generated Questions Based on the Actual Finals (Q13–Q27).</strong>
<ul>
  <li><strong>Impeachment &amp; Ombudsman (Art. XI):</strong> Senate President presides when the CJ is on trial; CJ has no casting vote when presiding over the President's trial; Sec. 15 bars prescription only for <em>civil</em> asset recovery, not criminal Plunder (20-year prescription); filing + referral triggers the 1-year bar (<em>Francisco</em>); resignation does not divest Senate jurisdiction over perpetual disqualification; prior SC referral required for judges (<em>Maceda</em>, <em>Caoibes</em>); private co-conspirators tried jointly at Sandiganbayan; max 6-month preventive suspension without pay (Sec. 24, R.A. 6770).</li>
  <li><strong>Amendments, Transitory &amp; Suffrage (Arts. V, XVII &amp; XVIII):</strong> Con-Con question to electorate needs simple majority; People's Initiative needs 12% nationwide (3% per district), max once every 5 years; Single Submission Rule (<em>Tolentino</em>); 1987 Senators served 5-year terms; July 26, 1987 EO valid; naturalized citizens enjoy suffrage under Art. V, Sec. 1.</li>
</ul>`;

const PART1_TOPIC = 'FINALS EXAM — Part 1: Actual Finals Questions';
const PART2_TOPIC = 'FINALS EXAM — Part 2: Similar Generated Questions';

export const constiFinalsExamMcqs: McqQuestion[] = [
	// =========================================================================
	// PART 1: ACTUAL QUESTIONS THAT WENT UP IN THE FINALS (Q1–Q12)
	// =========================================================================
	{
		id: 'consti1:finals_exam:1',
		topicId: 'finals_actual',
		topic: PART1_TOPIC,
		tag: 'effects',
		question:
			'Does an amendment to the Constitution (not a revision) take effect immediately upon its approval or proposal by Congress?',
		options: ['True', 'False'],
		optionExplanations: [
			'Incorrect — congressional proposal or approval is merely an inchoate step and does not make an amendment effective.',
			'Correct — under Article XVII, Section 4, any amendment or revision takes effect only upon ratification by a majority of the votes cast in a plebiscite.'
		],
		correctIndex: 1,
		key: 'False',
		explanation:
			'False. Proposal is merely an inchoate step. Under Article XVII, Section 4 of the 1987 Constitution, any amendment or revision takes effect only upon ratification by a majority of the votes cast in a plebiscite.',
		legalBasis:
			'Article XVII, Section 4, 1987 Constitution; Isagani Cruz, Philippine Political Law, Chapter 18; Joaquin Bernas, The 1987 Constitution of the Republic of the Philippines: A Reviewer-Primer'
	},
	{
		id: 'consti1:finals_exam:2',
		topicId: 'finals_actual',
		topic: PART1_TOPIC,
		tag: 'exceptions',
		question:
			'Article XVIII, Section 6 of the 1987 Constitution provides: "The incumbent President shall continue to exercise legislative powers until the first Congress is convened." Does this provision violate the constitutional doctrine of separation of powers?',
		options: ['Yes', 'No'],
		optionExplanations: [
			'Incorrect — an express transitory provision in the Constitution itself cannot be struck down as violating the general doctrine of separation of powers.',
			'Correct — separation of powers cannot override an express transitory exception created by the Constitution itself to prevent a governmental vacuum.'
		],
		correctIndex: 1,
		key: 'No',
		explanation:
			'No. Separation of powers cannot override an express transitory exception created by the Constitution itself to prevent a governmental vacuum while the First Congress had not yet convened.',
		legalBasis:
			'Article XVIII, Section 6, 1987 Constitution; Joaquin Bernas, The 1987 Constitution of the Republic of the Philippines: A Reviewer-Primer'
	},
	{
		id: 'consti1:finals_exam:3',
		topicId: 'finals_actual',
		topic: PART1_TOPIC,
		tag: 'memorization',
		question:
			'Article XVIII, Section 1 of the 1987 Constitution provides: "The first elections of Members of the Congress under this Constitution shall be held on the second Monday of May, 1987." On the second Monday of May 1987 (May 11, 1987), what happened to the First Congress? The election was for Congress to:',
		options: ['To convene', 'To organize', 'All of the above', 'None of the above'],
		optionExplanations: [
			'Incorrect — Congress did not convene on May 11, 1987; it officially convened on July 27, 1987.',
			'Incorrect — Congress organized only after it convened on July 27, 1987, not on election day.',
			'Incorrect — neither convening nor organizing occurred on May 11, 1987.',
			'Correct — May 11, 1987 was strictly election day; Congress officially convened on July 27, 1987, and organized only after convening.'
		],
		correctIndex: 3,
		key: 'None of the above',
		explanation:
			'None of the above. May 11, 1987 was strictly election day. Congress officially convened on July 27, 1987, and organized only after convening.',
		legalBasis:
			'Article XVIII, Section 1, in relation to Article VI, Section 15 and Article XVIII, Section 6, 1987 Constitution'
	},
	{
		id: 'consti1:finals_exam:4',
		topicId: 'finals_actual',
		topic: PART1_TOPIC,
		tag: 'jurisprudence',
		question:
			'Article XVIII, Section 6 of the 1987 Constitution provides: "The incumbent President shall continue to exercise legislative powers until the first Congress is convened." How did the Supreme Court interpret the constitutional trigger that ended President Aquino\'s legislative powers on July 27, 1987?',
		options: ['To convene', 'To organize', 'Both (a) and (b)', 'None of the above'],
		optionExplanations: [
			'Correct — lawmaking powers ended the exact moment the First Congress physically convened on July 27, 1987, regardless of internal organization.',
			'Incorrect — completion of internal organization was not required to terminate the President’s transitory legislative authority.',
			'Incorrect — only the act of convening triggered the termination of legislative power, not organization.',
			'Incorrect — option (a) ("To convene") is the exact constitutional trigger.'
		],
		correctIndex: 0,
		key: 'To convene',
		explanation:
			'To convene. Lawmaking powers ended the moment Congress physically convened on July 27, 1987, regardless of when it completed internal organization.',
		legalBasis: 'Article XVIII, Section 6, 1987 Constitution; Isagani Cruz, Philippine Political Law, Chapter 18'
	},
	{
		id: 'consti1:finals_exam:5',
		topicId: 'finals_actual',
		topic: PART1_TOPIC,
		tag: 'jurisprudence',
		question:
			'On what exact date was the 1987 Constitution ratified and deemed effective under De Leon v. Esguerra?',
		options: ['February 2, 1987', 'February 11, 1987', 'February 25, 1987', 'None of the above'],
		optionExplanations: [
			'Correct — under De Leon v. Esguerra, the 1987 Constitution took effect on February 2, 1987, the day of the plebiscite.',
			'Incorrect — February 11, 1987 was the date of Proclamation No. 58 certifying ratification, not the date of effectivity.',
			'Incorrect — February 25, 1987 was the first anniversary of the 1986 EDSA Revolution, not the ratification date.',
			'Incorrect — February 2, 1987 is the exact controlling date under De Leon v. Esguerra.'
		],
		correctIndex: 0,
		key: 'February 2, 1987',
		explanation:
			'February 2, 1987. Under De Leon v. Esguerra (153 SCRA 602, 1987) and Article XVIII, Section 27, the Constitution took effect on the day of the plebiscite, not on the date of certification or proclamation.',
		legalBasis: 'De Leon v. Esguerra (153 SCRA 602, 1987); Article XVIII, Section 27, 1987 Constitution'
	},
	{
		id: 'consti1:finals_exam:6',
		topicId: 'finals_actual',
		topic: PART1_TOPIC,
		tag: 'jurisprudence',
		question:
			'If Governor P appointed Mayor M as an Officer-in-Charge (OIC) on February 11, 1987 under the Provisional (Freedom) Constitution, on what ground(s) is the appointment unconstitutional and invalid?',
		options: [
			'The 1987 Constitution was already ratified and took effect on February 2, 1987.',
			'Expiration of Provisional OIC Replacement Power.',
			'All of the above',
			'None of the above'
		],
		optionExplanations: [
			'Partially true, but incomplete — this ground operates together with the expiration of provisional OIC replacement power.',
			'Partially true, but incomplete — the expiration resulted precisely from the 1987 Constitution taking effect on February 2, 1987.',
			'Correct — ratification on February 2, 1987 immediately superseded the Freedom Constitution and terminated the provisional executive power to replace elective local officials with OICs.',
			'Incorrect — both listed grounds render the February 11, 1987 OIC appointment invalid.'
		],
		correctIndex: 2,
		key: 'All of the above',
		explanation:
			'All of the above. Ratification on February 2, 1987 immediately superseded the Freedom Constitution and terminated the provisional executive power to replace elective local officials with OICs.',
		legalBasis:
			'De Leon v. Esguerra (153 SCRA 602, 1987); Article XVIII, Section 8 and Section 27, 1987 Constitution'
	},
	{
		id: 'consti1:finals_exam:7',
		topicId: 'finals_actual',
		topic: PART1_TOPIC,
		tag: 'jurisprudence',
		question:
			'Article XVIII, Section 5 of the 1987 Constitution provides: "The six-year term of the incumbent President and Vice-President elected in the February 7, 1986 election is, for purposes of synchronization of elections, hereby extended to noon of June 30, 1992." Prior to the ratification of the 1987 Constitution, which landmark Supreme Court case settled that this revolutionary government was a legitimate de jure government?',
		options: [
			'Javellana v. Executive Secretary',
			'Lawyers League for a Better Philippines v. Aquino',
			'Estrada v. Desierto',
			'None of the above'
		],
		optionExplanations: [
			'Incorrect — Javellana v. Executive Secretary (1973) dealt with the ratification of the 1973 Constitution.',
			'Correct — Lawyers League for a Better Philippines v. Aquino (G.R. No. 73748, May 22, 1986) held that the revolutionary Aquino government was legitimate and de jure.',
			'Incorrect — Estrada v. Desierto (2001) dealt with the constructive resignation of President Estrada and the legitimacy of the Arroyo succession.',
			'Incorrect — Lawyers League for a Better Philippines v. Aquino directly settled this issue.'
		],
		correctIndex: 1,
		key: 'Lawyers League for a Better Philippines v. Aquino',
		explanation:
			'Lawyers League for a Better Philippines v. Aquino. In G.R. No. 73748 (May 22, 1986), the Supreme Court held that the revolutionary Aquino government was legitimate and de jure.',
		legalBasis: 'Lawyers League for a Better Philippines v. Aquino (G.R. No. 73748, May 22, 1986)'
	},
	{
		id: 'consti1:finals_exam:8',
		topicId: 'finals_actual',
		topic: PART1_TOPIC,
		tag: 'jurisprudence',
		question:
			'Which 1995 Supreme Court decision applied Article XVIII, Section 6 to uphold President Corazon C. Aquino\'s Executive Order No. 169 repealing a Marcos-era Presidential Decree (P.D. No. 771) that granted a jai-alai franchise?',
		options: ['Lim v. Pacquing', 'Demetria v. Alba', 'Basco v. PAGCOR', 'None of the above'],
		optionExplanations: [
			'Correct — Lim v. Pacquing (240 SCRA 649, 1995) applied Article XVIII, Section 6 to uphold E.O. No. 169 repealing P.D. No. 771.',
			'Incorrect — Demetria v. Alba (1987) invalidated P.D. No. 1177 on indiscriminate transfer of budget funds.',
			'Incorrect — Basco v. PAGCOR (1991) upheld P.D. No. 1869 creating PAGCOR against local government taxation challenges.',
			'Incorrect — Lim v. Pacquing is the exact 1995 ruling.'
		],
		correctIndex: 0,
		key: 'Lim v. Pacquing',
		explanation:
			'Lim v. Pacquing (240 SCRA 649, 1995). Under Article XVIII, Section 6, the President held full legislative authority, including the power to repeal prior decrees and legislative franchises, until Congress convened.',
		legalBasis: 'Lim v. Pacquing (240 SCRA 649, 1995); Article XVIII, Section 6, 1987 Constitution'
	},
	{
		id: 'consti1:finals_exam:9',
		topicId: 'finals_actual',
		topic: PART1_TOPIC,
		tag: 'memorization',
		question:
			'Article XI, Section 4 of the 1987 Constitution provides: "The present anti-graft court known as the Sandiganbayan shall continue to function and exercise its jurisdiction as now or hereafter may be provided by law." Based on this, is the Sandiganbayan a constitutional court created directly by the Constitution?',
		options: ['True', 'False'],
		optionExplanations: [
			'Incorrect — the Sandiganbayan is a constitutionally mandated statutory court, not created directly by the Constitution.',
			'Correct — the Sandiganbayan was created by decree/statute pursuant to a constitutional mandate; the Supreme Court is the only constitutional court created directly by the Constitution.'
		],
		correctIndex: 1,
		key: 'False',
		explanation:
			'False. The Sandiganbayan is a statutory court created by decree/statute pursuant to a constitutional mandate; the Supreme Court is the only constitutional court created directly by the Constitution.',
		legalBasis:
			'Article XI, Section 4, in relation to Article VIII, Section 1, 1987 Constitution; Isagani Cruz, Philippine Political Law, Chapter 17'
	},
	{
		id: 'consti1:finals_exam:10',
		topicId: 'finals_actual',
		topic: PART1_TOPIC,
		tag: 'effects',
		question:
			'Article XI, Section 12 of the 1987 Constitution designates the Ombudsman as the "protector of the people" and Section 13(1) authorizes it to investigate illegal acts of public officials. Based on this, does the Office of the Ombudsman possess direct constitutional and statutory authority to prosecute criminal cases before the courts?',
		options: ['Yes', 'No'],
		optionExplanations: [
			'Correct — the Ombudsman has primary jurisdiction to investigate and prosecute criminal offenses committed by public officers.',
			'Incorrect — the Ombudsman’s authority is not limited to mere investigation; it holds direct constitutional and statutory authority to prosecute.'
		],
		correctIndex: 0,
		key: 'Yes',
		explanation:
			'Yes. Under Article XI, Section 13(1) of the 1987 Constitution, Section 15 of R.A. No. 6770, and Zaldivar v. Sandiganbayan (160 SCRA 843, 1988), the Ombudsman has primary jurisdiction to investigate and prosecute criminal offenses committed by public officers.',
		legalBasis:
			'Article XI, Section 13(1), 1987 Constitution; Section 15, R.A. No. 6770; Zaldivar v. Sandiganbayan (160 SCRA 843, 1988)'
	},
	{
		id: 'consti1:finals_exam:11',
		topicId: 'finals_actual',
		topic: PART1_TOPIC,
		tag: 'exceptions',
		question:
			'The Department of Justice issued Department Circular No. 015, Series of 2024, prescribing guidelines and standards for preliminary investigations conducted by public prosecutors. Is the Office of the Ombudsman\'s independent authority to investigate and prosecute criminal cases subject to or restricted by this Department of Justice circular?',
		options: ['Yes', 'No'],
		optionExplanations: [
			'Incorrect — DOJ circulars govern prosecutors under the executive Department of Justice and cannot bind or restrict the independent Office of the Ombudsman.',
			'Correct — the Ombudsman is an independent constitutional body endowed with fiscal autonomy and operational independence, not subject to executive control or DOJ circulars.'
		],
		correctIndex: 1,
		key: 'No',
		explanation:
			'No. The Ombudsman is an independent constitutional body endowed with fiscal autonomy and operational independence, not subject to executive control or DOJ circulars.',
		legalBasis:
			'Article XI, Section 5, 1987 Constitution; R.A. No. 6770; Isagani Cruz, Philippine Political Law, Chapter 17'
	},
	{
		id: 'consti1:finals_exam:12',
		topicId: 'finals_actual',
		topic: PART1_TOPIC,
		tag: 'effects',
		question:
			'Did the Executive Orders issued by President Corazon C. Aquino on July 25, 1987 (two days before the First Congress convened) have valid legal effect as statutes under Article XVIII, Section 6?',
		options: ['Yes', 'No'],
		optionExplanations: [
			'Correct — transitory lawmaking authority continued up to July 27, 1987, giving executive orders issued within that window the full force of statutes, subject to publication requirements.',
			'Incorrect — President Aquino retained full legislative power until Congress physically convened on July 27, 1987.'
		],
		correctIndex: 0,
		key: 'Yes',
		explanation:
			'Yes. Transitory lawmaking authority continued up to July 27, 1987, giving executive orders issued within that window the full force of statutes, subject to publication requirements.',
		legalBasis: 'Article XVIII, Section 6, 1987 Constitution; Tañada v. Tuvera (146 SCRA 446, 1986)'
	},

	// =========================================================================
	// PART 2: GENERATED QUESTIONS SIMILAR BASED ON THEM (Q13–Q27)
	// =========================================================================
	{
		id: 'consti1:finals_exam:13',
		topicId: 'finals_similar',
		topic: PART2_TOPIC,
		tag: 'memorization',
		question:
			'Article XI, Section 3(6) of the 1987 Constitution provides: "The Senate shall have the sole power to try and decide all cases of impeachment... When the President of the Philippines is on trial, the Chief Justice of the Supreme Court shall preside..." Based on this, when the Chief Justice of the Supreme Court is on trial in an impeachment proceeding before the Senate, who presides?',
		options: [
			'The Senior Associate Justice of the Supreme Court',
			'The President of the Senate',
			'The Ombudsman',
			'None of the above'
		],
		optionExplanations: [
			'Incorrect — the Senior Associate Justice does not preside over Senate impeachment trials.',
			'Correct — the Chief Justice presides only when the President of the Philippines is on trial; in all other impeachment trials, including that of the Chief Justice himself, the Senate President presides.',
			'Incorrect — the Ombudsman has no role in presiding over impeachment proceedings in the Senate.',
			'Incorrect — the President of the Senate presides.'
		],
		correctIndex: 1,
		key: 'The President of the Senate',
		explanation:
			'The President of the Senate. The Chief Justice presides only when the President of the Philippines is on trial. In all other impeachment proceedings, including the trial of the Chief Justice himself, the Senate President presides.',
		legalBasis: 'Article XI, Section 3(6), 1987 Constitution'
	},
	{
		id: 'consti1:finals_exam:14',
		topicId: 'finals_similar',
		topic: PART2_TOPIC,
		tag: 'exceptions',
		question:
			'Article XI, Section 3(6) of the 1987 Constitution provides: "When the President of the Philippines is on trial, the Chief Justice of the Supreme Court shall preside, but shall not vote." Based on this, when the President of the Philippines is on trial, does the presiding Chief Justice possess a casting vote to break a tie among the Senators?',
		options: ['True', 'False'],
		optionExplanations: [
			'Incorrect — the Chief Justice has no voting power whatsoever in an impeachment trial, not even to break a tie.',
			'Correct — the constitutional text is absolute: the Chief Justice "shall not vote" under any circumstance.'
		],
		correctIndex: 1,
		key: 'False',
		explanation:
			'False. The constitutional text is absolute: the Chief Justice "shall not vote" under any circumstance.',
		legalBasis: 'Article XI, Section 3(6), 1987 Constitution'
	},
	{
		id: 'consti1:finals_exam:15',
		topicId: 'finals_similar',
		topic: PART2_TOPIC,
		tag: 'exceptions',
		question:
			'Article XI, Section 15 of the 1987 Constitution provides: "The right of the State to recover properties unlawfully acquired by public officials or employees, from them or from their nominees or transferees, shall not be barred by prescription, laches, or estoppel." A high public official who acquired ill-gotten wealth through open, recorded commercial transactions is criminally charged with Plunder (punishable by reclusion perpetua) 25 years later. Did the criminal offense of Plunder prescribe?',
		options: ['Yes', 'No'],
		optionExplanations: [
			'Correct — Article XI, Section 15 applies strictly to civil recovery of assets; criminal prosecutions remain subject to statutory prescription (20 years for Plunder).',
			'Incorrect — imprescriptibility under Section 15 does not extend to criminal actions for Plunder, which prescribe in 20 years.'
		],
		correctIndex: 0,
		key: 'Yes',
		explanation:
			'Yes. Article XI, Section 15 applies strictly to civil recovery of assets, which never prescribes. Criminal prosecutions remain subject to statutory prescription (20 years for Plunder).',
		legalBasis:
			'Article XI, Section 15, 1987 Constitution; Republic v. Desierto (438 Phil. 201); Republic v. Cojuangco (G.R. No. 139930, 2012); Section 6, R.A. No. 7080; Article 90, Revised Penal Code'
	},
	{
		id: 'consti1:finals_exam:16',
		topicId: 'finals_similar',
		topic: PART2_TOPIC,
		tag: 'jurisprudence',
		question:
			'Article XI, Section 3(5) of the 1987 Constitution provides: "No impeachment proceeding shall be initiated against the same official more than once within a period of one year." A verified impeachment complaint against the Ombudsman was dismissed on day one by the House Committee on Justice for being insufficient in form. Six months later, another member files a verified complaint based on completely different grounds. Is the second impeachment complaint barred under Article XI, Section 3(5)?',
		options: ['Yes', 'No'],
		optionExplanations: [
			'Correct — under Francisco v. House of Representatives, an impeachment proceeding is legally "initiated" upon filing of a verified complaint and referral to the Committee on Justice, triggering the one-year bar regardless of early dismissal.',
			'Incorrect — early dismissal for insufficiency in form and different grounds do not lift the constitutional one-year bar once an earlier complaint has been filed and referred.'
		],
		correctIndex: 0,
		key: 'Yes',
		explanation:
			'Yes. Under Francisco v. House of Representatives (415 SCRA 44, 2003), an impeachment proceeding is legally "initiated" the moment a verified complaint is filed and referred to the Committee on Justice, triggering the one-year bar regardless of early dismissal.',
		legalBasis:
			'Article XI, Section 3(5), 1987 Constitution; Francisco v. House of Representatives (415 SCRA 44, 2003)'
	},
	{
		id: 'consti1:finals_exam:17',
		topicId: 'finals_similar',
		topic: PART2_TOPIC,
		tag: 'effects',
		question:
			'Article XI, Section 3(7) of the 1987 Constitution provides: "Judgment in cases of impeachment shall not extend further than removal from office and disqualification to hold any office of honor, trust, or profit under the Republic of the Philippines..." If an impeached public official tenders an irrevocable resignation that is accepted during the Senate trial, does the Senate lose jurisdiction to render a verdict of perpetual disqualification?',
		options: ['True', 'False'],
		optionExplanations: [
			'Incorrect — resignation moots only removal from office, not the separate constitutional penalty of perpetual disqualification.',
			'Correct — impeachment penalties include perpetual disqualification to hold public office, which the Senate retains constitutional jurisdiction to decree despite resignation.'
		],
		correctIndex: 1,
		key: 'False',
		explanation:
			'False. Impeachment penalties include perpetual disqualification to hold public office, which the Senate retains constitutional jurisdiction to decree despite resignation.',
		legalBasis: 'Article XI, Section 3(7), 1987 Constitution; Isagani Cruz, Philippine Political Law, Chapter 17'
	},
	{
		id: 'consti1:finals_exam:18',
		topicId: 'finals_similar',
		topic: PART2_TOPIC,
		tag: 'jurisprudence',
		question:
			'Article XI, Section 12 of the 1987 Constitution commands the Ombudsman to act promptly on complaints against any public official. Can the Ombudsman criminally investigate a trial court judge for bribery committed in rendering a judgment without prior administrative referral from the Supreme Court?',
		options: ['Yes', 'No'],
		optionExplanations: [
			'Incorrect — investigating a judge for acts done in an official judicial capacity without prior Supreme Court referral encroaches upon the Court’s exclusive administrative supervision.',
			'Correct — under Article VIII, Section 6, the Supreme Court has exclusive administrative supervision over all courts and personnel; prior administrative determination by the Supreme Court is a mandatory prerequisite.'
		],
		correctIndex: 1,
		key: 'No',
		explanation:
			'No. Under Article VIII, Section 6, the Supreme Court has exclusive administrative supervision over all courts and personnel; prior administrative determination by the Supreme Court is a mandatory prerequisite.',
		legalBasis:
			'Article VIII, Section 6, 1987 Constitution; Maceda v. Vasquez (221 SCRA 464, 1993); Judge Caoibes v. Ombudsman (361 SCRA 395, 2001)'
	},
	{
		id: 'consti1:finals_exam:19',
		topicId: 'finals_similar',
		topic: PART2_TOPIC,
		tag: 'effects',
		question:
			'Presidential Decree No. 1606, as amended by R.A. No. 8249, establishes the jurisdiction of the Sandiganbayan over public officers occupying Salary Grade 27 or higher. Does the Sandiganbayan have jurisdiction to try a private individual charged in conspiracy with a Salary Grade 27 public officer?',
		options: ['True', 'False'],
		optionExplanations: [
			'Correct — private individuals indicted as co-principals, accomplices, or accessories alongside public officials within Sandiganbayan jurisdiction are tried jointly before the Sandiganbayan.',
			'Incorrect — P.D. No. 1606, as amended by R.A. No. 8249, expressly vests the Sandiganbayan with joint jurisdiction over private co-conspirators.'
		],
		correctIndex: 0,
		key: 'True',
		explanation:
			'True. Private individuals indicted as co-principals, accomplices, or accessories alongside public officials within Sandiganbayan jurisdiction are tried jointly before the Sandiganbayan.',
		legalBasis:
			'Section 4, P.D. No. 1606, as amended by R.A. No. 8249; Isagani Cruz, Philippine Political Law, Chapter 17'
	},
	{
		id: 'consti1:finals_exam:20',
		topicId: 'finals_similar',
		topic: PART2_TOPIC,
		tag: 'memorization',
		question:
			'Section 24 of Republic Act No. 6770 (The Ombudsman Act of 1989) authorizes the Ombudsman to preventively suspend any officer or employee under investigation. What is the maximum statutory period of preventive suspension without pay that the Ombudsman may order against a public officer?',
		options: ['30 days', '90 days', '6 months', 'None of the above'],
		optionExplanations: [
			'Incorrect — 30 days is not the statutory maximum under Section 24 of R.A. No. 6770.',
			'Incorrect — 90 days applies under Civil Service rules (and the Sandiganbayan under R.A. 3019), not the Ombudsman’s maximum under R.A. No. 6770.',
			'Correct — under Section 24 of R.A. No. 6770 and Garcia v. Mojica, preventive suspension by the Ombudsman may last up to 6 months without pay.',
			'Incorrect — 6 months is the exact statutory maximum.'
		],
		correctIndex: 2,
		key: '6 months',
		explanation:
			'6 months. Under Section 24 of R.A. No. 6770 and Garcia v. Mojica (314 SCRA 207, 1999), preventive suspension by the Ombudsman may last up to six months without pay.',
		legalBasis: 'Section 24, R.A. No. 6770; Garcia v. Mojica (314 SCRA 207, 1999)'
	},
	{
		id: 'consti1:finals_exam:21',
		topicId: 'finals_similar',
		topic: PART2_TOPIC,
		tag: 'memorization',
		question:
			'Article XVII, Section 3 of the 1987 Constitution provides: "The Congress may, by a vote of two-thirds of all its Members, call a constitutional convention, or by a majority vote of all its Members, submit to the electorate the question of calling such a convention." If Congress fails to muster the 2/3 vote to call a constitutional convention directly, what vote of all its Members is required to submit the question of calling a convention to the electorate in a plebiscite?',
		options: ['1/3 vote', 'Majority vote', '3/4 vote', 'None of the above'],
		optionExplanations: [
			'Incorrect — a 1/3 vote is the House threshold for impeachment, not for submitting a constitutional convention question.',
			'Correct — Congress may submit the question of calling a constitutional convention to the electorate by a majority vote of all its Members.',
			'Incorrect — a 3/4 vote is required when Congress itself directly proposes amendments or revisions as a Constituent Assembly under Section 1(1).',
			'Incorrect — a majority vote of all Members is explicitly prescribed by Article XVII, Section 3.'
		],
		correctIndex: 1,
		key: 'Majority vote',
		explanation:
			'Majority vote. Under Article XVII, Section 3, Congress may submit the question of calling a constitutional convention to the electorate by a simple majority vote of all its Members.',
		legalBasis: 'Article XVII, Section 3, 1987 Constitution'
	},
	{
		id: 'consti1:finals_exam:22',
		topicId: 'finals_similar',
		topic: PART2_TOPIC,
		tag: 'memorization',
		question:
			'Article XVII, Section 2 of the 1987 Constitution provides for amendments directly proposed by the people through initiative upon petition. What percentage of all registered voters nationwide is required to propose a constitutional amendment via People\'s Initiative?',
		options: ['At least 3%', 'At least 10%', 'At least 12%', 'None of the above'],
		optionExplanations: [
			'Incorrect — at least 3% is the per-legislative-district representation requirement, not the nationwide total.',
			'Incorrect — 10% is the statutory threshold for national legislation initiative under R.A. No. 6735, not constitutional amendments.',
			'Correct — amendments via People’s Initiative require at least 12% of all registered voters nationwide, with at least 3% in every legislative district.',
			'Incorrect — at least 12% is expressly required under Article XVII, Section 2.'
		],
		correctIndex: 2,
		key: 'At least 12%',
		explanation:
			'At least 12%. Under Article XVII, Section 2, amendments via initiative require at least 12% of all registered voters nationwide, with at least 3% in every legislative district.',
		legalBasis: 'Article XVII, Section 2, 1987 Constitution'
	},
	{
		id: 'consti1:finals_exam:23',
		topicId: 'finals_similar',
		topic: PART2_TOPIC,
		tag: 'memorization',
		question:
			'Article XVII, Section 2 of the 1987 Constitution provides for constitutional amendments proposed through initiative. Based on this, can an amendment to the Constitution be proposed via People\'s Initiative once every three years?',
		options: ['True', 'False'],
		optionExplanations: [
			'Incorrect — three years violates the constitutional cooling-off period for People’s Initiative.',
			'Correct — Article XVII, Section 2 explicitly prohibits any amendment under People’s Initiative oftener than once every five years.'
		],
		correctIndex: 1,
		key: 'False',
		explanation:
			'False. Article XVII, Section 2 explicitly prohibits any amendment under People\'s Initiative oftener than once every five years.',
		legalBasis: 'Article XVII, Section 2, 1987 Constitution'
	},
	{
		id: 'consti1:finals_exam:24',
		topicId: 'finals_similar',
		topic: PART2_TOPIC,
		tag: 'jurisprudence',
		question:
			'In Tolentino v. Commission on Elections (41 SCRA 702), the Constitutional Convention called an advance plebiscite to submit an amendment lowering the voting age to 18 ahead of the rest of the draft constitution. Did the Supreme Court declare this advance plebiscite unconstitutional under the Single Submission Rule?',
		options: ['Yes', 'No'],
		optionExplanations: [
			'Correct — under Tolentino v. COMELEC, all amendments or revisions must be submitted to the electorate in a single, simultaneous plebiscite.',
			'Incorrect — the Supreme Court struck down the piecemeal advance plebiscite as violating the Single Submission Rule.'
		],
		correctIndex: 0,
		key: 'Yes',
		explanation:
			'Yes. Under Article XVII, Section 4 and Tolentino v. COMELEC (41 SCRA 702, 1971), all amendments or revisions must be submitted to the electorate in a single, simultaneous plebiscite.',
		legalBasis: 'Article XVII, Section 4, 1987 Constitution; Tolentino v. COMELEC (41 SCRA 702, 1971)'
	},
	{
		id: 'consti1:finals_exam:25',
		topicId: 'finals_similar',
		topic: PART2_TOPIC,
		tag: 'memorization',
		question:
			'Article XVIII, Section 2 of the 1987 Constitution provides for the staggered terms of Senators. What was the term of office of the first twenty-four (24) Senators elected during the May 11, 1987 synchronized elections?',
		options: ['3 years', '5 years', '6 years', 'None of the above'],
		optionExplanations: [
			'Incorrect — the 3-year staggered term applied to the bottom 12 Senators elected in May 1992, not the 1987 Senators.',
			'Correct — all 24 Senators elected in May 1987 served an abbreviated 5-year term ending at noon on June 30, 1992.',
			'Incorrect — the regular 6-year term (and staggering of 12 for 6 years and 12 for 3 years) began with the May 1992 elections.',
			'Incorrect — 5 years is the exact transitory term under Article XVIII, Section 2.'
		],
		correctIndex: 1,
		key: '5 years',
		explanation:
			'5 years. All 24 Senators elected in 1987 served an abbreviated 5-year term ending at noon on June 30, 1992. The staggering scheme (12 for 6 years, 12 for 3 years) was first implemented in the May 1992 elections.',
		legalBasis: 'Article XVIII, Section 2, 1987 Constitution'
	},
	{
		id: 'consti1:finals_exam:26',
		topicId: 'finals_similar',
		topic: PART2_TOPIC,
		tag: 'effects',
		question:
			'Article XVIII, Section 6 of the 1987 Constitution provides that the incumbent President continued to exercise legislative powers until the first Congress convened. Did President Corazon C. Aquino possess valid constitutional authority to enact an Executive Order on Sunday, July 26, 1987—the day before Congress convened?',
		options: ['True', 'False'],
		optionExplanations: [
			'Correct — transitory legislative authority remained valid continuously until the exact moment Congress physically convened on July 27, 1987.',
			'Incorrect — being a Sunday or the day before Congress convened did not divest the President of transitory legislative power under Article XVIII, Section 6.'
		],
		correctIndex: 0,
		key: 'True',
		explanation:
			'True. Transitory legislative authority remained valid continuously until the exact moment Congress physically convened on July 27, 1987.',
		legalBasis: 'Article XVIII, Section 6, 1987 Constitution'
	},
	{
		id: 'consti1:finals_exam:27',
		topicId: 'finals_similar',
		topic: PART2_TOPIC,
		tag: 'requisites',
		question:
			'Article V, Section 1 of the 1987 Constitution provides: "Suffrage may be exercised by all citizens of the Philippines not otherwise disqualified by law, who are at least eighteen years of age, and who shall have resided in the Philippines for at least one year..." Based on this provision, are naturalized Filipino citizens disqualified from exercising the right of suffrage?',
		options: ['True', 'False'],
		optionExplanations: [
			'Incorrect — natural-born status is not a qualification for exercising the right of suffrage under Article V, Section 1.',
			'Correct — suffrage is granted to all "citizens of the Philippines," making no distinction between natural-born and naturalized citizens.'
		],
		correctIndex: 1,
		key: 'False',
		explanation:
			'False. Suffrage is granted to all "citizens of the Philippines," making no distinction between natural-born and naturalized citizens.',
		legalBasis: 'Article V, Section 1, 1987 Constitution; Isagani Cruz, Philippine Political Law, Chapter 19'
	}
];
