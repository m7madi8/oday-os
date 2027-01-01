import { useQuery } from '@tanstack/react-query';
import { FileText, FolderKanban, Pencil } from 'lucide-react';
import { getClient } from '../../lib/api/clients';
import { listInvoices } from '../../lib/api/invoices';
import { listProjects } from '../../lib/api/projects';
import { keys } from '../../lib/query';
import { C, money } from '../../theme';
import { primaryContact } from '../../lib/labels';
import { GhostButton, LoadingBlock, PrimaryButton } from '../ui/Actions';
import { Sheet } from '../ui/Sheet';
import { pathForClient, pathForProject } from '../../lib/routing/entityRoutes';
import { navigateApp } from '../../lib/routing/appRoutes';

const ICON = 1.5;

/**
 * @param {{
 *   clientId: string|null,
 *   hidden?: boolean,
 *   onClose: () => void,
 *   onEdit: (row: object) => void,
 *   onNavigate?: (page: string) => void,
 * }} props
 */
export function ClientFileSheet({ clientId, hidden, onClose, onEdit, onNavigate }) {
  const client = useQuery({
    queryKey: keys.client(clientId),
    queryFn: () => getClient(clientId),
    enabled: !!clientId,
  });
  const projects = useQuery({
    queryKey: keys.projects(`client-file:${clientId}`),
    queryFn: () => listProjects({ per_page: 200, include: 'client' }),
    enabled: !!clientId,
  });
  const invoices = useQuery({
    queryKey: keys.invoices(`client-file:${clientId}`),
    queryFn: () => listInvoices({ per_page: 100, include: 'client', client_id: clientId }),
    enabled: !!clientId,
  });

  const data = client.data?.data;
  const contact = data ? primaryContact(data) : null;
  const clientProjects = (projects.data?.data || []).filter(
    (row) => row.client_id === clientId || row.client?.id === clientId,
  );
  const clientInvoices = (invoices.data?.data || []).filter(
    (row) => row.client_id === clientId || row.client?.id === clientId,
  ).slice(0, 8);

  function openProject(id) {
    onClose();
    onNavigate?.('projects');
    navigateApp(pathForProject(id));
  }

  function copyClientLink() {
    if (!clientId || typeof window === 'undefined') return;
    const path = pathForClient(clientId);
    const url = `${window.location.origin}${window.location.pathname.replace(/\/index\.html$/, '')}${import.meta.env.BASE_URL === './' ? `#${path}` : path}`;
    void navigator.clipboard?.writeText(url);
  }

  return (
    <Sheet open={!!clientId} title="ملف العميل" onClose={onClose}>
      {client.isLoading ? <LoadingBlock /> : null}
      {client.isError ? (
        <p style={{ color: C.burgundy }}>{client.error?.message}</p>
      ) : null}
      {data ? (
        <div className="space-y-4">
          <div>
            <p className="text-xl font-semibold" style={{ color: C.ink }}>{data.name}</p>
            <p className="text-sm mt-1" style={{ color: C.inkSoft }}>
              {contact?.phone || data.phone || '—'}
              {contact?.email ? ` · ${contact.email}` : ''}
            </p>
            <p className="text-base mt-2 os-num" style={{ color: C.ink }}>
              الرصيد المفتوح: {money(data.balance || 0, hidden)}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <PrimaryButton type="button" onClick={() => onEdit(data)}>
              <Pencil size={15} strokeWidth={ICON} />
              تعديل البيانات
            </PrimaryButton>
            <GhostButton type="button" onClick={copyClientLink}>
              نسخ رابط الملف
            </GhostButton>
          </div>

          <section>
            <h4 className="text-sm font-semibold mb-2 flex items-center gap-2" style={{ color: C.ink }}>
              <FolderKanban size={16} aria-hidden="true" />
              المشاريع ({clientProjects.length})
            </h4>
            {clientProjects.length === 0 ? (
              <p className="text-sm" style={{ color: C.inkSoft }}>لا مشاريع بعد.</p>
            ) : (
              <ul className="space-y-1">
                {clientProjects.slice(0, 10).map((row) => (
                  <li key={row.id}>
                    <button
                      type="button"
                      className="text-sm underline"
                      style={{ color: C.ink }}
                      onClick={() => openProject(row.id)}
                    >
                      {row.name || '—'}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h4 className="text-sm font-semibold mb-2 flex items-center gap-2" style={{ color: C.ink }}>
              <FileText size={16} aria-hidden="true" />
              أحدث الفواتير
            </h4>
            {invoices.isLoading ? <LoadingBlock /> : null}
            {clientInvoices.length === 0 ? (
              <p className="text-sm" style={{ color: C.inkSoft }}>لا فواتير.</p>
            ) : (
              <ul className="space-y-1 text-sm" style={{ color: C.inkSoft }}>
                {clientInvoices.map((row) => (
                  <li key={row.id} className="flex justify-between gap-2">
                    <span>{row.number || '—'}</span>
                    <span className="os-num">{money(row.balance || 0, hidden)} متبقي</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      ) : null}
    </Sheet>
  );
}
