import { useEffect, useState } from 'react';
import { C, FONT_BODY } from '../theme';
import { PrimaryButton, GhostButton } from '../components/ui/Actions';
import { useAuth } from '../lib/auth/AuthProvider';
import { securityApi } from '../lib/api/security';

const eventLabels = {
  login_success: 'تسجيل الدخول', login_failed: 'محاولة دخول غير ناجحة', mfa_failed: 'رمز تحقق غير صحيح',
  password_changed: 'تغيير كلمة المرور', recovery_requested: 'طلب رابط استعادة', recovery_completed: 'استعادة الحساب',
  mfa_enabled: 'تفعيل المصادقة الثنائية', mfa_recovery_used: 'استخدام رمز استعادة',
  session_revoked: 'إلغاء جلسة', account_configured: 'تفعيل إدارة الحساب', access_denied: 'محاولة وصول غير مصرح بها',
  support_grant: 'منح صلاحية مؤقتة', support_grant_revoked: 'إلغاء صلاحية الدعم',
  support_data_viewed: 'عرض ملخص البيانات', support_data_denied: 'رفض الوصول إلى البيانات', diagnostics_viewed: 'عرض التشخيصات',
};
const labels = { clients: 'العملاء', projects: 'المشاريع', invoices: 'الفواتير', payments: 'الدفعات', expenses: 'المصاريف', documents: 'المستندات' };
const inputStyle = { background: C.paper, border: '1px solid '+C.border, color: C.ink };
function Field({ label, ...props }) {
  return <label className="block text-sm font-medium">{label}<input {...props} dir="ltr" className="mt-1 w-full p-2.5 rounded-md" style={inputStyle}/></label>;
}
export function AccountSecurity({ standalone = false }) {
  const { session, logout } = useAuth();
  const [info, setInfo] = useState(null);
  const [diag, setDiag] = useState(null);
  const [counts, setCounts] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState('');
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [otp, setOtp] = useState('');
  const [secret, setSecret] = useState('');
  const [codes, setCodes] = useState([]);
  const [duration, setDuration] = useState(30);
  const [mustLogout, setMustLogout] = useState(false);

  async function refresh() {
    const data = await securityApi.account();
    setInfo(data);
    setCounts(null);
    if (standalone) setDiag(await securityApi.diagnostics());
  }
  useEffect(() => {
    let active = true;
    securityApi.account().then(data => { if (active) setInfo(data); }).catch(e => { if (active) setErr(e.message); });
    if (standalone) securityApi.diagnostics().then(data => { if (active) setDiag(data); }).catch(e => { if (active) setErr(e.message); });
    return () => { active = false; };
  }, [standalone]);
  // Never keep sensitive temporary summaries visible beyond grant expiry; refresh on focus.
  useEffect(() => {
    if (!standalone) return undefined;
    const clear = () => setCounts(null);
    const timer = setInterval(clear, 30000);
    window.addEventListener('blur', clear);
    return () => { clearInterval(timer); window.removeEventListener('blur', clear); };
  }, [standalone]);
  function open(next) {
    setCurrent(''); setPassword(''); setConfirmation(''); setOtp(''); setSecret(''); setErr(''); setView(next);
  }
  async function run(work) {
    setBusy(true); setErr('');
    try { await work(); } catch (e) { setErr(e.message || 'تعذر إكمال الطلب.'); }
    finally { setBusy(false); }
  }
  if (!session?.user?.role) return null;
  return <section dir="rtl" className="os-surface p-5 sm:p-7 space-y-5 min-w-0 mb-5" style={{ background: C.card, color: C.ink, border: '1px solid '+C.border, borderRadius: 8 }}>
    <div className="flex flex-wrap justify-between gap-2">
      <h2 className="text-lg font-semibold">الحساب والأمان</h2>
      <GhostButton disabled={busy} onClick={() => run(refresh)}>تحديث</GhostButton>
    </div>
    {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
    {!info ? <p className="text-sm">جارٍ تحميل الحساب…</p> : <>
      <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
        <strong>{info.role === 'owner' ? 'مالك النظام' : 'الدعم الفني'}</strong><span dir="ltr">{info.email}</span>
        <span>آخر دخول: {info.last_login_at || '—'}</span>
        <span>المصادقة الثنائية: {info.mfa_enabled ? 'مفعّلة' : 'غير مفعّلة'}</span>
      </div>
      {!mustLogout && <div className="flex flex-wrap gap-2">
        <GhostButton onClick={() => open('password')}>تغيير كلمة المرور</GhostButton>
        {info.role === 'owner' && !info.mfa_enabled && <GhostButton onClick={() => open('mfa')}>تفعيل المصادقة الثنائية</GhostButton>}
      </div>}
      {codes.length > 0 && <div className="p-4 border rounded-md space-y-3"><strong>احفظ رموز الاستعادة. لن تظهر مرة أخرى.</strong><pre dir="ltr" className="whitespace-pre-wrap break-all">{codes.join('\n')}</pre><PrimaryButton onClick={() => { setCodes([]); logout(); }}>حفظت الرموز — تسجيل الدخول مجدداً</PrimaryButton></div>}
      {view && !mustLogout && <form className="p-4 border rounded-md space-y-3" onSubmit={e => {
        e.preventDefault();
        run(async () => {
          const base = { current_password: current, one_time_password: otp || undefined };
          if (view === 'password') { await securityApi.password({ ...base, password, password_confirmation: confirmation }); await logout(); return; }
          if (view === 'mfa') {
            if (!secret) { const r = await securityApi.startMfa(base); setSecret(r.secret); return; }
            const r = await securityApi.finishMfa({ ...base, code: otp }); setCodes(r.recovery_codes); setMustLogout(true); setCurrent(''); setSecret(''); return;
          }
          if (view === 'grant') { await securityApi.grant({ ...base, minutes: Number(duration) }); open(''); await refresh(); }
        });
      }}>
        <Field label="كلمة المرور الحالية" type="password" required autoComplete="current-password" value={current} onChange={e => setCurrent(e.target.value)}/>
        {view === 'password' && <>
          <Field label="كلمة المرور الجديدة" type="password" required minLength={12} autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)}/>
          <Field label="تأكيد كلمة المرور" type="password" required autoComplete="new-password" value={confirmation} onChange={e => setConfirmation(e.target.value)}/>
        </>}
        {view === 'mfa' && secret && <div className="text-sm"><p>أدخل المفتاح في تطبيق المصادقة:</p><code dir="ltr" className="break-all select-all">{secret}</code></div>}
        {(info.mfa_enabled || (view === 'mfa' && secret)) && <Field label="رمز التحقق أو الاستعادة" autoComplete="one-time-code" required value={otp} onChange={e => setOtp(e.target.value)}/>}
        {view === 'grant' && <label className="block text-sm">مدة السماح (دقائق)<select className="w-full border rounded-md p-2 mt-1" value={duration} onChange={e => setDuration(e.target.value)}>{[15,30,60,120].map(n => <option key={n} value={n}>{n}</option>)}</select></label>}
        <div className="flex flex-wrap gap-2"><PrimaryButton type="submit" disabled={busy || (view === 'password' && password !== confirmation)}>{busy ? 'جارٍ التنفيذ…' : view === 'mfa' && !secret ? 'إعداد' : 'تأكيد'}</PrimaryButton><GhostButton onClick={() => open('')}>إلغاء</GhostButton></div>
      </form>}
      {info.support && <div className="border-t pt-4 space-y-2 text-sm">
        <h3 className="font-semibold">الدعم الفني</h3>
        <p dir="ltr">{info.support.email}</p><p>الدعم يرى تشخيصات النظام فقط. السماح المؤقت يتيح أعداد السجلات، دون تفاصيل أو مبالغ أو تعديل.</p>
        <p>{info.grant ? 'تنتهي الصلاحية: '+info.grant.expires_at : 'لا يوجد سماح مؤقت نشط'}</p>
        <div className="flex gap-2 flex-wrap"><PrimaryButton onClick={() => open('grant')}>منح صلاحية مؤقتة</PrimaryButton>{info.grant && <GhostButton onClick={() => run(async () => { await securityApi.revokeGrant(); await refresh(); })}>إلغاء الصلاحية الآن</GhostButton>}</div>
      </div>}
      {standalone && <div className="border-t pt-4 space-y-3 text-sm">
        <h3 className="font-semibold">تشخيص النظام</h3>
        {diag && <dl className="grid grid-cols-2 gap-3">
          <dt>واجهة الخادم</dt><dd>{diag.api}</dd><dt>قاعدة البيانات</dt><dd>{diag.database}</dd><dt>التخزين</dt><dd>{diag.storage}</dd><dt>عمليات الخلفية الفاشلة</dt><dd>{diag.failed_jobs}</dd><dt>آخر نسخة احتياطية</dt><dd>{diag.last_backup?.status || '—'}</dd>
        </dl>}
        <GhostButton onClick={() => run(async () => { setCounts(null); setCounts(await securityApi.supportData()); })}>عرض ملخص السجلات (بإذن المالك)</GhostButton>
        {counts && <div>{Object.entries(counts.counts).map(([key, n]) => <p key={key}>{labels[key]}: {n}</p>)}<p>حتى: {counts.expires_at}</p></div>}
      </div>}
      <div className="border-t pt-4 space-y-2">
        <h3 className="font-semibold">الأجهزة والجلسات</h3>
        {info.sessions.map(s => <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 text-sm py-2 border-b">
          <span>{s.device}{s.current ? ' · هذا الجهاز' : ''} · {s.last_seen_at}</span>
          <GhostButton disabled={busy} onClick={() => run(async () => { await securityApi.revokeSession(s.id); if (s.current) await logout(); else await refresh(); })}>إنهاء الجلسة</GhostButton>
        </div>)}
      </div>
      <div className="border-t pt-4 space-y-2">
        <h3 className="font-semibold">النشاط الأمني</h3>
        <div className="max-h-64 overflow-auto">{info.events.map((e, i) => <div key={i} className="text-xs flex flex-wrap gap-x-3 py-2 border-b"><strong>{eventLabels[e.action] || e.action}</strong><span>{e.role === 'support' ? 'الدعم الفني' : 'المالك'}</span><span>{e.created_at}</span><span>{e.success ? 'تم' : 'مرفوض'}</span></div>)}</div>
      </div>
    </>}
  </section>;
}
export function SupportWorkspace() {
  const { logout } = useAuth();
  return <main dir="rtl" className="h-dvh overflow-auto p-4 sm:p-10" style={{ background: C.paper, color: C.ink, fontFamily: FONT_BODY }}>
    <div className="max-w-4xl mx-auto"><header className="flex items-center justify-between mb-5 gap-3"><div><strong>ODAY OS</strong><h1 className="text-xl font-bold">الدعم الفني</h1></div><GhostButton onClick={logout}>تسجيل الخروج</GhostButton></header><AccountSecurity standalone/></div>
  </main>;
}
