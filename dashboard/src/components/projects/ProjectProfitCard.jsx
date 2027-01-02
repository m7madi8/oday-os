import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api/client';
import { keys } from '../../lib/query';
import { C, FONT_HEAD, RADIUS } from '../../theme';
import { formatProjectMoney } from '../../lib/projects/formatProjectMoney';
import { LoadingBlock } from '../ui/Actions';

function fetchProjectProfit(projectId, year) {
  return api(`/api/oday/mobile/projects/${encodeURIComponent(projectId)}/profit`, {
    query: { year },
  });
}

/**
 * @param {{ projectId: string|number, hidden?: boolean, year?: number }} props
 */
export function ProjectProfitCard({ projectId, hidden, year }) {
  const reportYear = year || new Date().getFullYear();
  const query = useQuery({
    queryKey: ['project-profit', projectId, reportYear],
    queryFn: () => fetchProjectProfit(projectId, reportYear),
  });

  const currencies = query.data?.data?.currencies || [];

  if (query.isLoading) {
    return (
      <section className="os-project-profit" style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: RADIUS.md, padding: 16 }}>
        <LoadingBlock label="جارِ حساب الربحية…" />
      </section>
    );
  }

  if (query.isError) {
    return (
      <section className="os-project-profit" style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: RADIUS.md, padding: 16 }}>
        <h3 className="text-lg font-semibold mb-1" style={{ fontFamily: FONT_HEAD, color: C.ink }}>
          ربحية المشروع ({reportYear})
        </h3>
        <p className="text-sm" style={{ color: C.burgundy }} role="alert">
          تعذر تحميل ربحية المشروع من الخادم.
        </p>
      </section>
    );
  }

  if (!currencies.length) {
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
      {currencies.length > 1 ? (
        <p className="text-xs mb-3" style={{ color: C.inkSoft }}>
          العملات معروضة بشكل منفصل لأن أسعار التحويل المحاسبية غير معتمدة هنا.
        </p>
      ) : null}
      <div className="space-y-4">
        {currencies.map((row) => (
          <div key={row.currency_code || row.currency_id}>
            {currencies.length > 1 ? (
              <p className="text-xs mb-2" style={{ color: C.inkSoft }}>{row.currency_code}</p>
            ) : null}
            <div className="grid grid-cols-3 gap-3 text-sm">
              <div>
                <span style={{ color: C.inkSoft }}>دخل</span>
                <p className="os-num font-semibold" style={{ color: C.ink }}>{formatProjectMoney(row.income, row.currency_code, hidden)}</p>
              </div>
              <div>
                <span style={{ color: C.inkSoft }}>مصاريف</span>
                <p className="os-num font-semibold" style={{ color: C.ink }}>{formatProjectMoney(row.expenses, row.currency_code, hidden)}</p>
              </div>
              <div>
                <span style={{ color: C.inkSoft }}>صافي</span>
                <p
                  className="os-num font-semibold"
                  style={{ color: Number(row.profit) < 0 ? C.burgundy : C.emerald }}
                >
                  {formatProjectMoney(row.profit, row.currency_code, hidden)}
                </p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
