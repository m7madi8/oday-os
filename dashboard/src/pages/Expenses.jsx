import { useMemo, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Package, Plus, Search } from 'lucide-react';
import { createExpense, listExpenses, updateExpense } from '../lib/api/expenses';
import { collectAllPages } from '../lib/api/listAll';
import { listProjects } from '../lib/api/projects';
import { resolveExpenseCategoryId } from '../lib/expenses/resolveExpenseCategoryId';
import { ProjectSelect } from '../components/documents/ProjectSelect';
import { invalidateFinance, keys } from '../lib/query';
import { C, FONT_HEAD, MONTHS, YEARS, money } from '../theme';
import { canUser } from '../lib/permissions';
import { todayIso } from '../lib/labels';
import { useAuth } from '../lib/auth/AuthProvider';
import { Sheet } from '../components/ui/Sheet';
import { ErrorState, LoadingBlock, PrimaryButton } from '../components/ui/Actions';
import { TextInput } from '../components/settings/Fields';
import { parseDecimalAmount } from '../lib/money/decimalAmount';
import { showToast } from '../lib/toast';
import { RecordActionsMenu, RecordStatusToggle } from '../components/records/RecordActionsMenu';
import {
  EXPENSE_TYPE_OPTIONS,
  expenseKind,
  filterExpenses,
  sumExpenseAmounts,
} from '../lib/expenses/expenseFilters';

const ICON = 1.5;

function FilterField({ label, children }) {
  return (
    <label className="os-projects-field">
      <span className="os-projects-field__label">{label}</span>
      {children}
    </label>
  );
}

function typeLabel(row) {
  return expenseKind(row) === 'project' ? 'مشروع' : 'مكتب';
}

export function Expenses({ hidden, expenseCategories = [] }) {
  const { session } = useAuth();
  const [search, setSearch] = useState('');
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [month, setMonth] = useState('all');
  const [type, setType] = useState('all');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [detail, setDetail] = useState(null);
  const [recordStatus, setRecordStatus] = useState('active');
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [projectId, setProjectId] = useState('');
  const [categoryName, setCategoryName] = useState('');
  const createKey = useRef('');

  const projects = useQuery({
    queryKey: keys.projects('expense-form'),
    queryFn: () => listProjects({ per_page: 200, include: 'client' }),
  });

  const query = useQuery({
    queryKey: keys.expenses(`all-list:${recordStatus}`),
    queryFn: () => collectAllPages(listExpenses, {
      per_page: 200,
      include: 'project,category',
      status: recordStatus === 'archived' ? 'archived' : 'active',
    }),
  });

  const allRows = query.data?.data || [];
  const filtered = useMemo(
    () => filterExpenses(allRows, { year, month, type, search }),
    [allRows, year, month, type, search],
  );
  const totalAmount = useMemo(() => sumExpenseAmounts(filtered), [filtered]);

  const canCreate = canUser(session?.user, 'create_expense');
  const total = allRows.length;
  const shown = filtered.length;

  const mutation = useMutation({
    mutationFn: async () => {
      const parsed = parseDecimalAmount(amount);
      if (!parsed) return Promise.reject(new Error('المبلغ غير صالح'));
      const expenseCategoryId = categoryName
        ? await resolveExpenseCategoryId(categoryName)
        : undefined;
      const payload = {
        amount: parsed,
        date: editing?.date || todayIso(),
        public_notes: notes,
        project_id: projectId || undefined,
        expense_category_id: expenseCategoryId,
      };
      if (editing) return updateExpense(editing.id, payload, editing.oday_record_version);
      if (!createKey.current) {
        createKey.current = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `exp-${Date.now()}`;
      }
      return createExpense(payload, createKey.current);
    },
    onSuccess: async () => {
      await invalidateFinance();
      setOpen(false);
      setEditing(null);
      setAmount('');
      setNotes('');
      setProjectId('');
      setCategoryName('');
      createKey.current = '';
      showToast(editing ? 'تم تحديث المصروف' : 'تم حفظ المصروف', 'ok');
    },
    onError: (error) => showToast(error.message, 'error'),
  });

  function openCreate() {
    setEditing(null);
    setAmount('');
    setNotes('');
    setProjectId('');
    setCategoryName('');
    setOpen(true);
  }

  return (
    <div className="os-projects min-w-0">
      <header className="os-projects-header">
        <div className="os-projects-header__copy">
          <h2 className="os-projects-header__title" style={{ fontFamily: FONT_HEAD }}>
            المصاريف
          </h2>
          <p className="os-projects-header__sub">مصاريف المكتب والمشاريع</p>
        </div>
        {canCreate ? (
          <PrimaryButton type="button" onClick={openCreate} className="os-projects-header__cta">
            <Plus size={18} strokeWidth={ICON} aria-hidden="true" />
            مصروف جديد
          </PrimaryButton>
        ) : null}
      </header>

      <div className="os-projects-panel os-expenses-filters">
        <div className="os-expenses-filters__grid">
          <RecordStatusToggle value={recordStatus} onChange={setRecordStatus} />
          <FilterField label="النوع">
            <select className="os-projects-select" value={type} onChange={(e) => setType(e.target.value)}>
              {EXPENSE_TYPE_OPTIONS.map((item) => (
                <option key={item.id} value={item.id}>{item.label}</option>
              ))}
            </select>
          </FilterField>
          <FilterField label="السنة">
            <select className="os-projects-select" value={year} onChange={(e) => setYear(e.target.value)}>
              <option value="all">كل السنوات</option>
              {YEARS.map((y) => (
                <option key={y} value={String(y)}>{y}</option>
              ))}
            </select>
          </FilterField>
          <FilterField label="الشهر">
            <select className="os-projects-select" value={month} onChange={(e) => setMonth(e.target.value)}>
              <option value="all">كل الشهور</option>
              {MONTHS.map((label, index) => (
                <option key={label} value={String(index + 1)}>{label}</option>
              ))}
            </select>
          </FilterField>
        </div>
        <div className="os-expenses-total" aria-live="polite">
          <span>الإجمالي:</span>
          <strong className="os-num">{money(totalAmount, hidden)}</strong>
        </div>
      </div>

      <div className="os-projects-panel os-projects-toolbar">
        <div className="os-projects-toolbar__title">
          <span className="os-projects-toolbar__dot" aria-hidden="true" />
          <div>
            <strong>المصاريف</strong>
            <span className="os-projects-toolbar__count">
              عرض {shown} من {total} مصروف
            </span>
          </div>
        </div>
        <label className="os-projects-search">
          <Search size={18} strokeWidth={ICON} aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث في البيان أو المشروع…"
            aria-label="بحث في المصاريف"
          />
        </label>
        <span className="os-projects-badge os-num" aria-label={`${shown} من ${total}`}>
          {shown}/{total}
        </span>
      </div>

      <div className="os-projects-panel os-projects-body">
        {query.isLoading ? <LoadingBlock /> : null}
        {query.isError ? (
          <ErrorState error={query.error} message={query.error?.message} onRetry={() => query.refetch()} />
        ) : null}

        {!query.isLoading && !query.isError && filtered.length === 0 ? (
          <div className="os-projects-empty">
            <span className="os-projects-empty__icon" aria-hidden="true">
              <Package size={32} strokeWidth={1.25} />
            </span>
            <p className="os-projects-empty__title">ما في مصاريف مطابقة</p>
            <p className="os-projects-empty__body">
              سجّل مصاريف المكتب والمشاريع لتتبعها
            </p>
            {canCreate ? (
              <PrimaryButton type="button" onClick={openCreate} className="mt-4">
                <Plus size={16} strokeWidth={ICON} aria-hidden="true" />
                مصروف جديد
              </PrimaryButton>
            ) : null}
          </div>
        ) : null}

        {!query.isLoading && !query.isError && filtered.length > 0 ? (
          <div className="os-projects-rows" role="list">
            <div className="os-projects-row os-projects-row--head os-projects-row--expenses" aria-hidden="true">
              <span>التاريخ</span>
              <span>البيان</span>
              <span>النوع</span>
              <span>المشروع</span>
              <span>المبلغ</span>
              <span />
            </div>
            {filtered.map((row) => (
              <div key={row.id} role="listitem" className="os-projects-row os-projects-row--expenses">
                <span className="os-projects-row__muted">{row.date || '—'}</span>
                <span className="os-projects-row__name">
                  {row.public_notes || row.private_notes || row.number || '—'}
                </span>
                <span>
                  <span className="os-expense-type-pill">{typeLabel(row)}</span>
                </span>
                <span className="os-projects-row__muted">
                  {row.project?.name || '—'}
                  {row.category?.name ? ` · ${row.category.name}` : ''}
                </span>
                <span className="os-num">{money(row.amount || 0, hidden)}</span>
                <RecordActionsMenu
                  entity="expense"
                  record={row}
                  onView={() => setDetail(row)}
                  onEdit={() => {
                    setEditing(row);
                    setAmount(String(row.amount || ''));
                    setNotes(row.public_notes || row.private_notes || '');
                    setProjectId(row.project_id || row.project?.id || '');
                    setCategoryName(row.category?.name || '');
                    setOpen(true);
                  }}
                />
              </div>
            ))}
          </div>
        ) : null}
      </div>

      <Sheet open={!!detail} title="تفاصيل المصروف" onClose={() => setDetail(null)}>
        {detail ? (
          <div className="space-y-3">
            <p className="text-lg font-semibold" style={{ color: C.ink }}>
              {detail.public_notes || detail.number || 'مصروف'}
            </p>
            <p style={{ color: C.inkSoft }}>{detail.date || '—'}</p>
            <p style={{ color: C.inkSoft }}>المشروع: {detail.project?.name || '—'}</p>
            <p style={{ color: C.inkSoft }}>الفئة: {detail.category?.name || '—'}</p>
            <p className="os-num">{money(detail.amount || 0, hidden)}</p>
          </div>
        ) : null}
      </Sheet>
      <Sheet open={open} title={editing ? 'تعديل المصروف' : 'إضافة مصروف'} onClose={() => { setOpen(false); setEditing(null); }}>
        <label className="block">
          <span className="block text-base mb-1.5" style={{ color: C.inkSoft }}>المشروع (اختياري)</span>
          <ProjectSelect
            projects={projects.data?.data || []}
            value={projectId}
            onChange={setProjectId}
            placeholder="مصروف مكتب عام"
          />
        </label>
        <label className="block">
          <span className="block text-base mb-1.5" style={{ color: C.inkSoft }}>فئة المصروف</span>
          <select
            className="os-projects-select w-full"
            value={categoryName}
            onChange={(e) => setCategoryName(e.target.value)}
          >
            <option value="">بدون فئة</option>
            {expenseCategories.map((row) => (
              <option key={row.id} value={row.name}>{row.name}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="block text-base mb-1.5" style={{ color: C.inkSoft }}>المبلغ</span>
          <TextInput value={amount} onChange={(event) => setAmount(event.target.value)} className="tabular-nums" />
        </label>
        <label className="block">
          <span className="block text-base mb-1.5" style={{ color: C.inkSoft }}>البيان</span>
          <TextInput value={notes} onChange={(event) => setNotes(event.target.value)} />
        </label>
        <PrimaryButton disabled={!amount || mutation.isPending} loading={mutation.isPending} onClick={() => mutation.mutate()}>
          حفظ المصروف
        </PrimaryButton>
      </Sheet>
    </div>
  );
}
