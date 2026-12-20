import { SkeletonList } from '../components/Skeleton';
import { useParams } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import { BackButton } from '../components/BackButton';
import { apiRequest, getJson } from '../lib/api';
import { ArticleHeader } from '../components/article/ArticleHeader';
import { KeyFacts } from '../components/article/KeyFacts';
import { ArticlePractice } from '../components/article/ArticlePractice';
import { SimilarPyqs } from '../components/article/SimilarPyqs';
import { MappedPyqs } from '../components/article/MappedPyqs';
import { FullText, SourceLinks } from '../components/article/SourceLinks';
import type { Detail } from '../components/article/types';

type BookmarkData = { news: { currentAffairId: string }[]; pyqs: unknown[] };
export function NewsDetail({ language }: { language: 'en' | 'hi' }) {
  const { id } = useParams();
  const query = useQuery({ queryKey: ['news', id], queryFn: () => getJson<Detail>(`/news/${id}`), enabled: Boolean(id) });
  const bookmarks = useQuery({ queryKey: ['bookmarks'], queryFn: () => apiRequest<BookmarkData>('/bookmarks'), retry: false });
  const bookmark = useMutation({ mutationFn: () => apiRequest('/bookmarks', { method: 'POST', body: JSON.stringify({ type: 'news', id }) }), onSuccess: () => bookmarks.refetch() });
  if (query.isLoading) return <SkeletonList rows={3} label="Loading article" />;
  if (query.isError || !query.data) return <p className="rounded-xl bg-bad-soft p-4 text-bad">Article unavailable.</p>;
  const item = query.data;
  const saved = Boolean(bookmarks.data?.data.news.some((entry) => entry.currentAffairId === id) || bookmark.isSuccess);
  return <article className="mx-auto max-w-3xl space-y-8"><BackButton to="/news" where="current affairs" /><ArticleHeader item={item} language={language} saved={saved} onSave={() => bookmark.mutate()} /><div className="prose max-w-none whitespace-pre-wrap leading-8 text-ink">{language === 'hi' && item.contentHi ? item.contentHi : item.contentEn}</div>{item.importantFacts?.length ? <KeyFacts facts={item.importantFacts} /> : null}{item.practiceQuestions?.length ? <ArticlePractice questions={item.practiceQuestions} /> : null}{id ? <SimilarPyqs articleId={id} /> : null}<MappedPyqs mappings={item.mappings} />{item.fullText && <FullText text={item.fullText} />}<SourceLinks item={item} /></article>;
}
