import { useEffect, useState } from 'react';
import { C, FONT_BODY } from '../theme';
import { securityApi } from '../lib/api/security';

export function AccountRecovery() {
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token') || '');
  useEffect(() => {
    // Remove bearer recovery secrets from navigation history after capturing them.
    if (token) window.history.replaceState(null, '', '/account-recovery');
  }, [token]);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [complete, setComplete] = useState(false);
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const r = token ? await securityApi.reset({ token, password, password_confirmation: confirmation })
        : await securityApi.requestRecovery(email);
      setPassword(''); setConfirmation('');
      setMessage(r.message); setComplete(true);
    } catch (err) {
      setMessage(err.message || 'تعذر إكمال الطلب.');
    } finally { setBusy(false); }
  }
  return <main dir="rtl" className="min-h-dvh flex items-center justify-center p-5" style={{ background: C.paper, color: C.ink, fontFamily: FONT_BODY }}>
    <section className="os-surface w-full max-w-md p-7 space-y-5" style={{ background: C.card, border: '1px solid '+C.border }}>
      <div className="text-xs tracking-widest">ODAY OS</div>
      <h1 className="text-xl font-bold">{token ? 'تعيين كلمة المرور' : 'استعادة الحساب'}</h1>
      {!complete && <form onSubmit={submit} className="space-y-4">
        {!token ? <label className="block text-sm">البريد الإلكتروني<input dir="ltr" type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} className="w-full border rounded-lg p-3 mt-1" /></label> : <>
          <label className="block text-sm">كلمة المرور الجديدة<input dir="ltr" required minLength={12} type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} className="w-full border rounded-lg p-3 mt-1" /></label>
          <label className="block text-sm">تأكيد كلمة المرور<input dir="ltr" type="password" autoComplete="new-password" required value={confirmation} onChange={e => setConfirmation(e.target.value)} className="w-full border rounded-lg p-3 mt-1" /></label>
        </>}
        <button disabled={busy || (!!token && password !== confirmation)} className="w-full rounded-lg p-3 bg-neutral-900 text-white disabled:opacity-50">{busy ? 'جارٍ التحقق…' : token ? 'حفظ كلمة المرور' : 'إرسال رابط الاستعادة'}</button>
      </form>}
      {message && <p role="status" className="text-sm">{message}</p>}
      <a href="/" className="text-sm underline">العودة لتسجيل الدخول</a>
    </section>
  </main>;
}
