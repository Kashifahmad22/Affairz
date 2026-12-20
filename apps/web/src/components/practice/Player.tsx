import { Link } from 'react-router-dom';
import { PyqAnswer, type Reply } from '../PyqAnswer';
import { SoundToggle } from '../SoundToggle';
import { BackButton } from '../BackButton';
import { formatLabels, labelFor } from '../../lib/patternLabels';
import { SHORTCUT_HINT } from '../../lib/shortcuts';
import { submitCaAnswer, type SessionQuestion, type SessionResult } from '../../lib/practiceSession';

export function Player({ questions, index, results, onResult, onNext, onExit, onEnd, flagged, onFlag }: { questions: SessionQuestion[]; index: number; results: SessionResult[]; onResult: (result: SessionResult) => void; onNext: () => void; onExit: () => void; onEnd: () => void; flagged: boolean; onFlag: () => void }) {
  const question = questions[index]!;
  const correct = results.filter((result) => result.outcome === 'correct').length;
  const last = index + 1 >= questions.length;
  const record = (reply: Reply) => onResult({ question, outcome: reply.outcome, points: reply.points, repeat: Boolean(reply.repeat), correctLabel: question.options.find((option) => option.id === reply.correctOptionId)?.label });
  const next = <div className="flex flex-wrap items-center gap-3"><button type="button" data-next onClick={onNext} className="btn-primary w-full sm:w-auto">{last ? 'See results' : 'Next question'}</button>{question.article && <Link to={`/news/${question.article.id}`} className="text-sm font-medium text-pen underline">Read: {question.article.headlineEn}</Link>}</div>;
  return <section className="mx-auto max-w-3xl space-y-5">
    <div className="flex items-start justify-between gap-3"><BackButton to="/practice" where="practice setup" onClick={onExit} /><SoundToggle /></div>
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3 text-sm"><span className="font-semibold text-pen">Question {index + 1} of {questions.length}</span><span className="text-muted">{correct} right so far</span></div>
      <div role="progressbar" aria-label="Progress through this set" aria-valuemin={0} aria-valuemax={questions.length} aria-valuenow={results.length} className="h-2 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-pen transition-[width]" style={{ width: `${(results.length / questions.length) * 100}%` }} /></div>
      <p className="text-sm text-muted">{question.kind === 'PYQ' ? `Past question${question.paper?.year ? ` · ${question.paper.year}` : ''}` : 'Current affairs'}{question.subject ? ` · ${question.subject}` : ''} · {labelFor(formatLabels, question.format)}</p>
    </div>
    <PyqAnswer key={question.id} question={question} mode="PRACTICE" shortcuts submit={question.kind === 'CA' ? (label) => submitCaAnswer(question.id, label) : undefined} onAnswered={record}
      onSkip={(reply) => { onResult({ question, outcome: 'skipped', points: 0, repeat: false, correctLabel: question.options.find((option) => option.id === reply.correctOptionId)?.label }); onNext(); }}>{next}</PyqAnswer>
    <div className="flex flex-wrap items-center gap-x-5 gap-y-1"><button type="button" aria-pressed={flagged} onClick={onFlag} className="min-h-[44px] text-sm font-medium text-pen underline">{flagged ? 'Flagged for review' : 'Flag for review'}</button><button type="button" onClick={onEnd} className="min-h-[44px] text-sm text-muted underline">End this set</button></div>
    <p className="text-sm text-muted">{SHORTCUT_HINT}</p>
  </section>;
}
