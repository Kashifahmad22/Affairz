export type Language = 'en' | 'hi';

const en = {
  home: 'Home', currentAffairs: 'Current Affairs', news: 'News', pyqs: 'PYQs', patterns: 'Patterns', study: 'Study', practice: 'Practice', profile: 'Profile',
  greeting: 'Good morning', subtitle: 'Build the context behind every question.', today: "Today's current affairs", recent: 'Recent PYQs',
  empty: 'Verified content will appear here once it is published.',
  skipToContent: 'Skip to content', signIn: 'Sign in', language: 'Language', languageEnglish: 'English', languageHindi: 'हिंदी', switchLanguage: 'Choose language',
  viewAll: 'View all', browseAll: 'Browse all', saveArticle: 'Save article', savePyq: 'Save PYQ', saved: 'Saved',
  importantFacts: 'Important facts', relatedPyqs: 'Related PYQs', noRelatedPyqs: 'No verified related PYQs yet.', pastQuestionsLike: 'Past questions like this', practiceOnNews: 'Practice on this news',
  explanation: 'Explanation', nextQuestion: 'Next question', solveNext: 'Solve the next question', skipQuestion: 'Skip this question', seeResults: 'See results',
  correct: 'Correct.', loadingArticle: 'Loading article', loadingQuestion: 'Loading question', articleUnavailable: 'Article unavailable.', questionUnavailable: 'Question unavailable.',
  currentAffairsHeading: 'Current affairs', searchPlaceholder: 'Search any topic, scheme or place', englishTag: 'English', englishOnlyBrief: 'The daily brief is available in English only.',
  dailyEditions: 'Daily editions', pastQuestionsCa: 'Past questions on current affairs',
} as const;

export type TranslationKey = keyof typeof en;

/** Hindi chrome strings. Anything not listed here stays English (see `translations.hi`), by design: unsure copy is not machine-translated. */
const hi: Partial<Record<TranslationKey, string>> = {
  home: 'होम', currentAffairs: 'समसामयिकी', news: 'समसामयिकी', pyqs: 'पिछले प्रश्न', patterns: 'पैटर्न', study: 'अध्ययन', practice: 'अभ्यास', profile: 'प्रोफ़ाइल',
  greeting: 'सुप्रभात', subtitle: 'हर प्रश्न के पीछे का संदर्भ समझें।', today: 'आज की समसामयिकी', recent: 'हाल के पिछले प्रश्न',
  empty: 'सत्यापित सामग्री प्रकाशित होने के बाद यहाँ दिखाई देगी।',
  skipToContent: 'मुख्य सामग्री पर जाएँ', signIn: 'साइन इन करें', language: 'भाषा', switchLanguage: 'भाषा चुनें',
  viewAll: 'सभी देखें', browseAll: 'सभी देखें', saveArticle: 'लेख सहेजें', savePyq: 'प्रश्न सहेजें', saved: 'सहेजा गया',
  importantFacts: 'महत्वपूर्ण तथ्य', relatedPyqs: 'संबंधित पिछले प्रश्न', explanation: 'व्याख्या', nextQuestion: 'अगला प्रश्न', skipQuestion: 'यह प्रश्न छोड़ें', seeResults: 'परिणाम देखें',
  correct: 'सही उत्तर।', currentAffairsHeading: 'समसामयिकी', searchPlaceholder: 'सत्यापित लेख खोजें', englishTag: 'English',
  englishOnlyBrief: 'दैनिक ब्रीफ़ केवल अंग्रेज़ी में उपलब्ध है।', dailyEditions: 'दैनिक संस्करण',
};

export const translations: { en: Record<TranslationKey, string>; hi: Record<TranslationKey, string> } = { en, hi: { ...en, ...hi } };
