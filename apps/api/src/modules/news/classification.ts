import { prisma } from '../../lib/prisma';

const bad = (message: string) => Object.assign(new Error(message), { statusCode: 400 });
const unique = (ids: string[]) => [...new Set(ids)];

/**
 * Checks an article's subject, topic and examination ids before they are saved: every id must exist and every topic must
 * belong to one of the article's subjects. Throws an error with statusCode 400 (handled by the error middleware).
 */
export async function assertClassification(input: { subjectIds: string[]; topicIds: string[]; examinationIds: string[] }) {
  const subjectIds = unique(input.subjectIds); const topicIds = unique(input.topicIds); const examinationIds = unique(input.examinationIds);
  const [subjects, topics, examinations] = await Promise.all([
    subjectIds.length ? prisma.subject.findMany({ where: { id: { in: subjectIds } }, select: { id: true } }) : [],
    topicIds.length ? prisma.topic.findMany({ where: { id: { in: topicIds } }, select: { id: true, subjectId: true, nameEn: true } }) : [],
    examinationIds.length ? prisma.examination.findMany({ where: { id: { in: examinationIds } }, select: { id: true } }) : [],
  ]);
  if (subjects.length !== subjectIds.length) throw bad('Unknown subject');
  if (examinations.length !== examinationIds.length) throw bad('Unknown examination');
  if (topics.length !== topicIds.length) throw bad('Unknown topic');
  const chosen = new Set(subjectIds);
  const stray = topics.find((topic) => !chosen.has(topic.subjectId));
  if (stray) throw bad(`Topic "${stray.nameEn}" does not belong to the selected subjects`);
}

/** The classification an article would have after a partial update: ids omitted from the update keep their stored values. */
export async function effectiveClassification(articleId: string, update: { subjectIds?: string[]; topicIds?: string[]; examinationIds?: string[] }) {
  if (update.subjectIds && update.topicIds && update.examinationIds) return { subjectIds: update.subjectIds, topicIds: update.topicIds, examinationIds: update.examinationIds };
  const stored = await prisma.currentAffair.findUniqueOrThrow({ where: { id: articleId }, select: { subjects: { select: { subjectId: true } }, topics: { select: { topicId: true } }, examinations: { select: { examinationId: true } } } });
  return {
    subjectIds: update.subjectIds ?? stored.subjects.map((row) => row.subjectId),
    topicIds: update.topicIds ?? stored.topics.map((row) => row.topicId),
    examinationIds: update.examinationIds ?? stored.examinations.map((row) => row.examinationId),
  };
}

/** Sends a classification validation error as a 400 with its own message; returns false for any other error. */
export function sendClassificationError(res: import('express').Response, error: unknown): boolean {
  if ((error as { statusCode?: number }).statusCode !== 400) return false;
  res.status(400).json({ success: false, error: { message: (error as Error).message } });
  return true;
}
