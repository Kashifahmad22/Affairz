import * as React from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../../lib/api';
import { useMe } from '../../lib/session';
import { Button } from '../../ui/Button';
import { DISABLE_REASONS, dayText, type UserSummary } from './usersModel';

/**
 * Disable or re-enable the selected account. Disabling asks first, says what will happen, and takes an optional reason from a fixed list. The
 * server refuses disabling yourself and the last active admin; this screen hides the button for your own account and shows the server's words
 * for anything else it refuses.
 */
export function AccountActions({ summary }: { summary: UserSummary }) {
  const { user } = summary;
  const me = useMe();
  const client = useQueryClient();
  const trigger = React.useRef<HTMLButtonElement>(null);
  const [confirming, setConfirming] = React.useState(false);
  const [reason, setReason] = React.useState('');
  const [notice, setNotice] = React.useState('');
  const disabled = Boolean(user.disabledAt);
  const mutation = useMutation({
    mutationFn: (disable: boolean) => apiRequest(`/admin/users/${user.id}/${disable ? 'disable' : 'enable'}`, { method: 'POST', body: JSON.stringify(disable && reason ? { reason } : {}) }),
    onSuccess: async (_result, disable) => {
      setConfirming(false); setReason('');
      setNotice(disable ? `${user.name} is disabled.` : `${user.name} can sign in again.`);
      await Promise.all(['admin-user-summary', 'admin-users', 'admin-audit-log'].map((key) => client.invalidateQueries({ queryKey: [key] })));
    },
  });
  // After the confirmation closes (cancel or done) focus returns to the button, never on first showing.
  const wasConfirming = React.useRef(false);
  React.useEffect(() => { if (wasConfirming.current && !confirming) trigger.current?.focus({ preventScroll: true }); wasConfirming.current = confirming; }, [confirming, disabled]);

  const own = me.data?.id === user.id;
  const stateLine = disabled
    ? <p className="rounded-control bg-bad-soft p-3 text-sm text-bad"><strong>Disabled</strong> since {dayText(user.disabledAt)}. This account cannot sign in. Its answers and progress are kept.</p>
    : null;
  return <section aria-labelledby="acct-h" className="space-y-3 border-t border-line pt-3">
    <h4 id="acct-h" className="text-base">Account access</h4>
    {stateLine}
    {own && <p className="text-sm text-muted">This is your own account, so it cannot be disabled here.</p>}
    {!own && me.data && !confirming && <Button ref={trigger} variant={disabled ? 'secondary' : 'danger'} onClick={() => { setNotice(''); mutation.reset(); setConfirming(true); }}>{disabled ? 'Re-enable this account' : 'Disable this account'}</Button>}
    {!own && confirming && <div role="group" aria-labelledby="acct-confirm" className="space-y-3 rounded-control border border-edge bg-surface p-3">
      <p id="acct-confirm" className="font-medium">{disabled ? `Let ${user.name} sign in again?` : `Disable ${user.name}?`}</p>
      <p className="text-sm text-muted">{disabled ? 'They can sign in and use the app again straight away.' : 'They are signed out on their next request and cannot sign in. Their answers, saved items and progress are kept. You can re-enable the account later. This is recorded in the audit log.'}</p>
      {!disabled && <label className="block text-sm"><span className="font-medium">Reason (optional)</span>
        <select value={reason} onChange={(event) => setReason(event.target.value)} className="field mt-1 block"><option value="">No reason given</option>{DISABLE_REASONS.map((item) => <option key={item.code} value={item.code}>{item.label}</option>)}</select></label>}
      <div className="flex flex-wrap gap-2">
        <Button variant={disabled ? 'primary' : 'danger'} disabled={mutation.isPending} onClick={() => mutation.mutate(!disabled)}>{mutation.isPending ? 'Saving…' : disabled ? 'Re-enable' : 'Disable'}</Button>
        <Button variant="secondary" disabled={mutation.isPending} onClick={() => { mutation.reset(); setConfirming(false); }}>Cancel</Button>
      </div>
    </div>}
    {mutation.isError && <p role="alert" className="rounded-control bg-bad-soft p-3 text-sm text-bad">{mutation.error instanceof Error ? mutation.error.message : 'Could not change this account.'}</p>}
    <p role="status" className="text-sm">{notice}</p>
  </section>;
}
