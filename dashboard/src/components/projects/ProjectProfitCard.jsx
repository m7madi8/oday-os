import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { listExpenses } from '../../lib/api/expenses';
import { listPayments } from '../../lib/api/payments';
import { summarizeProjectProfit } from '../../lib/projects/projectProfit';
import { keys } from '../../lib/query';
import { C, FONT_HEAD, RADIUS, money } from '../../theme';
import { LoadingBlock } from '../ui/Actions';

/**
 * @param {{ projectId: string|number, hidden?: boolean, year?: number }} props
 */
export function ProjectProfitCard({ projectId, hidden, year }) {
  const reportYear = year || new Date().getFullYear();
  const payments = useQuery({
    queryKey: keys.payments(`project-profit:${projectId}:${reportYear}`),
    queryFn: () => listPayments({ per_page: 200 }),
  });
  const expenses = useQuery({
    queryKey: keys.expenses(`project-profit:${projectId}:${reportYear}`),
    queryFn: () => listExpenses({ per_page: 200 }),
  });

  const summary = useMemo(
    () => summarizeProjectProfit(
      payments.data?.data || [],
      expenses.data?.data || [],
      projectId,
      reportYear,
    ),
    [payments.data, expenses.data, projectId, reportYear],
  );

  const loading = payments.isLoading || expenses.isLoading;

  if (loading) {
    return (
      <section className="os-project-profit" style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: RADIUS.md, padding: 16 }}>
        <LoadingBlock label="جارِ حساب الربحية…" />
      </section>
    );
  }

  if (!summary) {
    return (
      <section className="os-project-profit" style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: RADIUS.md, padding: 16 }}>
        <h3 className="text-lg font-semibold mb-1" style={{ fontFamily: FONT_HEAD, color: C.ink }}>
          ربحية المشروع ({reportYear})
        </h3>
        <p className="text-sm" style={{ color: C.inkSoft }}>
          لا توجد مدفوعات أو مصاريف مربوطة بهذا المشروع في هذه السنة بعد.
        </p>
      </section>
    );
  }

  return (
    <section className="os-project-profit" style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: RADIUS.md, padding: 16 }}>
      <h3 className="text-lg font-semibold mb-2" style={{ fontFamily: FONT_HEAD, color: C.ink }}>
        ربحية المشروع ({reportYear})
      </h3>
      <div className="grid grid-cols-3 gap-3 text-sm">
        <div>
          <span style={{ color: C.inkSoft }}>دخل</span>
          <p className="os-num font-semibold" style={{ color: C.ink }}>{money(summary.income, hidden)}</p>
        </div>
        <div>
          <span style={{ color: C.inkSoft }}>مصاريف</span>
          <p className="os-num font-semibold" style={{ color: C.ink }}>{money(summary.expenses, hidden)}</p>
        </div>
        <div>
          <span style={{ color: C.inkSoft }}>صافي</span>
          <p
            className="os-num font-semibold"
            style={{ color: summary.profit < 0 ? C.burgundy : C.emerald }}
          >
            {money(summary.profit, hidden)}
          </p>
        </div>
      </div>
    </section>
  );
}