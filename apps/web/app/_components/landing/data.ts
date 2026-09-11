/**
 * Landing-page content for the Variorum world.
 *
 * The hero "collation" and its three witness documents are ILLUSTRATIVE and
 * SYNTHETIC — a plausible research question worked through TryDocChat, not a
 * real answer about a real basin. Everything else on the page (formats, plan
 * facts, the mechanism description) is true product information.
 */

export type LemmaId = 'share' | 'decade' | 'gap';

export interface Witness {
  siglum: string;
  title: string;
  kind: string;
  page: number;
  /** Lines of the source passage; the one flagged `cite` is what a lemma keys to. */
  lines: { text: string; cite?: LemmaId }[];
}

/** The implied question the visitor sees already answered. */
export const HERO_QUESTION =
  'How much of the basin’s recharge now comes from managed aquifer recharge?';

/** The collated reading. Segments marked with a `lemma` are keyed to the apparatus. */
export const HERO_READING: { text: string; lemma?: LemmaId }[] = [
  { text: 'Managed aquifer recharge now supplies ' },
  { text: 'roughly a third of the basin’s replenishment', lemma: 'share' },
  { text: ', up from ' },
  { text: 'almost nothing a decade ago', lemma: 'decade' },
  { text: ' — though the two published figures ' },
  { text: 'disagree by about eight points', lemma: 'gap' },
  { text: '.' },
];

export interface ApparatusEntry {
  id: LemmaId;
  lemma: string;
  readings: { text: string; siglum: string | null; page: number | null }[];
  /** Set when the clause has no supporting witness — drawn absence. */
  unsupported?: { note: string };
}

export const APPARATUS: ApparatusEntry[] = [
  {
    id: 'share',
    lemma: 'roughly a third of the basin’s replenishment',
    readings: [
      { text: '31% of total recharge, 2019–2023 mean', siglum: 'A', page: 14 },
      { text: '39%, including in-lieu deliveries', siglum: 'C', page: 31 },
    ],
  },
  {
    id: 'decade',
    lemma: 'almost nothing a decade ago',
    readings: [{ text: '“negligible prior to 2014”', siglum: 'B', page: 8 }],
  },
  {
    id: 'gap',
    lemma: 'disagree by about eight points',
    readings: [],
    unsupported: { note: 'TryDocChat’s own arithmetic from A and C' },
  },
];

export const WITNESSES: Witness[] = [
  {
    siglum: 'A',
    title: 'Groundwater Recharge in Semi-Arid Basins',
    kind: 'Journal article',
    page: 14,
    lines: [
      { text: 'Across the 2019–2023 water years, managed recharge' },
      { text: 'averaged 31% of total basin recharge, with the', cite: 'share' },
      { text: 'balance from natural mountain-front infiltration.' },
    ],
  },
  {
    siglum: 'B',
    title: 'Regional Water Authority — 2024 Operations Report',
    kind: 'Annual report',
    page: 8,
    lines: [
      { text: 'Dedicated recharge basins came online in 2014.' },
      { text: 'Contributions were negligible prior to 2014 and', cite: 'decade' },
      { text: 'have grown each year since commissioning.' },
    ],
  },
  {
    siglum: 'C',
    title: 'Basin Management Plan — Appendix D',
    kind: 'Planning filing',
    page: 31,
    lines: [
      { text: 'Counting in-lieu deliveries alongside direct' },
      { text: 'recharge, the managed share reaches 39% of the', cite: 'share' },
      { text: 'sustainable yield for the current planning cycle.' },
    ],
  },
];

export const STEPS: { lemma: string; gloss: string }[] = [
  {
    lemma: 'Assemble the witnesses.',
    gloss:
      'Upload PDFs, Word files, slide decks, or a handful at once. Each document becomes a witness with its own siglum, carried everywhere it is cited.',
  },
  {
    lemma: 'State the lemma.',
    gloss:
      'Ask in plain English. Your question is the reading you want collated from whichever documents actually address it.',
  },
  {
    lemma: 'Read the apparatus.',
    gloss:
      'The AI’s answer streams in with every clause keyed to the page it came from — and marked plainly when nothing in your documents supports it.',
  },
];

export const FORMATS: { siglum: string; label: string; note: string }[] = [
  { siglum: 'Pdf', label: 'PDF', note: 'scanned pages and diagrams read via vision' },
  { siglum: 'Doc', label: 'Word', note: '.docx, styles and tables preserved' },
  { siglum: 'Ppt', label: 'PowerPoint', note: 'per-slide text and speaker notes' },
  { siglum: 'Md', label: 'Markdown', note: 'headings kept as structure' },
  { siglum: 'Htm', label: 'HTML', note: 'boilerplate stripped, prose kept' },
  { siglum: 'Csv', label: 'CSV', note: 'rows read as records' },
];

export interface PlanReading {
  name: string;
  price: string;
  cadence: string;
  lines: string[];
  cta: { label: string; href: string };
  lead?: boolean;
}

/** Display facts mirror app/pricing — Stripe holds the billed amounts. */
export const PLAN_READINGS: PlanReading[] = [
  {
    name: 'Free',
    price: '$0',
    cadence: 'forever',
    lines: ['5 documents', '50 messages a month', 'Every format, every citation'],
    cta: { label: 'Get started free', href: '/sign-up' },
  },
  {
    name: 'Pro',
    price: '$18.99',
    cadence: 'per month',
    lines: ['200 documents', '10 GB of storage', '2,000 messages a month'],
    cta: { label: 'See full pricing', href: '/pricing' },
    lead: true,
  },
];
