/** Plain-language names for the AI-assisted tags, shown to students. */
export const formatLabels: Record<string, { name: string; hint: string }> = {
  SINGLE_CORRECT: { name: 'Single question', hint: 'A direct question with one correct option.' },
  MULTIPLE_STATEMENTS: { name: 'Statement-wise', hint: 'Several statements; pick which are correct ("1 and 3 only").' },
  MATCH_FOLLOWING: { name: 'Match the following', hint: 'Match items in List I with List II.' },
  ASSERTION_REASON: { name: 'Assertion and reason', hint: 'Judge an assertion and whether the reason explains it.' },
  CHRONOLOGY: { name: 'Chronology', hint: 'Arrange events or items in order.' },
};

export const typeLabels: Record<string, { name: string; hint: string }> = {
  SCHEME_OR_POLICY: { name: 'Schemes and policies', hint: 'Government schemes, missions and policy changes.' },
  LAW_OR_BODY: { name: 'Laws and bodies', hint: 'New laws, amendments, commissions and authorities.' },
  AWARD_OR_HONOUR: { name: 'Awards and honours', hint: 'Prizes, awards and recognitions.' },
  SPORTS: { name: 'Sports', hint: 'Tournaments, winners and venues.' },
  SUMMIT_OR_INTERNATIONAL: { name: 'Summits and international', hint: 'Summits, treaties, groupings and visits.' },
  REPORT_OR_INDEX: { name: 'Reports and indices', hint: 'Rankings and published reports.' },
  PLACE_OR_PERSON_IN_NEWS: { name: 'Places and people in news', hint: 'A place or person that was in the news.' },
  SCIENCE_TECH_OR_SPACE: { name: 'Science, tech and space', hint: 'Missions, launches and technology.' },
  DEFENCE_OR_EXERCISE: { name: 'Defence and exercises', hint: 'Military exercises and defence systems.' },
  ECONOMY_DATA_OR_INSTITUTION: { name: 'Economy data and institutions', hint: 'Economic figures, banks and institutions.' },
  ENVIRONMENT_OR_WILDLIFE: { name: 'Environment and wildlife', hint: 'Species, reserves and climate events.' },
  UP_SPECIFIC: { name: 'Uttar Pradesh specific', hint: 'State schemes, places and decisions.' },
  OTHER: { name: 'Other', hint: 'Does not fit the groups above.' },
};

export const levelLabels: Record<string, string> = { '0': 'Static', '1': 'Static with a news hook', '2': 'Pure current event' };

export const labelFor = (labels: Record<string, { name: string }>, key?: string | null) => (key ? labels[key]?.name ?? key.replace(/_/g, ' ').toLowerCase() : '');

export const share = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);
