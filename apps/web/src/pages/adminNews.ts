/** Pure helpers for the admin News CMS: request shapes and form validation, kept apart from the component so they are testable. */
export type NewsForm = {
  headlineEn: string; headlineHi: string; summaryEn: string; summaryHi: string; contentEn: string; contentHi: string;
  sourceId: string; contentKind: string; originalUrl: string; sourceUrl: string; sourceText: string; category: string; publishedAt: string;
  subjectIds: string[]; topicIds: string[]; examinationIds: string[];
};
export type NewsFormErrors = Partial<Record<'headlineEn' | 'summaryEn' | 'contentEn' | 'sourceId' | 'publishedAt' | 'originalUrl' | 'sourceUrl' | 'topicIds', string>>;
export type NewsAction = 'verify' | 'publish';
export type ApiCall = { path: string; init: { method: 'POST' | 'PATCH' | 'DELETE'; body?: string } };

export const blankNewsForm = (): NewsForm => ({ headlineEn: '', headlineHi: '', summaryEn: '', summaryHi: '', contentEn: '', contentHi: '', sourceId: '', contentKind: 'EDITORIAL', originalUrl: '', sourceUrl: '', sourceText: '', category: '', publishedAt: new Date().toISOString().slice(0, 10), subjectIds: [], topicIds: [], examinationIds: [] });

const isHttpUrl = (value: string) => { try { return ['http:', 'https:'].includes(new URL(value).protocol); } catch { return false; } };
const orNull = (value: string) => value.trim() || null;

/** Plain-language checks run on submit, before anything is sent. Hindi fields are optional. */
export function validateNewsForm(form: NewsForm, topicSubject: (topicId: string) => string | undefined = () => undefined): NewsFormErrors {
  const errors: NewsFormErrors = {};
  if (!form.headlineEn.trim()) errors.headlineEn = 'Enter the English headline.';
  else if (form.headlineEn.length > 300) errors.headlineEn = 'The headline can be at most 300 characters.';
  if (!form.summaryEn.trim()) errors.summaryEn = 'Enter the English summary.';
  if (!form.contentEn.trim()) errors.contentEn = 'Enter the English article text.';
  if (!form.sourceId) errors.sourceId = 'Choose the source.';
  if (!form.publishedAt || Number.isNaN(new Date(form.publishedAt).getTime())) errors.publishedAt = 'Choose a valid publication date.';
  if (form.originalUrl.trim() && !isHttpUrl(form.originalUrl.trim())) errors.originalUrl = 'Enter a full web address starting with http:// or https://, or leave it empty.';
  if (form.sourceUrl.trim() && !isHttpUrl(form.sourceUrl.trim())) errors.sourceUrl = 'Enter a full web address starting with http:// or https://, or leave it empty.';
  if (form.topicIds.some((topicId) => { const subjectId = topicSubject(topicId); return subjectId !== undefined && !form.subjectIds.includes(subjectId); })) errors.topicIds = 'Every topic must belong to one of the selected subjects.';
  return errors;
}

/** Create (POST) or update (PATCH) request for the article form. Empty optional fields are sent as null so they can be cleared. */
export function saveRequest(form: NewsForm, editingId?: string): ApiCall {
  const body = {
    headlineEn: form.headlineEn.trim(), headlineHi: orNull(form.headlineHi), summaryEn: form.summaryEn.trim(), summaryHi: orNull(form.summaryHi),
    contentEn: form.contentEn.trim(), contentHi: orNull(form.contentHi), sourceId: form.sourceId, contentKind: form.contentKind,
    originalUrl: orNull(form.originalUrl), sourceUrl: orNull(form.sourceUrl), sourceText: orNull(form.sourceText), category: orNull(form.category),
    publishedAt: new Date(form.publishedAt).toISOString(), subjectIds: form.subjectIds, topicIds: form.topicIds, examinationIds: form.examinationIds,
  };
  return { path: `/admin/news${editingId ? `/${editingId}` : ''}`, init: { method: editingId ? 'PATCH' : 'POST', body: JSON.stringify(body) } };
}

/** Verify and publish are POST sub-routes. Publishing an archived article brings it back. */
export const statusRequest = (id: string, action: NewsAction): ApiCall => ({ path: `/admin/news/${id}/${action}`, init: { method: 'POST' } });
/** Archiving is DELETE /admin/news/:id on the API (a soft delete: the row stays and can be republished). There is no /archive route. */
export const archiveRequest = (id: string): ApiCall => ({ path: `/admin/news/${id}`, init: { method: 'DELETE' } });

export const archiveConfirmText = (headline: string) => `Archive "${headline}"?\n\nStudents will no longer see it, in the feed, search, bookmarks or practice. You can bring it back later with Publish.`;
