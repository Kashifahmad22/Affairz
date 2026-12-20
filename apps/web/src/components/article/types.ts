export type PracticeQuestion = { id: string; format: string; questionEn: string; options: { label: string; textEn: string }[] };
export type Mapping = { relevanceNote?: string; pyqQuestion: { id: string; questionEn: string; paper: { year: number; paperName: string } } };
export type Detail = { id?: string; publishedAt?: string; headlineEn: string; headlineHi?: string; summaryEn: string; summaryHi?: string; contentEn: string; contentHi?: string; importantFacts?: string[]; sourceName: string; sourceUrl?: string; originalUrl?: string | null; fullText?: string | null; source?: { id: string; name: string; displayPolicy: string } | null; practiceQuestions?: PracticeQuestion[]; caType?: string | null; likelyFormats?: string[]; mappings: Mapping[] };
export type Language = 'en' | 'hi';
