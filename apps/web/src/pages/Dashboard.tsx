import { Hero } from '../components/home/Hero';
import { LatestEditions } from '../components/LatestEditions';
import { NextAction } from '../components/home/NextAction';
import { PastQuestionStrip } from '../components/home/PastQuestionStrip';
import { PatternSummary } from '../components/home/PatternSummary';
import { TodaysNews } from '../components/home/TodaysNews';
import { WaysToStudy } from '../components/home/WaysToStudy';
import type { Language } from '../i18n';

/** The home page: each block below owns its data and its markup. */
export function Dashboard({ language }: { language: Language }) {
  return <div className="space-y-8 md:space-y-10">
    <Hero language={language} />
    <NextAction />
    <WaysToStudy />

    <LatestEditions />

    <TodaysNews language={language} />

    <PatternSummary />

    <PastQuestionStrip language={language} />
  </div>;
}
