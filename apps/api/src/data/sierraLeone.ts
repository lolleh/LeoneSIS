/**
 * Reference data for Sierra Leonean schools.
 *
 * SCHOOL_LEVELS is the canonical 6+3+3 structure used by LeoneSIS:
 *   Primary School (PS)      – Class 1 … Class 6
 *   Junior Secondary (JSS)   – JSS 1 … JSS 3
 *   Senior Secondary (SSS)   – SSS 1 … SSS 3
 *
 * SUBJECT_CATALOGUE is a starter list based on the national curriculum and
 * the subjects examined by WAEC (BECE at JSS, WASSCE at SSS). It is a
 * reference catalogue only: schools can add/remove subjects locally, so
 * administrations should confirm the list against the current Ministry of
 * Education curriculum for their school type.
 */

export interface SubjectRef { code: string; name: string; core?: boolean }

export const SCHOOL_LEVELS = [
  {
    value: 'primary',
    short: 'PS',
    label: 'Primary School',
    description: 'Six years, Class 1 to Class 6',
    classes: ['Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6'],
  },
  {
    value: 'jss',
    short: 'JSS',
    label: 'Junior Secondary School',
    description: 'Three years, JSS 1 to JSS 3 · BECE',
    classes: ['JSS 1', 'JSS 2', 'JSS 3'],
  },
  {
    value: 'sss',
    short: 'SSS',
    label: 'Senior Secondary School',
    description: 'Three years, SSS 1 to SSS 3 · WASSCE',
    classes: ['SSS 1', 'SSS 2', 'SSS 3'],
  },
] as const;

export type SchoolLevel = (typeof SCHOOL_LEVELS)[number]['value'];

export const SUBJECT_CATALOGUE: Record<SchoolLevel, SubjectRef[]> = {
  primary: [
    { code: 'ENG', name: 'English Language', core: true },
    { code: 'MTH', name: 'Mathematics', core: true },
    { code: 'PSC', name: 'Primary Science', core: true },
    { code: 'SOS', name: 'Social Studies', core: true },
    { code: 'REL', name: 'Religious & Moral Education', core: true },
    { code: 'CIV', name: 'Civic Education' },
    { code: 'AGR', name: 'Agricultural Science' },
    { code: 'FAT', name: 'Food and Nutrition' },
    { code: 'ART', name: 'Art and Craft' },
    { code: 'MUS', name: 'Music' },
    { code: 'PHE', name: 'Physical & Health Education' },
    { code: 'LNG', name: 'Krio / Local Language' },
    { code: 'ENV', name: 'Environmental Education' },
  ],
  jss: [
    { code: 'ENG', name: 'English Language', core: true },
    { code: 'MTH', name: 'Mathematics', core: true },
    { code: 'SCI', name: 'Integrated Science', core: true },
    { code: 'SOS', name: 'Social Studies', core: true },
    { code: 'REL', name: 'Religious & Moral Education', core: true },
    { code: 'CIV', name: 'Civic Education', core: true },
    { code: 'AGR', name: 'Agricultural Science' },
    { code: 'BUS', name: 'Business Studies' },
    { code: 'FAT', name: 'Food and Nutrition' },
    { code: 'COM', name: 'Computer Science' },
    { code: 'TDW', name: 'Technical Drawing' },
    { code: 'WOD', name: 'Woodwork' },
    { code: 'MET', name: 'Metalwork' },
    { code: 'FNE', name: 'Fine Art' },
    { code: 'MUS', name: 'Music' },
    { code: 'PHE', name: 'Physical & Health Education' },
    { code: 'FRE', name: 'French' },
  ],
  sss: [
    { code: 'ENG', name: 'English Language', core: true },
    { code: 'MTH', name: 'Mathematics', core: true },
    { code: 'CIV', name: 'Civic Education', core: true },
    { code: 'ENT', name: 'Enterprise Education', core: true },
    { code: 'SCI', name: 'Integrated Science', core: true },
    { code: 'BIO', name: 'Biology' },
    { code: 'CHE', name: 'Chemistry' },
    { code: 'PHY', name: 'Physics' },
    { code: 'AMT', name: 'Additional Mathematics' },
    { code: 'AGR', name: 'Agricultural Science' },
    { code: 'FAT', name: 'Food and Nutrition' },
    { code: 'COM', name: 'Computer Science' },
    { code: 'ECO', name: 'Economics' },
    { code: 'GEO', name: 'Geography' },
    { code: 'HIS', name: 'History' },
    { code: 'GOV', name: 'Government' },
    { code: 'LIT', name: 'Literature-in-English' },
    { code: 'ACC', name: 'Accounting' },
    { code: 'CMS', name: 'Commerce' },
    { code: 'FRE', name: 'French' },
    { code: 'FNE', name: 'Fine Art' },
    { code: 'MUS', name: 'Music' },
    { code: 'PHE', name: 'Physical & Health Education' },
    { code: 'QUR', name: 'Islamic Studies' },
    { code: 'BIB', name: 'Christian Religious Studies' },
    { code: 'LNG', name: 'Krio / Local Language' },
  ],
};

/** All catalogue subjects de-duplicated by code, for seeding the subjects table. */
export function allCatalogueSubjects(): SubjectRef[] {
  const byCode = new Map<string, SubjectRef>();
  for (const list of Object.values(SUBJECT_CATALOGUE)) {
    for (const s of list) if (!byCode.has(s.code)) byCode.set(s.code, s);
  }
  return [...byCode.values()];
}

export function levelOfClass(name: string): SchoolLevel | null {
  const n = name.trim().toLowerCase();
  if (/^class\s*[1-6]$/.test(n)) return 'primary';
  if (/^jss\s*[1-3]$/.test(n)) return 'jss';
  if (/^sss\s*[1-3]$/.test(n)) return 'sss';
  return null;
}
