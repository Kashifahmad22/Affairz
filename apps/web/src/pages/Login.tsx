import * as React from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { apiRequest } from '../lib/api';
import { BackButton } from '../components/BackButton';
import { TabList } from '../components/TabList';
import { isAdminLevel } from '../lib/roles';
import { safeNext, useSession } from '../lib/session';

type Mode = 'signin' | 'signup';
const TABS = [['signin', 'Sign in'], ['signup', 'Create account']] as const;
const tabId = (mode: string) => `login-tab-${mode}`;
const PANEL_ID = 'login-panel';
type Reply = { token: string; user: { role: string; name: string } };

/** One page for both: "Sign in" for returning students and "Create account" for new ones. New accounts are always students. */
export function Login({ initialMode }: { initialMode?: Mode } = {}) {
  const location = useLocation();
  const navigate = useNavigate();
  const session = useSession();
  const [params] = useSearchParams();
  const [mode, setMode] = React.useState<Mode>(initialMode ?? (location.pathname === '/signup' ? 'signup' : 'signin'));
  const [name, setName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [show, setShow] = React.useState(false);
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const signup = mode === 'signup';
  const next = safeNext(params.get('next'));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (signup && password.length < 8) return setError('Use at least 8 characters for your password.');
    setBusy(true); setError('');
    try {
      const response = await apiRequest<Reply>(signup ? '/auth/register' : '/auth/login', { method: 'POST', body: JSON.stringify(signup ? { name, email, password } : { email, password }) });
      session.start(response.data.token);
      navigate(isAdminLevel(response.data.user.role) && next === '/' ? '/admin' : next, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : signup ? 'Could not create your account. Try again.' : 'Could not sign in. Try again.');
    } finally { setBusy(false); }
  }

  return <div className="mx-auto max-w-md space-y-5">
    <BackButton to="/" where="home" />
    <div><h1>{signup ? 'Create your account' : 'Welcome back'}</h1><p className="mt-2 text-muted">{signup ? 'Save your score, keep a daily streak and see your progress by subject. It is free.' : 'Sign in to continue your streak and see your progress.'}</p></div>
    <TabList label="Account" tabs={TABS} selected={mode} onSelect={(key) => { setMode(key as Mode); setError(''); }} idFor={tabId} panelId={PANEL_ID} controls="all" className="flex gap-1 rounded-full border border-line bg-surface p-1"
      tabClass={(on) => `min-h-[44px] flex-1 rounded-full text-sm font-semibold ${on ? 'bg-pen text-on-accent' : 'text-ink'}`} />
    <div role="tabpanel" id={PANEL_ID} aria-labelledby={tabId(mode)}>
    <form onSubmit={submit} className="card space-y-4 p-5 md:p-6" noValidate={false}>
      {signup && <label className="block"><span className="text-sm font-medium">Your name</span><input required minLength={2} maxLength={80} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className="field mt-1 w-full" /></label>}
      <label className="block"><span className="text-sm font-medium">Email</span><input required type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} className="field mt-1 w-full" /></label>
      <label className="block"><span className="text-sm font-medium">Password{signup && <span className="font-normal text-muted"> (at least 8 characters)</span>}</span>
        <span className="relative mt-1 block"><input required minLength={signup ? 8 : undefined} type={show ? 'text' : 'password'} autoComplete={signup ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} className="field w-full pr-20" /><button type="button" onClick={() => setShow((v) => !v)} aria-pressed={show} className="absolute right-1 top-1/2 min-h-[40px] -translate-y-1/2 rounded-full px-3 text-sm font-medium text-pen">{show ? 'Hide' : 'Show'}</button></span></label>
      {error && <p role="alert" className="rounded-xl bg-bad-soft p-3 text-bad">{error}</p>}
      <button disabled={busy} className="btn-primary w-full disabled:opacity-60">{busy ? (signup ? 'Creating your account…' : 'Signing in…') : signup ? 'Create account' : 'Sign in'}</button>
      <p className="text-center text-sm text-muted">{signup ? 'Already have an account?' : 'New here?'} <button type="button" onClick={() => { setMode(signup ? 'signin' : 'signup'); setError(''); }} className="font-medium text-pen underline">{signup ? 'Sign in' : 'Create an account'}</button></p>
    </form>
    </div>
    <p className="text-center text-sm text-muted"><Link to="/" className="underline">Continue without an account</Link>. You can solve questions signed out, but your score is not saved.</p>
  </div>;
}
