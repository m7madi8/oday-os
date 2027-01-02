import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Download, FileText, Pencil, Plus } from 'lucide-react';
import { getProject, listProjects, updateProject } from '../lib/api/projects';
import { downloadDocument, listDocuments, updateDocumentMeta, uploadProjectDocument } from '../lib/api/documents';
import { invalidateFinance, keys } from '../lib/query';
import { C, FONT_HEAD, RADIUS, money } from '../theme';
import { categoryLabel } from '../lib/documentCategories';
import { buildClientMap, buildProjectMap, formatDocDate, resolveDocumentMeta } from '../lib/documents/resolve';
import { listClients } from '../lib/api/clients';
import { DocumentUploadSheet } from '../components/documents/DocumentUploadSheet';
import { GhostButton, LoadingBlock, PrimaryButton } from '../components/ui/Actions';
import { Sheet } from '../components/ui/Sheet';
import { TextInput } from '../components/settings/Fields';
import { showToast } from '../lib/toast';
import { projectServiceNames } from '../lib/officeSettings';
import { PROJECT_STATUS_OPTIONS } from '../lib/projects/projectFilters';
import { projectStatusStorageValue, resolveProjectStatus } from '../lib/projects/projectMeta';
import { openOrSaveBlob } from '../lib/files';
import { canUser } from '../lib/permissions';
import { RecordActionsMenu } from '../components/records/RecordActionsMenu';
import { ProjectProfitCard } from '../components/projects/ProjectProfitCard';
import { useAuth } from '../lib/auth/AuthProvider';

async function uploadWithCategory({ projectId, file, category }) {
  await uploadProjectDocument(projectId, file);
  const list = await listDocuments({ project_id: projectId, per_page: 20 });
  const rows = list?.data || [];
  const match = rows.find((row) => row.name === file.name)
    || rows.sort((a, b) => (b.created_at || 0) - (a.created_at || 0))[0];
  if (match?.id && category) {
    await updateDocumentMeta(match.id, { custom_value1: category });
  }
}

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="block text-base mb-1.5" style={{ color: C.inkSoft }}>{label}</span>
      {children}
    </label>
  );
}

export function ProjectDetail({ projectId, hidden, year, projectServices = [], onBack }) {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const [uploadOpen, setUploadOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editVersion, setEditVersion] = useState('');
  const [editName, setEditName] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editDue, setEditDue] = useState('');
  const [editType, setEditType] = useState('');
  const [editStatus, setEditStatus] = useState('active');
  const project = useQuery({
    queryKey: keys.project(projectId),
    queryFn: () => getProject(projectId),
    enabled: !!projectId,
  });
  const docs = useQuery({
    queryKey: keys.documents(`project:${projectId}`),
    queryFn: () => listDocuments({ project_id: projectId, per_page: 100 }),
    enabled: !!projectId,
  });
  const projects = useQuery({
    queryKey: keys.projects(''),
    queryFn: () => listProjects({ per_page: 100 }),
  });
  const clients = useQuery({ queryKey: keys.clients(), queryFn: () => listClients({ per_page: 100 }) });

  const data = project.data?.data;
  const projectMap = useMemo(() => buildProjectMap(projects.data?.data || []), [projects.data]);
  const clientMap = useMemo(() => buildClientMap(clients.data?.data || []), [clients.data]);
  const rows = useMemo(() => {
    const list = docs.data?.data || data?.documents || [];
    return [...list].sort((a, b) => (b.created_at || 0) - (a.created_at || 0));
  }, [docs.data, data?.documents]);

  const configuredServiceNames = useMemo(
    () => projectServiceNames(projectServices),
    [projectServices],
  );

  const canUpload = canUser(session?.user, 'create_client') || canUser(session?.user, 'edit_client');
  const canEdit = canUser(session?.user, 'edit_project');

  function openEdit() {
    if (!data) return;
    // Polling refreshes the visible details, not the user's unsaved form.
    setEditVersion(data.oday_record_version || '');
    setEditName(data.name || '');
    setEditAmount(String(data.budgeted_amount ?? ''));
    setEditDue(String(data.due_date || '').slice(0, 10));
    const type = String(data.custom_value1 || '').trim();
    setEditType(type || configuredServiceNames[0] || '');
    setEditStatus(resolveProjectStatus(data));
    setEditOpen(true);
  }

  const editMutation = useMutation({
    mutationFn: () => updateProject(projectId, {
      name: editName.trim(),
      budgeted_amount: Number(editAmount) || 0,
      due_date: editDue || undefined,
      custom_value1: editType || undefined,
      custom_value2: projectStatusStorageValue(editStatus) || undefined,
    }, editVersion),
    onSuccess: async () => {
      await invalidateFinance();
      await queryClient.invalidateQueries({ queryKey: keys.project(projectId) });
      setEditOpen(false);
      showToast('تم تحديث المشروع', 'ok');
    },
    onError: (error) => showToast(error.message, 'error'),
  });

  const uploadMutation = useMutation({
    mutationFn: uploadWithCategory,
    onSuccess: async () => {
      await invalidateFinance();
      setUploadOpen(false);
      showToast('رُفع المستند إلى المشروع', 'ok');
    },
    onError: (error) => showToast(error.message, 'error'),
  });

  async function saveRow(row) {
    try {
      const blob = await downloadDocument(row.id);
      await openOrSaveBlob(blob, row.name || 'document');
    } catch (error) {
      showToast(error.message || 'تعذر التنزيل', 'error');
    }
  }

  return (
    <div className="os-project-detail space-y-6 min-w-0">
      <div className="flex items-center gap-3 flex-wrap">
        <GhostButton type="button" onClick={onBack}>
          <ArrowRight size={16} />
          المشاريع
        </GhostButton>
      </div>

      {project.isLoading ? <LoadingBlock /> : null}
      {project.isError ? (
        <p className="text-base" style={{ color: C.burgundy }}>{project.error?.message}</p>
      ) : null}

      {data ? (
        <header className="os-project-detail__head">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <h2 className="text-2xl font-semibold" style={{ color: C.ink, fontFamily: FONT_HEAD }}>
              {data.name}
            </h2>
            <div className="flex items-center gap-2">
              {canEdit ? (
                <GhostButton type="button" onClick={openEdit}>
                  <Pencil size={15} />
                  تعديل
                </GhostButton>
              ) : null}
              {data ? (
                <RecordActionsMenu
                  entity="project"
                  record={data}
                  onEdit={openEdit}
                />
              ) : null}
            </div>
          </div>
          <p className="text-base mt-1" style={{ color: C.inkSoft }}>
            {data.client?.name || '—'}
            {data.due_date ? ` · ${data.due_date}` : ''}
          </p>
          <p className="text-base mt-2 os-num" style={{ color: C.ink }}>
            قيمة المشروع: {money(data.budgeted_amount || 0, hidden)}
          </p>
        </header>
      ) : null}

      {projectId ? (
        <ProjectProfitCard projectId={projectId} hidden={hidden} year={year} />
      ) : null}

      <section className="os-doc-panel" style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: RADIUS.md }}>
        <div className="os-doc-panel__head">
          <div>
            <h3 className="text-lg font-semibold" style={{ fontFamily: FONT_HEAD, color: C.ink }}>
              مستندات المشروع
            </h3>
            <p className="text-sm mt-0.5" style={{ color: C.inkSoft }}>
              {rows.length} ملف
            </p>
          </div>
          {canUpload ? (
            <PrimaryButton type="button" onClick={() => setUploadOpen(true)}>
              <Plus size={15} />
              رفع مستند
            </PrimaryButton>
          ) : null}
        </div>

        {docs.isLoading ? <LoadingBlock /> : null}

        {!docs.isLoading && rows.length === 0 ? (
          <p className="os-doc-panel__empty" style={{ color: C.inkSoft }}>
            لا ملفات لهذا المشروع بعد. ارفع مخططًا أو عقدًا من الزر أعلاه.
          </p>
        ) : null}

        <ul className="os-doc-list">
          {rows.map((row) => {
            const meta = resolveDocumentMeta(row, projectMap, clientMap);
            return (
              <li key={row.id} className="os-doc-row">
                <div className="os-doc-row__icon" aria-hidden="true">
                  <FileText size={18} />
                </div>
                <div className="os-doc-row__body min-w-0">
                  <strong className="os-doc-row__title">{row.name || 'مستند'}</strong>
                  <span className="os-doc-row__meta">
                    {categoryLabel(row.category)}
                    {' · '}
                    {formatDocDate(row.created_at)}
                  </span>
                  {meta.unassignedProject ? (
                    <span className="os-doc-row__warn">غير مربوط بمشروع — يمكن ربطه لاحقًا</span>
                  ) : null}
                </div>
                <div className="flex items-center gap-1">
                  <GhostButton type="button" onClick={() => saveRow(row)}>
                    <Download size={14} />
                    تنزيل
                  </GhostButton>
                  <RecordActionsMenu entity="document" record={row} />
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <Sheet open={editOpen} title="تعديل المشروع" onClose={() => setEditOpen(false)}>
        <Field label="اسم المشروع">
          <TextInput value={editName} onChange={(event) => setEditName(event.target.value)} />
        </Field>
        <Field label="نوع المشروع">
          {configuredServiceNames.length === 0 ? (
            <TextInput value={editType} onChange={(event) => setEditType(event.target.value)} />
          ) : (
            <select
              className="os-projects-select"
              value={editType}
              onChange={(event) => setEditType(event.target.value)}
            >
              {configuredServiceNames.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
          )}
        </Field>
        <Field label="حالة المشروع">
          <select
            className="os-projects-select"
            value={editStatus}
            onChange={(event) => setEditStatus(event.target.value)}
          >
            {PROJECT_STATUS_OPTIONS.filter((item) => item.id !== 'all').map((item) => (
              <option key={item.id} value={item.id}>{item.label}</option>
            ))}
          </select>
        </Field>
        <Field label="قيمة المشروع">
          <TextInput value={editAmount} onChange={(event) => setEditAmount(event.target.value)} className="tabular-nums" />
        </Field>
        <Field label="تاريخ الاستحقاق">
          <TextInput type="date" value={editDue} onChange={(event) => setEditDue(event.target.value)} />
        </Field>
        <p className="text-sm" style={{ color: C.inkSoft }}>العميل: {data?.client?.name || '—'} (لا يتغيّر من هنا)</p>
        <PrimaryButton
          disabled={!editName.trim() || editMutation.isPending}
          loading={editMutation.isPending}
          onClick={() => editMutation.mutate()}
        >
          حفظ التعديلات
        </PrimaryButton>
      </Sheet>

      <DocumentUploadSheet
        open={uploadOpen}
        title="رفع مستند للمشروع"
        onClose={() => setUploadOpen(false)}
        projects={projects.data?.data || []}
        lockedProjectId={projectId}
        lockedClientName={data?.client?.name}
        loading={uploadMutation.isPending}
        onUpload={(payload) => uploadMutation.mutate(payload)}
      />

    </div>
  );
}
