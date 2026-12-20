import { SkeletonList } from '../components/Skeleton';
import { useParams } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import { BackButton } from '../components/BackButton';
import { apiRequest, getJson } from '../lib/api';
import { ArticleHeader } from '../components/article/ArticleHeader';
import { KeyFacts } from '../components/article/KeyFacts';
import { ArticlePractice } from '../components/article/ArticlePractice';
import { ConnectedPyqs, useConnectedPyqs } from '../components/article/ConnectedPyqs';
import { WhyItMatters } from '../components/article/WhyItMatters';
import { SectionNav } from '../components/article/SectionNav';
import { presentSections, sectionDomId } from '../lib/articleView';
import { FullText, SourceLinks } from '../components/article/SourceLinks';
import type { Detail } from '../components/article/types';

type BookmarkData = { news: { currentAffairId: string }[]; pyqs: unknown[] };
export function NewsDetail({ language }: { language: 'en' | 'hi' }) {
  const { id } = useParams();
  const query = useQuery({ queryKey: ['news', id], queryFn: () => getJson<Detail>(`/news/${id}`), enabled: Boolean(id) });
  const bookmarks = useQuery({ queryKey: ['bookmarks'], queryFn: () => apiRequest<BookmarkData>('/bookmarks'), retry: false });
  const bookmark = useMutation({ mutationFn: () => apiRequest('/bookmarks', { method: 'POST', body: JSON.stringify({ type: 'news', id }) }), onSuccess: () => bookmarks.refetch() });
  const connected = useConnectedPyqs(id, query.data?.mappings ?? []);
  if (query.isLoading) return <SkeletonList rows={3} label="Loading article" />;
  if (query.isError || !query.data) return <p className="rounded-xl bg-bad-soft p-4 text-bad">Article unavailable.</p>;
  const item = query.data;
  const saved = Boolean(bookmarks.data?.data.news.some((entry) => entry.currentAffairId === id) || bookmark.isSuccess);
  const sections = presentSections({ facts: Boolean(item.importantFacts?.length), pyqs: connected.length > 0, practice: Boolean(item.practiceQuestions?.length) });
  return <article className="mx-auto max-w-3xl space-y-8"><BackButton to="/news" where="current affairs" /><ArticleHeader item={item} language={language} saved={saved} onSave={() => bookmark.mutate()} /><SectionNav sections={sections} /><WhyItMatters item={item} connectedCount={connected.length} /><section id={sectionDomId('read')} aria-labelledby="read-heading" className="scroll-mt-28"><h2 id="read-heading" tabIndex={-1} className="sr-only">The brief</h2><div className="prose max-w-[68ch] whitespace-pre-wrap leading-8 text-ink">{language === 'hi' && item.contentHi ? item.contentHi : item.contentEn}</div></section>{item.importantFacts?.length ? <KeyFacts facts={item.importantFacts} /> : null}<ConnectedPyqs items={connected} />{item.practiceQuestions?.length ? <ArticlePractice questions={item.practiceQuestions} /> : null}{item.fullText && <FullText text={item.fullText} />}<SourceLinks item={item} /></article>;
}
