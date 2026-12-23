import { actionLabel, whenText } from './auditModel';
import type { PaperFreshness } from './editionModel';

/** GET /admin/system: how things are right now. */
export type SystemStatusData = {
  asOf: string; database: { ok: boolean; roundTripMs: number | null }; migrations: { applied: number; latest: string | null } | null; version: string | null;
  lastImport: { at: string; kind: 'PYQ' | 'ARTICLE'; items: number } | null;
  lastEdition: { editionDate: string; source: string; publicationStatus: string } | null;
  editionFreshness: PaperFreshness[];
  lastAdminChange: { at: string; action: string } | null;
};

const day = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export const databaseText = (db: SystemStatusData['database']) => (db.ok ? `Responding (${db.roundTripMs ?? 0} ms)` : 'Not responding');
export const migrationsText = (m: SystemStatusData['migrations']) => (m ? `${m.applied} applied${m.latest ? `, latest ${m.latest}` : ''}` : 'Not available');
export const importText = (i: SystemStatusData['lastImport']) => (i ? `${i.kind === 'ARTICLE' ? 'Article' : 'PYQ'} import on ${whenText(i.at)} (${i.items} ${i.items === 1 ? 'item' : 'items'})` : 'No imports yet');
export const editionText = (e: SystemStatusData['lastEdition']) => (e ? `${e.source}, ${day(e.editionDate)}, ${e.publicationStatus.toLowerCase()}` : 'No editions yet');
export const changeText = (c: SystemStatusData['lastAdminChange']) => (c ? `${actionLabel(c.action)} on ${whenText(c.at)}` : 'None recorded yet');
