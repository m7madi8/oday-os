import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Archive, Ban, Eye, MoreVertical, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import { actOnRecord, inspectRecord } from '../../lib/api/management';
import { invalidateFinance, keys } from '../../lib/query';
import { showToast } from '../../lib/toast';
import { C } from '../../theme';
import { ConfirmDialog } from '../ui/ConfirmDialog';

const ACTION_META = {
  view: { label: 'عرض التفاصيل', icon: Eye },
  edit: { label: 'تعديل', icon: Pencil },
  archive: { label: 'أرشفة', icon: Archive },
  restore: { label: 'استعادة من الأرشيف', icon: RotateCcw },
  delete: { label: 'حذف', icon: Trash2, danger: true },
  cancel: { label: 'إلغاء العملية المالية', icon: Ban, danger: true },
};

const CONFIRM = {
  archive: {
    title: 'أرشفة السجل؟',
    body: 'سيختفي من القوائم النشطة ويمكن استرجاعه لاحقاً. لن تُحذف البيانات المالية المرتبطة.',
    confirmLabel: 'أرشفة',
  },
  restore: {
    title: 'استعادة من الأرشيف؟',
    body: 'سيعود السجل إلى القوائم النشطة.',
    confirmLabel: 'استعادة',
  },
  delete: {
    title: 'حذف السجل؟',
    body: 'الحذف نهائي للسجلات غير المستخدمة فقط. لن يُحذف أي سجل مالي مرتبط صامتًا.',
    confirmLabel: 'حذف',
    danger: true,
  },
  cancel: {
    title: 'إلغاء العملية المالية؟',
    body: 'سيُعاد احتساب الأرصدة مع الإبقاء على التاريخ المالي وسعر الصرف الأصلي.',
    confirmLabel: 'إلغاء العملية',
    danger: true,
    reasonRequired: true,
  },
};

export function RecordStatusToggle({ value, onChange }) {
  return (
    <div className="os-projects-view-toggle" role="group" aria-label="حالة السجلات">
      <button type="button" className={value !== 'archived' ? 'is-active' : ''} onClick={() => onChange('active')}>
        النشطة
      </button>
      <button type="button" className={value === 'archived' ? 'is-active' : ''} onClick={() => onChange('archived')}>
        الأرشيف
      </button>
    </div>
  );
}

export function RecordActionsMenu({ entity, record, onView, onEdit, extra = [] }) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(null);
  const rootRef = useRef(null);
  const recordId = record?.id;
  const inspect = useQuery({
    queryKey: keys.managementInspect(entity, recordId),
    queryFn: () => inspectRecord(entity, recordId),
    enabled: Boolean(open && entity && recordId),
  });

  const mutation = useMutation({
    mutationFn: ({ action, reason }) =>
      actOnRecord(entity, recordId, action, {
        reason,
        expectedUpdatedAt: inspect.data?.data?.updated_at ?? record?.updated_at,
      }),
    onSuccess: async (payload) => {
      await invalidateFinance();
      setPending(null);
      setOpen(false);
      showToast(payload?.data?.message || 'تم تنفيذ الإجراء', 'ok');
    },
    onError: (error) => {
      showToast(error.message || 'تعذر تنفيذ الإجراء', 'error');
    },
  });

  useEffect(() => {
    if (!open) return undefined;
    function onDoc(event) {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    }
    function onKey(event) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!recordId) return null;

  const serverActions = inspect.data?.data?.actions || [];
  const allowedIds = new Set(serverActions.map((item) => item.id));
  const items = [
    onView ? { id: 'view' } : null,
    onEdit && allowedIds.has('edit') ? { id: 'edit' } : null,
    ...['archive', 'restore', 'delete', 'cancel']
      .filter((id) => allowedIds.has(id))
      .map((id) => ({ id })),
    ...extra,
  ].filter(Boolean);

  const inspection = inspect.data?.data;
  const confirmCopy = pending ? CONFIRM[pending] : null;

  return (
    <div className="os-record-menu" ref={rootRef} onClick={(event) => event.stopPropagation()}>
      <button
        type="button"
        className="os-icon-btn os-record-menu__trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="إجراءات السجل — أرشفة أو إلغاء مالي"
        onClick={() => setOpen((value) => !value)}
      >
        <MoreVertical size={16} strokeWidth={1.7} aria-hidden="true" />
      </button>
      {open ? (
        <div className="os-record-menu__panel" role="menu">
          {inspect.isLoading ? (
            <p className="os-record-menu__hint">جارِ التحقق…</p>
          ) : inspect.isError ? (
            <p className="os-record-menu__hint">{inspect.error?.message || 'تعذر تحميل الإجراءات'}</p>
          ) : items.length === 0 ? (
            <p className="os-record-menu__hint">لا إجراءات متاحة</p>
          ) : (
            items.map((item) => {
              const meta = ACTION_META[item.id] || { label: item.label, icon: item.icon };
              const Icon = meta.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  className={`os-record-menu__item${meta.danger ? ' is-danger' : ''}`}
                  onClick={() => {
                    if (item.id === 'view') {
                      setOpen(false);
                      onView?.(record, inspection);
                      return;
                    }
                    if (item.id === 'edit') {
                      setOpen(false);
                      onEdit?.(record, inspection);
                      return;
                    }
                    if (item.onSelect) {
                      setOpen(false);
                      item.onSelect(record);
                      return;
                    }
                    setPending(item.id);
                  }}
                >
                  {Icon ? <Icon size={15} strokeWidth={1.7} aria-hidden="true" /> : null}
                  {meta.label || item.label}
                </button>
              );
            })
          )}
          {inspection?.delete_blocked_reason && !allowedIds.has('delete') ? (
            <p className="os-record-menu__hint">{inspection.delete_blocked_reason}</p>
          ) : null}
        </div>
      ) : null}

      <ConfirmDialog
        open={Boolean(pending)}
        title={confirmCopy?.title}
        body={(
          <>
            <p>{confirmCopy?.body}</p>
            {inspection?.label ? <p style={{ color: C.ink }}>السجل: {inspection.label}</p> : null}
            {pending === 'delete' && inspection?.dependents?.length ? (
              <ul className="list-disc ps-5">
                {inspection.dependents.map((dep) => (
                  <li key={dep.type}>{dep.label}: {dep.count}</li>
                ))}
              </ul>
            ) : null}
          </>
        )}
        confirmLabel={confirmCopy?.confirmLabel}
        danger={confirmCopy?.danger}
        reasonRequired={confirmCopy?.reasonRequired}
        loading={mutation.isPending}
        onCancel={() => setPending(null)}
        onConfirm={(reason) => mutation.mutate({ action: pending, reason })}
      />
    </div>
  );
}
