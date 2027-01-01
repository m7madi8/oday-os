import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ScrollText, Search } from 'lucide-react';
import { listManagementAudits } from '../lib/api/management';
import { keys } from '../lib/query';
import { C, FONT_HEAD } from '../theme';
import { ErrorState, LoadingBlock } from '../components/ui/Actions';

const ENTITY_OPTIONS = [
  { id: '', label: 'كل الأنواع' },
  { id: 'client', label: 'عملاء' },
  { id: 'project', label: 'مشاريع' },
  { id: 'invoice', label: 'فواتير' },
  { id: 'payment', label: 'دفعات' },
  { id: 'expense', label: 'مصاريف' },
  { id: 'cheque', label: 'شيكات' },
  { id: 'employee', label: 'موظفون' },
  { id: 'payroll_payment', label: 'صرف رواتب' },
  { id: 'document', label: 'مستندات' },
  { id: 'bank_account', label: 'حسابات بنكية' },
];

const ACTION_OPTIONS = [
  { id: '', label: 'كل الإجراءات' },
  { id: 'archive', label: 'أرشفة' },
  { id: 'restore', label: 'استعادة' },
  { id: 'delete', label: 'حذف' },
  { id: 'cancel', label: 'إلغاء مالي' },
];

function formatWhen(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short' });
}

function summarizeValues(payload) {
  if (!payload || typeof payload !== 'object') return '—';
  const skip = new Set(['id', 'user_id', 'company_id', 'created_at', 'updated_at', 'deleted_at']);
  const parts = Object.entries(payload)
    .filter(([key, value]) => !skip.has(key) && value !== null && value !== undefined && value !== '')
    .slice(0, 6)
    .map(([key, value]) => `${key}: ${value}`);
  return parts.length ? parts.join(' · ') : '—';
}

export function ActivityLog() {
  const [entity, setEntity] = useState('');
  const [action, setAction] = useState('');
  const [search, setSearch] = useState('');

  const query = useQuery({
    queryKey: keys.managementAudits(`${entity}|${action}`),
    queryFn: () => listManagementAudits({ entity, action, per_page: 80 }),
  });

  const rows = useMemo(() => {
    const list = query.data?.data || [];
    const needle = search.trim().toLowerCase();
    if (!needle) return list;
    return list.filter((row) => {
      const hay = [
        row.entity_label,
        row.action_label,
        row.record_id,
        row.user?.name,
        row.reason,
      ].join(' ').toLowerCase();
      return hay.includes(needle);
    });
  }, [query.data, search]);

  return (
    <div className="os-projects min-w-0">
      <header className="os-projects-header">
        <div className="os-projects-header__copy">
          <h2 className="os-projects-header__title" style={{ fontFamily: FONT_HEAD }}>سجل النشاط</h2>
          <p className="os-projects-header__sub">عمليات الإدارة المالية والأرشفة داخل هذا المكتب فقط</p>
        </div>
      </header>

      <div className="os-projects-panel os-projects-filters">
        <label className="os-projects-field">
          <span className="os-projects-field__label">النوع</span>
          <select className="os-projects-select" value={entity} onChange={(event) => setEntity(event.target.value)}>
            {ENTITY_OPTIONS.map((item) => (
              <option key={item.id || 'all'} value={item.id}>{item.label}</option>
            ))}
          </select>
        </label>
        <label className="os-projects-field">
          <span className="os-projects-field__label">الإجراء</span>
          <select className="os-projects-select" value={action} onChange={(event) => setAction(event.target.value)}>
            {ACTION_OPTIONS.map((item) => (
              <option key={item.id || 'all'} value={item.id}>{item.label}</option>
            ))}
          </select>
        </label>
        <label className="os-projects-search">
          <Search size={16} aria-hidden="true" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="ابحث بالمستخدم أو المعرّف…"
            aria-label="بحث في سجل النشاط"
          />
        </label>
      </div>

      <div className="os-projects-panel os-projects-body">
        {query.isLoading ? <LoadingBlock /> : null}
        {query.isError ? (
          <ErrorState error={query.error} message={query.error?.message} onRetry={() => query.refetch()} />
        ) : null}
        {!query.isLoading && !query.isError && rows.length === 0 ? (
          <div className="os-projects-empty">
            <span className="os-projects-empty__icon" aria-hidden="true">
              <ScrollText size={32} strokeWidth={1.25} />
            </span>
            <p className="os-projects-empty__title">لا عمليات إدارية بعد</p>
            <p className="os-projects-empty__body">تظهر هنا الأرشفة والحذف والإلغاءات المالية بعد تنفيذها.</p>
          </div>
        ) : null}
        {!query.isLoading && rows.length > 0 ? (
          <div className="os-projects-rows" role="list">
            <div className="os-projects-row os-projects-row--head os-audit-row" aria-hidden="true">
              <span>الوقت</span>
              <span>المستخدم</span>
              <span>السجل</span>
              <span>الإجراء</span>
              <span>التغيير</span>
            </div>
            {rows.map((row) => (
              <article key={row.id} role="listitem" className="os-projects-row os-audit-row">
                <span className="os-projects-row__muted">{formatWhen(row.created_at)}</span>
                <span>{row.user?.name || '—'}</span>
                <span>
                  <strong>{row.entity_label}</strong>
                  <span className="os-projects-row__muted block tabular-nums" dir="ltr">{row.record_id}</span>
                </span>
                <span>{row.action_label}</span>
                <span className="os-projects-row__muted">
                  {row.reason ? <span className="block">{row.reason}</span> : null}
                  <span className="block">قبل: {summarizeValues(row.before)}</span>
                  <span className="block">بعد: {summarizeValues(row.after)}</span>
                </span>
              </article>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
