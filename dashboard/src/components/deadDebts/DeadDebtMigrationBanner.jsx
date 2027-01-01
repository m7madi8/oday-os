import { useMemo, useState } from 'react';
import { Cloud } from 'lucide-react';
import { C, RADIUS } from '../../theme';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { GhostButton, PrimaryButton } from '../ui/Actions';
import {
  archiveLegacyLocalDeadDebts,
  mergeDeadDebtLists,
  readLegacyLocalDeadDebts,
} from '../../lib/deadDebts/deadDebtLegacy';

/**
 * @param {{
 *   serverRows: Array,
 *   onMerged: (rows: Array) => Promise<void>,
 *   onDismissLegacy: () => void,
 * }} props
 */
export function DeadDebtMigrationBanner({ serverRows, onMerged, onDismissLegacy }) {
  const legacyRows = useMemo(() => readLegacyLocalDeadDebts(), []);
  const [pendingMerge, setPendingMerge] = useState(false);
  const [pendingDismiss, setPendingDismiss] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!legacyRows.length) return null;

  return (
    <>
      <div
        className="os-dead-debts-migrate print-hide"
        style={{
          background: C.card,
          border: `1px solid ${C.border}`,
          borderRadius: RADIUS.md,
          padding: '14px 16px',
          marginBottom: 12,
        }}
      >
        <div className="flex gap-3 items-start flex-wrap">
          <Cloud size={20} aria-hidden="true" style={{ color: C.inkSoft, marginTop: 2 }} />
          <div className="flex-1 min-w-[200px]">
            <p className="text-sm font-semibold" style={{ color: C.ink }}>
              سجلات ديون ميتة على هذا الجهاز فقط
            </p>
            <p className="text-sm mt-1" style={{ color: C.inkSoft }}>
              وُجد {legacyRows.length} سجلًا قديمًا في التخزين المحلي قبل المزامنة المركزية.
              يمكنك دمجها مع السحابة (موصى به) أو أرشفتها محليًا بعد الموافقة — لن يُحذف شيء دون تأكيدك.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <PrimaryButton type="button" onClick={() => setPendingMerge(true)}>
              دمج مع السحابة
            </PrimaryButton>
            <GhostButton type="button" onClick={() => setPendingDismiss(true)}>
              الإبقاء على السحابة فقط
            </GhostButton>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={pendingMerge}
        title="دمج الديون الميتة؟"
        body={`سيتم دمج ${legacyRows.length} سجلًا محليًا مع ${serverRows.length} سجل على الخادم، مع تجنّب التكرار، ثم حفظ النتيجة مركزيًا.`}
        confirmLabel="دمج وحفظ"
        loading={busy}
        onCancel={() => setPendingMerge(false)}
        onConfirm={async () => {
          setBusy(true);
          try {
            const merged = mergeDeadDebtLists(serverRows, legacyRows);
            await onMerged(merged);
            archiveLegacyLocalDeadDebts(legacyRows);
            setPendingMerge(false);
            window.location.reload();
          } finally {
            setBusy(false);
          }
        }}
      />

      <ConfirmDialog
        open={pendingDismiss}
        title="تجاهل النسخة المحلية؟"
        body="سيُحفظ نسخ احتياطي من السجلات المحلية على هذا المتصفح فقط، ولن تُدمج مع السحابة. استخدم هذا إذا كانت السحابة هي المصدر الصحيح."
        confirmLabel="أرشف محليًا"
        danger
        loading={busy}
        onCancel={() => setPendingDismiss(false)}
        onConfirm={async () => {
          setBusy(true);
          try {
            archiveLegacyLocalDeadDebts(legacyRows);
            setPendingDismiss(false);
            onDismissLegacy();
            window.location.reload();
          } finally {
            setBusy(false);
          }
        }}
      />
    </>
  );
}