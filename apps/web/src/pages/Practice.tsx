import * as React from 'react';
import { useSearchParams } from 'react-router-dom';
import { apiRequest } from '../lib/api';
import { PracticeSetup } from '../components/practice/PracticeSetup';
import { Player } from '../components/practice/Player';
import { Summary } from '../components/practice/Summary';
import { parseSetup, setupQuery, type SessionData, type SessionQuestion, type SessionResult, type Setup } from '../lib/practiceSession';

/** Practice hub: choose what to practise and how much, answer one question at a time, then see how the set went. */
export function Practice() {
  const [params, setParams] = useSearchParams();
  const setup = parseSetup(params);
  const [session, setSession] = React.useState<{ questions: SessionQuestion[]; setup: Setup } | null>(null);
  const [results, setResults] = React.useState<SessionResult[]>([]);
  const [index, setIndex] = React.useState(0);
  const [flagged, setFlagged] = React.useState<string[]>([]);
  const [starting, setStarting] = React.useState(false);
  const [error, setError] = React.useState('');
  const seen = React.useRef<string[]>([]);

  async function start(next: Setup = setup, avoidSeen = false) {
    setStarting(true); setError('');
    try {
      const data = (await apiRequest<SessionData>(`/practice/session?${setupQuery(next, next.count, avoidSeen ? seen.current : [])}`)).data;
      if (data.questions.length === 0) {
        if (avoidSeen && seen.current.length) { seen.current = []; return start(next, false); }
        setError('No questions match these choices. Try a different subject, month or year.');
        return;
      }
      setSession({ questions: data.questions, setup: next }); setResults([]); setFlagged([]); setIndex(0);
      seen.current = [...seen.current, ...data.questions.map((q) => (q.kind === 'CA' ? `ca:${q.id}` : q.id))].slice(-290);
      window.scrollTo({ top: 0 });
    } catch { setError('Could not load questions. Check your connection and try again.'); } finally { setStarting(false); }
  }

  if (session) {
    const question = session.questions[index];
    if (!question || index >= session.questions.length) return <Summary results={results} flagged={flagged} setup={session.setup} onAgain={() => void start(session.setup, true)} onChange={() => setSession(null)} busy={starting} />;
    return <Player key={question.id} questions={session.questions} index={index} results={results}
      onResult={(result) => setResults((current) => [...current, result])}
      onNext={() => setIndex(index + 1)} onExit={() => (results.length ? setIndex(session.questions.length) : setSession(null))}
      onEnd={() => setIndex(session.questions.length)} flagged={flagged.includes(question.id)} onFlag={() => setFlagged((current) => (current.includes(question.id) ? current.filter((id) => id !== question.id) : [...current, question.id]))} />;
  }
  return <PracticeSetup setup={setup} setParams={setParams} onStart={() => void start()} starting={starting} error={error} />;
}
