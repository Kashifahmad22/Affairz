import * as React from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { apiRequest } from '../lib/api';
import { BackButton } from '../components/BackButton';
import { safeNext, useSession } from '../lib/session';

type Reply = { token: string; user: { role: string; name: string } };

/** One page for both: "Sign in" for returning students and "Create account" for new ones. New accounts are always students. */
export function Login({ initialMode }: { initialMode?: 'signin' | 'signup' } = {}) {
  const location = useLocation();
  const navigate = useNavigate();
  const session = useSession();
  const [params] = useSearchParams();
  const [mode, setMode] = React.useState<'signin' | 'signup'>(initialMode ?? (location.pathname === '/signup' ? 'signup' : 'signin'));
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
      navigate(response.data.user.role === 'ADMIN' && next === '/' ? '/admin' : next, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : signup ? 'Could not create your account. Try again.' : 'Could not sign in. Try again.');
    } finally { setBusy(false); }
  }

  const tab = (value: 'signin' | 'signup', label: string) => <button type="button" role="tab" aria-selected={mode === value} onClick={() => { setMode(value); setError(''); }} className={`min-h-[44px] flex-1 rounded-full text-sm font-semibold ${mode === value ? 'bg-pen text-on-accent' : 'text-slate-700'}`}>{label}</button>;
  return <div lang="en" className="mx-auto max-w-md space-y-5">
    <BackButton to="/" where="home" />
    <div><h1>{signup ? 'Create your account' : 'Welcome back'}</h1><p className="mt-2 text-slate-600">{signup ? 'Save your score, keep a daily streak and see your progress by subject. It is free.' : 'Sign in to continue your streak and see your progress.'}</p></div>
    <div role="tablist" aria-label="Account" className="flex gap-1 rounded-full border border-line bg-surface p-1">{tab('signin', 'Sign in')}{tab('signup', 'Create account')}</div>
    <form onSubmit={submit} className="card space-y-4 p-5 md:p-6" noValidate={false}>
      {signup && <label className="block"><span className="text-sm font-medium">Your name</span><input required minLength={2} maxLength={80} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className="field mt-1 w-full" /></label>}
      <label className="block"><span className="text-sm font-medium">Email</span><input required type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} className="field mt-1 w-full" /></label>
      <label className="block"><span className="text-sm font-medium">Password{signup && <span className="font-normal text-slate-600"> (at least 8 characters)</span>}</span>
        <span className="relative mt-1 block"><input required minLength={signup ? 8 : undefined} type={show ? 'text' : 'password'} autoComplete={signup ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} className="field w-full pr-20" /><button type="button" onClick={() => setShow((v) => !v)} aria-pressed={show} className="absolute right-1 top-1/2 min-h-[40px] -translate-y-1/2 rounded-full px-3 text-sm font-medium text-pen">{show ? 'Hide' : 'Show'}</button></span></label>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-red-700">{error}</p>}
      <button disabled={busy} className="btn-primary w-full disabled:opacity-60">{busy ? (signup ? 'Creating your account…' : 'Signing in…') : signup ? 'Create account' : 'Sign in'}</button>
      <p className="text-center text-sm text-slate-600">{signup ? 'Already have an account?' : 'New here?'} <button type="button" onClick={() => { setMode(signup ? 'signin' : 'signup'); setError(''); }} className="font-medium text-pen underline">{signup ? 'Sign in' : 'Create an account'}</button></p>
    </form>
    <p className="text-center text-sm text-slate-600"><Link to="/" className="underline">Continue without an account</Link>. You can solve questions signed out, but your score is not saved.</p>
  </div>;
}
