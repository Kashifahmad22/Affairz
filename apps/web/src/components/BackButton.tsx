import { Link, useLocation, useNavigate } from 'react-router-dom';

const chevron = <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 5l-7 7 7 7" /></svg>;
const cls = 'inline-flex min-h-[44px] items-center gap-1 rounded-full border border-line bg-surface py-0 pl-2.5 pr-4 text-sm font-semibold text-ink transition duration-150 hover:border-pen hover:text-pen active:scale-[0.97]';

/**
 * The one Back control: a 44px pill with a chevron, top-left of detail and sub screens. It goes back in history when the student
 * arrived from inside the app, otherwise to `to` (the logical parent). Pass `onClick` instead for in-page steps that are not routes.
 */
export function BackButton({ to, where, onClick }: { to: string; where?: string; onClick?: () => void }) {
  const label = where ? `Back to ${where}` : 'Back';
  const navigate = useNavigate();
  const location = useLocation();
  if (onClick) return <div className="mb-4"><button type="button" onClick={onClick} aria-label={label} className={cls}>{chevron}<span>Back</span></button></div>;
  const hasHistory = location.key !== 'default';
  return <div className="mb-4"><Link to={to} aria-label={label} className={cls} onClick={(event) => { if (hasHistory && !event.metaKey && !event.ctrlKey && !event.shiftKey && event.button === 0) { event.preventDefault(); navigate(-1); } }}>{chevron}<span>Back</span></Link></div>;
}
