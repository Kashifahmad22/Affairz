import { Link } from 'react-router-dom';

/** The three ways to study: practice (the main one), study notes and the pattern page. */
export function WaysToStudy() {
  return <section aria-label="Ways to study" className="grid gap-3 md:grid-cols-5">
      <Link to="/practice" className="card-link flex flex-col justify-between border-pen/40 bg-pen/5 p-6 md:col-span-3 md:p-8"><div><h2 className="text-2xl">Practice</h2><p className="mt-2 text-muted">Past questions and magazine-based questions, one answer at a time. The right option shows as soon as you choose.</p></div><span className="mt-8 font-semibold text-pen underline decoration-2 underline-offset-4">Set up a practice session</span></Link>
      <div className="grid gap-3 md:col-span-2">
        {[['/study', 'Study', 'Flashcards, quizzes and notes from the latest news'], ['/patterns', 'Patterns', 'How past papers asked current affairs']].map(([to, title, text]) => <Link key={to} to={to} className="card-link flex flex-col justify-center p-5"><h2 className="text-lg">{title}</h2><p className="mt-1 text-sm text-muted">{text}</p></Link>)}
      </div>
    </section>
}
