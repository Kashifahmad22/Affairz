/**
 * Synthetic audit content. Every article is an evergreen EXPLAINER with a [AUDIT TEST] headline, an example.org link and stable constitutional,
 * historical or scientific facts, so no invented news is passed off as real. Questions are labelled in the explanation as synthetic.
 * Nothing here is a real UPPCS PYQ.
 */
import { TAG } from './lib';

type Q = { format: 'SINGLE_CORRECT' | 'MULTIPLE_STATEMENTS' | 'ASSERTION_REASON' | 'MATCH_FOLLOWING' | 'CHRONOLOGY'; questionEn: string; options: { label: string; textEn: string }[]; correctLabel: string; explanationEn: string };
export interface AuditArticle {
  slug: string; subject: string; topic?: string; headlineEn: string; headlineHi?: string; summaryEn: string; summaryHi?: string; contentEn: string; contentHi?: string;
  importantFacts: string[]; contentKind: 'EDITORIAL' | 'NEWS' | 'EXPLAINER'; caType?: string; likelyFormats?: string[]; questions: Q[];
}
const L = ['A', 'B', 'C', 'D'];
export const opts = (texts: string[]) => texts.map((textEn, i) => ({ label: L[i]!, textEn }));
const syn = (text: string) => `${text} (Synthetic audit question: not a real exam question.)`;
const q = (x: Q): Q => ({ ...x, explanationEn: syn(x.explanationEn) });

export const BATCH_A: AuditArticle[] = [
  {
    slug: 'fundamental-duties', subject: 'Indian Polity & Governance', topic: 'Constitution', contentKind: 'EXPLAINER', caType: 'LAW_OR_BODY', likelyFormats: ['MULTIPLE_STATEMENTS', 'SINGLE_CORRECT'],
    headlineEn: `${TAG} Fundamental Duties: what Article 51A asks of every citizen`,
    headlineHi: `${TAG} मूल कर्तव्य: अनुच्छेद 51क नागरिकों से क्या अपेक्षा करता है`,
    summaryEn: 'Part IVA and Article 51A list the duties of citizens. They were added by the 42nd Amendment and are moral obligations that courts cannot directly enforce.',
    summaryHi: 'भाग 4क और अनुच्छेद 51क नागरिकों के कर्तव्य बताते हैं। इन्हें 42वें संशोधन द्वारा जोड़ा गया था और ये नैतिक दायित्व हैं।',
    contentEn: 'Fundamental Duties were inserted into the Constitution by the 42nd Amendment Act, 1976, on the recommendation of the Swaran Singh Committee. They sit in Part IVA, which has a single article, Article 51A. The original list had ten duties. The 86th Amendment Act, 2002 added the eleventh duty: a parent or guardian must provide opportunities for education to a child between six and fourteen years of age. Fundamental Duties are non-justiciable: unlike Fundamental Rights, a citizen cannot go to court merely to enforce them, although courts may consider them while interpreting laws. They apply to citizens only, not to foreigners. The idea of listing duties was borrowed from the Constitution of the erstwhile USSR.',
    contentHi: 'मूल कर्तव्य 1976 के 42वें संविधान संशोधन अधिनियम द्वारा स्वर्ण सिंह समिति की सिफारिश पर संविधान में जोड़े गए। ये भाग 4क में हैं, जिसमें केवल एक अनुच्छेद, 51क, है। मूल सूची में दस कर्तव्य थे। 2002 के 86वें संशोधन ने ग्यारहवाँ कर्तव्य जोड़ा: माता-पिता या संरक्षक छह से चौदह वर्ष के बच्चे को शिक्षा के अवसर देंगे। मूल कर्तव्य न्यायालय द्वारा सीधे लागू नहीं कराए जा सकते।',
    importantFacts: ['Added by the 42nd Amendment Act, 1976 on the Swaran Singh Committee recommendation.', 'Part IVA, Article 51A.', 'Ten duties at the start; the 11th added by the 86th Amendment Act, 2002.', 'Non-justiciable and applicable to citizens only.', 'Idea taken from the Constitution of the erstwhile USSR.'],
    questions: [
      q({ format: 'MULTIPLE_STATEMENTS', questionEn: 'Consider the following statements about Fundamental Duties:\n1. They were added by the 42nd Amendment Act, 1976.\n2. They are contained in Part IV of the Constitution.\n3. They are non-justiciable.\nWhich of the statements given above is/are correct?', options: opts(['1 only', '1 and 3 only', '2 and 3 only', '1, 2 and 3']), correctLabel: 'B', explanationEn: 'Fundamental Duties are in Part IVA, not Part IV, so statement 2 is wrong. Statements 1 and 3 are correct.' }),
      q({ format: 'SINGLE_CORRECT', questionEn: 'The eleventh Fundamental Duty, added by the 86th Amendment Act, 2002, concerns:', options: opts(['Protecting the environment', 'Providing education opportunities to a child aged six to fourteen', 'Safeguarding public property', 'Promoting scientific temper']), correctLabel: 'B', explanationEn: 'The 86th Amendment added the duty of parents or guardians to provide education opportunities to a child aged six to fourteen.' }),
      q({ format: 'ASSERTION_REASON', questionEn: 'Assertion (A): A citizen cannot approach a court only to enforce a Fundamental Duty.\nReason (R): Fundamental Duties are non-justiciable.', options: opts(['Both A and R are true and R is the correct explanation of A', 'Both A and R are true but R is not the correct explanation of A', 'A is true but R is false', 'A is false but R is true']), correctLabel: 'A', explanationEn: 'Because the duties are non-justiciable, they cannot be directly enforced through a court.' }),
    ],
  },
  {
    slug: 'basic-structure', subject: 'Indian Polity & Governance', topic: 'Constitution', contentKind: 'EXPLAINER', caType: 'LAW_OR_BODY', likelyFormats: ['SINGLE_CORRECT', 'CHRONOLOGY'],
    headlineEn: `${TAG} The Basic Structure doctrine and the Kesavananda Bharati case`,
    headlineHi: `${TAG} मूल ढांचे का सिद्धांत और केशवानंद भारती मामला`,
    summaryEn: 'In 1973 the Supreme Court held that Parliament can amend the Constitution but cannot alter its basic structure.',
    summaryHi: '1973 में सर्वोच्च न्यायालय ने कहा कि संसद संविधान में संशोधन कर सकती है, पर उसके मूल ढांचे को नहीं बदल सकती।',
    contentEn: 'The Kesavananda Bharati v. State of Kerala judgment was delivered on 24 April 1973 by a bench of thirteen judges, the largest bench in the Court\'s history. By a narrow 7:6 majority it held that Article 368 lets Parliament amend any provision of the Constitution, but not so as to destroy its basic structure. The Court did not list the basic structure exhaustively; later cases recognised features such as the supremacy of the Constitution, judicial review, secularism, federalism and free and fair elections. Earlier, Golaknath (1967) had held that Fundamental Rights cannot be amended at all, and Shankari Prasad (1951) had held the opposite. The doctrine is a judicial creation and is not written in the text of the Constitution.',
    contentHi: 'केशवानंद भारती बनाम केरल राज्य का निर्णय 24 अप्रैल 1973 को तेरह न्यायाधीशों की पीठ ने दिया। 7:6 के बहुमत से न्यायालय ने कहा कि संसद अनुच्छेद 368 के अंतर्गत संविधान के किसी भी भाग में संशोधन कर सकती है, परन्तु उसके मूल ढांचे को नष्ट नहीं कर सकती।',
    importantFacts: ['Kesavananda Bharati v. State of Kerala, 24 April 1973.', 'Thirteen-judge bench, 7:6 majority.', 'Parliament may amend under Article 368 but cannot destroy the basic structure.', 'Shankari Prasad (1951), Golaknath (1967), Kesavananda (1973) in that order.'],
    questions: [
      q({ format: 'SINGLE_CORRECT', questionEn: 'How many judges heard the Kesavananda Bharati case?', options: opts(['Seven', 'Nine', 'Eleven', 'Thirteen']), correctLabel: 'D', explanationEn: 'A bench of thirteen judges heard the case, the largest in the Supreme Court\'s history.' }),
      q({ format: 'CHRONOLOGY', questionEn: 'Arrange these cases in chronological order:\nA. Golaknath case\nB. Kesavananda Bharati case\nC. Shankari Prasad case', options: opts(['A, B, C', 'C, A, B', 'B, C, A', 'C, B, A']), correctLabel: 'B', explanationEn: 'Shankari Prasad was decided in 1951, Golaknath in 1967 and Kesavananda Bharati in 1973.' }),
    ],
  },
  {
    slug: 'mpc-repo-rate', subject: 'Indian Economy', topic: 'Banking & Finance', contentKind: 'EXPLAINER', caType: 'ECONOMY_DATA_OR_INSTITUTION', likelyFormats: ['MULTIPLE_STATEMENTS', 'MATCH_FOLLOWING'],
    headlineEn: `${TAG} How the Monetary Policy Committee sets the repo rate`,
    summaryEn: 'The six-member Monetary Policy Committee decides the policy repo rate to keep inflation near the target set by the government.',
    contentEn: 'The Monetary Policy Committee (MPC) was given statutory status by the Reserve Bank of India Act amendment of 2016. It has six members: three from the Reserve Bank, including the Governor who chairs it, and three external members appointed by the Central Government. Decisions are taken by majority vote, and the Governor has a casting vote in case of a tie. The government sets the inflation target, currently 4 per cent with a tolerance band of plus or minus 2 per cent, under a flexible inflation targeting framework. The repo rate is the rate at which the RBI lends short-term funds to banks against government securities. The reverse repo rate is the rate at which it absorbs liquidity from banks.',
    importantFacts: ['MPC created under the RBI Act amendment, 2016.', 'Six members: three from RBI and three external.', 'Governor chairs and has a casting vote.', 'Inflation target 4 per cent with a band of 2 to 6 per cent.'],
    questions: [
      q({ format: 'MULTIPLE_STATEMENTS', questionEn: 'Consider the following statements about the Monetary Policy Committee:\n1. It has six members.\n2. The Governor of the RBI chairs it.\n3. All its members are appointed by the Governor of the RBI.\nWhich of the statements given above is/are correct?', options: opts(['1 only', '1 and 2 only', '2 and 3 only', '1, 2 and 3']), correctLabel: 'B', explanationEn: 'Three external members are appointed by the Central Government, not by the Governor, so statement 3 is wrong.' }),
      q({ format: 'MATCH_FOLLOWING', questionEn: 'Match List-I with List-II:\nList-I\nA. Repo rate\nB. Reverse repo rate\nC. Inflation target\nD. MPC chair\nList-II\n1. The Governor of the RBI\n2. Rate at which the RBI absorbs liquidity from banks\n3. Rate at which the RBI lends to banks\n4. Set by the Central Government', options: opts(['A-3, B-2, C-4, D-1', 'A-2, B-3, C-4, D-1', 'A-3, B-2, C-1, D-4', 'A-4, B-3, C-2, D-1']), correctLabel: 'A', explanationEn: 'Repo is lending to banks, reverse repo absorbs liquidity, the target is set by the government and the Governor chairs the MPC.' }),
    ],
  },
  {
    slug: 'ramsar', subject: 'Environment & Ecology', topic: 'Biodiversity', contentKind: 'EXPLAINER', caType: 'ENVIRONMENT_OR_WILDLIFE', likelyFormats: ['SINGLE_CORRECT', 'ASSERTION_REASON'],
    headlineEn: `${TAG} The Ramsar Convention and wetland protection`,
    summaryEn: 'The 1971 Ramsar Convention is an international treaty for the conservation and wise use of wetlands.',
    contentEn: 'The Convention on Wetlands was signed in 1971 in Ramsar, Iran, and is commonly called the Ramsar Convention. Wetlands that meet its criteria are listed as Wetlands of International Importance. India joined the Convention in 1982. Chilika Lake in Odisha and Keoladeo National Park in Rajasthan were among the first Indian sites to be listed. The Montreux Record is a register of Ramsar sites where changes in ecological character have occurred, are occurring or are likely to occur, and it flags sites that need priority attention. Loktak Lake in Manipur, listed on the Montreux Record, is known for its floating phumdis.',
    importantFacts: ['Ramsar Convention signed in 1971 at Ramsar, Iran.', 'India became a party in 1982.', 'Chilika and Keoladeo were among the first Indian Ramsar sites.', 'Montreux Record lists sites under ecological threat.'],
    questions: [
      q({ format: 'SINGLE_CORRECT', questionEn: 'The Montreux Record is associated with:', options: opts(['Ozone-depleting substances', 'Wetlands facing ecological change', 'Endangered species trade', 'Marine pollution']), correctLabel: 'B', explanationEn: 'The Montreux Record lists Ramsar sites where the ecological character has changed or is likely to change.' }),
      q({ format: 'ASSERTION_REASON', questionEn: 'Assertion (A): Loktak Lake in Manipur has been placed on the Montreux Record.\nReason (R): The Montreux Record highlights Ramsar sites needing priority conservation attention.', options: opts(['Both A and R are true and R is the correct explanation of A', 'Both A and R are true but R is not the correct explanation of A', 'A is true but R is false', 'A is false but R is true']), correctLabel: 'A', explanationEn: 'Loktak is on the Montreux Record, which exists to flag Ramsar sites needing priority attention.' }),
    ],
  },
  {
    slug: 'quit-india', subject: 'History', topic: 'Freedom Movement', contentKind: 'EXPLAINER', caType: 'OTHER', likelyFormats: ['CHRONOLOGY', 'SINGLE_CORRECT'],
    headlineEn: `${TAG} The Quit India Movement of 1942 in brief`,
    summaryEn: 'Launched on 8 August 1942 at Bombay, the Quit India Movement demanded an end to British rule with the call "Do or Die".',
    contentEn: 'The Cripps Mission arrived in March 1942 with proposals that the Congress found unsatisfactory. On 8 August 1942 the All India Congress Committee passed the Quit India resolution at Gowalia Tank Maidan, Bombay, and Mahatma Gandhi gave the call "Do or Die". The government arrested the main leaders early on 9 August, so the movement spread without central direction, and Aruna Asaf Ali hoisted the flag at the Gowalia Tank ground that morning. Parallel governments were set up in some areas, such as Ballia in Uttar Pradesh, Tamluk in Bengal and Satara in Maharashtra. The Viceroy at the time was Lord Linlithgow.',
    importantFacts: ['AICC resolution on 8 August 1942 at Gowalia Tank, Bombay.', 'Slogan: "Do or Die".', 'Leaders arrested on 9 August 1942.', 'Parallel governments at Ballia, Tamluk and Satara.', 'Viceroy: Lord Linlithgow.'],
    questions: [
      q({ format: 'CHRONOLOGY', questionEn: 'Arrange these events in chronological order:\nA. Cripps Mission\nB. Quit India resolution\nC. Cabinet Mission', options: opts(['A, B, C', 'B, A, C', 'A, C, B', 'C, A, B']), correctLabel: 'A', explanationEn: 'The Cripps Mission came in 1942, the Quit India resolution in August 1942 and the Cabinet Mission in 1946.' }),
      q({ format: 'SINGLE_CORRECT', questionEn: 'A parallel government was set up during the Quit India Movement at:', options: opts(['Surat', 'Ballia', 'Madurai', 'Kanpur']), correctLabel: 'B', explanationEn: 'Ballia in Uttar Pradesh, Tamluk in Bengal and Satara in Maharashtra saw parallel governments.' }),
    ],
  },
  {
    slug: 'up-administration', subject: 'Uttar Pradesh Special', topic: 'UP Geography', contentKind: 'EXPLAINER', caType: 'UP_SPECIFIC', likelyFormats: ['SINGLE_CORRECT', 'MATCH_FOLLOWING'],
    headlineEn: `${TAG} Uttar Pradesh at a glance: capital, courts and the Sangam`,
    headlineHi: `${TAG} उत्तर प्रदेश एक नज़र में: राजधानी, न्यायालय और संगम`,
    summaryEn: 'A quick revision of stable Uttar Pradesh facts: Lucknow as capital, the Allahabad High Court at Prayagraj and the Sangam of the Ganga and Yamuna.',
    summaryHi: 'उत्तर प्रदेश के स्थायी तथ्यों का त्वरित पुनरावर्तन: राजधानी लखनऊ, प्रयागराज में उच्च न्यायालय और गंगा-यमुना का संगम।',
    contentEn: 'Lucknow is the capital of Uttar Pradesh, which has seventy-five districts. The Allahabad High Court has its principal seat at Prayagraj, with a permanent bench at Lucknow. Prayagraj lies at the confluence, or Sangam, of the Ganga and the Yamuna, and the Saraswati is traditionally believed to join them invisibly. The state is divided into administrative divisions, each headed by a Divisional Commissioner, and districts are headed by District Magistrates. The Governor of the state is appointed by the President under Article 155.',
    contentHi: 'लखनऊ उत्तर प्रदेश की राजधानी है। राज्य में पचहत्तर जिले हैं। इलाहाबाद उच्च न्यायालय का मुख्य स्थान प्रयागराज में है और लखनऊ में उसकी स्थायी पीठ है। प्रयागराज गंगा और यमुना के संगम पर स्थित है।',
    importantFacts: ['Capital: Lucknow.', 'Seventy-five districts.', 'High Court principal seat at Prayagraj; permanent bench at Lucknow.', 'Governor appointed by the President (Article 155).'],
    questions: [
      q({ format: 'SINGLE_CORRECT', questionEn: 'Where is the principal seat of the Allahabad High Court?', options: opts(['Lucknow', 'Prayagraj', 'Varanasi', 'Kanpur']), correctLabel: 'B', explanationEn: 'The principal seat is at Prayagraj, with a permanent bench at Lucknow.' }),
      q({ format: 'MULTIPLE_STATEMENTS', questionEn: 'Consider the following statements:\n1. Lucknow is the capital of Uttar Pradesh.\n2. The Governor of the state is elected by the state legislature.\nWhich of the statements given above is/are correct?', options: opts(['1 only', '2 only', 'Both 1 and 2', 'Neither 1 nor 2']), correctLabel: 'A', explanationEn: 'The Governor is appointed by the President, so statement 2 is wrong.' }),
    ],
  },
  {
    slug: 'chandrayaan-3', subject: 'General Science', topic: 'Space & Defence Tech', contentKind: 'EXPLAINER', caType: 'SCIENCE_TECH_OR_SPACE', likelyFormats: ['SINGLE_CORRECT', 'MULTIPLE_STATEMENTS'],
    headlineEn: `${TAG} Chandrayaan-3: India's soft landing near the lunar south pole`,
    summaryEn: 'Chandrayaan-3 made India the fourth country to soft-land on the Moon on 23 August 2023, and the first near the south pole.',
    contentEn: 'Chandrayaan-3 was launched by the Indian Space Research Organisation on a Launch Vehicle Mark-3 rocket from Sriharikota in July 2023. Its lander, Vikram, touched down near the lunar south pole on 23 August 2023, and the rover, Pragyan, rolled out soon afterwards. India became the fourth country after the Soviet Union, the United States and China to achieve a soft landing on the Moon. The Government of India declared 23 August as National Space Day. The mission followed Chandrayaan-1 in 2008, which helped confirm the presence of water molecules on the Moon, and Chandrayaan-2 in 2019, whose lander lost contact during descent.',
    importantFacts: ['Soft landing on 23 August 2023 near the lunar south pole.', 'Lander Vikram; rover Pragyan.', 'India: fourth country to soft-land on the Moon.', '23 August is National Space Day.', 'Chandrayaan-1 (2008) helped confirm lunar water molecules.'],
    questions: [
      q({ format: 'SINGLE_CORRECT', questionEn: 'The rover of Chandrayaan-3 is named:', options: opts(['Vikram', 'Pragyan', 'Yutu', 'Sojourner']), correctLabel: 'B', explanationEn: 'Vikram is the lander and Pragyan is the rover.' }),
      q({ format: 'MULTIPLE_STATEMENTS', questionEn: 'Consider the following statements:\n1. Chandrayaan-3 soft-landed near the lunar south pole.\n2. India was the first country to soft-land on the Moon.\n3. 23 August is observed as National Space Day.\nWhich of the statements given above is/are correct?', options: opts(['1 only', '1 and 3 only', '2 and 3 only', '1, 2 and 3']), correctLabel: 'B', explanationEn: 'India was the fourth country to soft-land on the Moon, so statement 2 is wrong.' }),
    ],
  },
];

export const BATCH_B: AuditArticle[] = [
  {
    slug: 'governor', subject: 'Indian Polity & Governance', topic: 'Federalism', contentKind: 'EXPLAINER', headlineEn: `${TAG} The Governor: appointment, tenure and discretion`,
    summaryEn: 'A Governor is appointed by the President and holds office during the pleasure of the President, normally for five years.',
    contentEn: 'Under Article 155 the Governor of a state is appointed by the President by warrant under his hand and seal. Article 156 says the Governor holds office during the pleasure of the President, and the normal term is five years. A person must be a citizen of India and at least thirty-five years old to be eligible. The Governor acts on the aid and advice of the Council of Ministers headed by the Chief Minister, except in matters where the Constitution requires discretion.',
    importantFacts: ['Appointed by the President (Article 155).', 'Holds office during the pleasure of the President (Article 156).', 'Minimum age thirty-five.'],
    questions: [q({ format: 'SINGLE_CORRECT', questionEn: 'The minimum age to be appointed Governor is:', options: opts(['25 years', '30 years', '35 years', '40 years']), correctLabel: 'C', explanationEn: 'A Governor must be a citizen of India aged at least thirty-five.' })],
  },
  {
    slug: 'monsoon', subject: 'Geography', topic: 'India', contentKind: 'EXPLAINER', headlineEn: `${TAG} The Indian monsoon: onset, branches and withdrawal`,
    summaryEn: 'The south-west monsoon normally reaches Kerala around 1 June and splits into the Arabian Sea and Bay of Bengal branches.',
    contentEn: 'The south-west monsoon usually arrives at the Kerala coast around the first of June. It splits into two branches: the Arabian Sea branch, which strikes the Western Ghats, and the Bay of Bengal branch, which moves towards the north-east and then turns west along the Gangetic plain. The withdrawal of the monsoon begins from north-west India, usually in September. The north-east monsoon brings most of the rain to Tamil Nadu in October and November.',
    importantFacts: ['Onset at Kerala around 1 June.', 'Two branches: Arabian Sea and Bay of Bengal.', 'Withdrawal begins from north-west India in September.', 'Tamil Nadu gets most rain from the north-east monsoon.'],
    questions: [q({ format: 'SINGLE_CORRECT', questionEn: 'The south-west monsoon normally first reaches which Indian state?', options: opts(['Kerala', 'Goa', 'Odisha', 'Assam']), correctLabel: 'A', explanationEn: 'The onset is normally over the Kerala coast around 1 June.' })],
  },
  {
    slug: 'gst-council', subject: 'Indian Economy', topic: 'Taxation', contentKind: 'EXPLAINER', headlineEn: `${TAG} GST Council and the 101st Amendment`,
    summaryEn: 'The GST Council under Article 279A recommends rates and rules for the goods and services tax introduced from 1 July 2017.',
    contentEn: 'The Goods and Services Tax was introduced by the 101st Constitution Amendment Act, 2016 and came into force on 1 July 2017. Article 279A created the GST Council, chaired by the Union Finance Minister, with the Union Minister of State in charge of revenue or finance and the state ministers in charge of finance or taxation as members. Decisions need a three-fourths majority of the weighted votes of the members present and voting, with the Centre holding one-third of the weight and the states together two-thirds.',
    importantFacts: ['101st Amendment Act, 2016; effective 1 July 2017.', 'GST Council under Article 279A.', 'Chaired by the Union Finance Minister.', 'Decisions need three-fourths of weighted votes; Centre one-third, states two-thirds.'],
    questions: [q({ format: 'SINGLE_CORRECT', questionEn: 'The GST Council is established under which Article of the Constitution?', options: opts(['Article 246A', 'Article 268', 'Article 279A', 'Article 280']), correctLabel: 'C', explanationEn: 'Article 279A provides for the GST Council.' })],
  },
];

/** Deliberately broken items: kept in a PENDING batch so reviewers meet blocked approvals and rejections. */
export const BATCH_C: AuditArticle[] = [
  { slug: 'placeholder', subject: 'Current Affairs', contentKind: 'NEWS', headlineEn: `${TAG} Placeholder article that should be blocked`, summaryEn: 'TODO: write summary', contentEn: 'This item still carries the draft placeholder summary, so approval must be refused until a person writes a real summary.', importantFacts: [], questions: [] },
  { slug: 'duplicate-topic', subject: 'Current Affairs', contentKind: 'NEWS', headlineEn: `${TAG} Weak duplicate of the Fundamental Duties explainer (to be rejected)`, summaryEn: 'Repeats the Fundamental Duties explainer with less detail. A reviewer should reject it as a duplicate.', contentEn: 'Fundamental Duties are listed in Article 51A. This item adds nothing beyond the fuller explainer and exists so the rejection path can be tested.', importantFacts: ['Article 51A lists the duties.'], questions: [] },
];

export const SYNTHETIC_PYQS = [
  { n: 1, q: `${TAG} Which Article of the Constitution deals with the Fundamental Duties of citizens?`, o: ['Article 21', 'Article 32', 'Article 51A', 'Article 368'], a: 'C' },
  { n: 2, q: `${TAG} The Preamble to the Constitution of India declares India to be a:`, o: ['Sovereign, Socialist, Secular, Democratic Republic', 'Sovereign, Federal, Democratic Republic', 'Unitary, Secular, Democratic State', 'Socialist, Federal, Secular Union'], a: 'A' },
  { n: 3, q: `${TAG} The Quit India resolution was passed in which year?`, o: ['1930', '1940', '1942', '1946'], a: 'C' },
  { n: 4, q: `${TAG} Which of the following is a Ramsar site in Odisha?`, o: ['Chilika Lake', 'Dal Lake', 'Pulicat Lake', 'Sambhar Lake'], a: 'A' },
];
