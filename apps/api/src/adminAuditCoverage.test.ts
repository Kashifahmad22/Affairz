import { describe, expect, it } from 'vitest';
import { mutatingAdminRoutes } from './test-support/adminRoutes';

/**
 * A safety net: every route under /api/v1/admin that changes data is listed here with the audit action(s) it writes. A new one fails this test until it is
 * wired to the audit log (and given a test) and added below. The wiring itself is tested in adminAuditWrites.test.ts, importsAudit.test.ts and pyqTags.test.ts.
 */
const audited: Record<string, string> = {
  'POST /imports/': 'import.stage', 'POST /imports/:batchId/publish-approved': 'import.batch.publish', 'POST /imports/:batchId/approve-all': 'import.batch.approve',
  'POST /imports/items/:itemId/approve': 'import.item.approve', 'POST /imports/items/:itemId/reject': 'import.item.reject',
  'PUT /eval/judgments': 'eval.judgment.save', 'POST /eval/runs': 'eval.run.create',
  'POST /news/question-drafts': 'news.questions.draft', 'POST /news/practice-questions/bulk-delete': 'news.questions.delete', 'POST /news/question-drafts/publish': 'news.questions.publish',
  'POST /news/question-drafts/discard': 'news.questions.discard', 'POST /news/': 'news.create', 'PATCH /news/:id': 'news.update', 'DELETE /news/:id': 'news.archive',
  'POST /news/:id/verify': 'news.verify', 'POST /news/:id/publish': 'news.publish', 'DELETE /news/practice-questions/:id': 'news.question.delete',
  'POST /sources/': 'source.create', 'PATCH /sources/:id': 'source.update',
  'POST /pyqs/tags': 'pyq.tags.apply', 'POST /pyqs/': 'pyq.create', 'PATCH /pyqs/:id': 'pyq.update', 'POST /pyqs/:id/verify': 'pyq.verify', 'POST /pyqs/:id/publish': 'pyq.publish', 'DELETE /pyqs/:id': 'pyq.archive',
  'POST /news/:id/mappings': 'mapping.create', 'PATCH /news/:newsId/mappings/:pyqId': 'mapping.update', 'DELETE /news/:newsId/mappings/:pyqId': 'mapping.delete',
  'POST /users/:id/disable': 'user.disable', 'POST /users/:id/enable': 'user.enable',
  'POST /subjects': 'subject.create', 'PATCH /subjects/:id': 'subject.update', 'POST /topics': 'topic.create', 'PATCH /topics/:id': 'topic.update',
};

describe('every admin route that changes data is audited', () => {
  it('lists exactly the mutating admin routes there are', () => {
    expect(mutatingAdminRoutes().sort()).toEqual(Object.keys(audited).sort());
  });
});
