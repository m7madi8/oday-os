import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { C, FONT_BODY, PAGE_META, YEARS, getPalette } from './theme';
import { NAV_GROUPS } from './lib/navigation';
import { BrandLogo } from './components/BrandLogo';
import { Sidebar, TopBar, DesktopTitleBar, BottomNav } from './components/Chrome';
import { Dashboard } from './pages/Dashboard';
import { Settings } from './pages/Settings';
import { AccountSecurity, SupportWorkspace } from './pages/AccountSecurity';
import { AccountRecovery } from './pages/AccountRecovery';
import { SessionPanel } from './pages/SessionPanel';
import { Invoices } from './pages/Invoices';
import { AiAssistant } from './pages/AiAssistant';
import { Projects } from './pages/Projects';
import { ProjectDetail } from './pages/ProjectDetail';
import { Clients } from './pages/Clients';
import { Documents } from './pages/Documents';
import { ReceiptVouchers } from './pages/ReceiptVouchers';
import { Cheques } from './pages/Cheques';
import { ChequePreviewPlayground } from './pages/ChequePreviewPlayground';
import { ChequeDesignGallery } from './pages/ChequeDesignGallery';
import { Expenses } from './pages/Expenses';
import { Payroll } from './pages/Payroll';
import { Reports } from './pages/Reports';
import { DeadDebts } from './pages/DeadDebts';
import { ActivityLog } from './pages/ActivityLog';
import { Login } from './pages/Login';
import { getItem, setItem, syncFromServer } from './lib/storage';
import { api } from './lib/api/client';
import { invalidateFinance } from './lib/query';
import {
  DEFAULT_OFFICE_SETTINGS,
  applyOfficeAppearance,
  loadOfficeSettings,
  saveOfficeSettings,
} from './lib/officeSettings';
import { useAuth } from './lib/auth/AuthProvider';
import { canOpenPage, displayName, filterNavGroups, PAGE_PERMISSIONS } from './lib/permissions';
import { isDesktop } from './lib/desktop';
import { OfflineBanner } from './components/ui/OfflineBanner';
import { ToastHost } from './components/ui/ToastHost';
import { UpdateListener } from './components/UpdateListener';

import { showToast } from './lib/toast';
import {
  getAppPath,
  isLoginDownloadPreviewPath,
  isPublicDownloadPath,
  navigateApp,
  pageIdFromPath,
  parseChequeRoute,
  parseClientDetailId,
  parseProjectDetailId,
  pathForPage,
  pathForProject,
  subscribeAppRoute,
} from './lib/routing/appRoutes';
import { DownloadCenter } from './pages/download/DownloadCenter';
import { LoginDownloadPreview } from './pages/download/LoginDownloadPreview';

const devChequePreview = import.meta.env.DEV
  && typeof window !== 'undefined'
  && new URLSearchParams(window.location.search).get('chequePreview') === '1';

const devChequeGallery = import.meta.env.DEV
  && typeof window !== 'undefined'
  && new URLSearchParams(window.location.search).get('chequeGallery') === '1';

export default function App() {
  const { session } = useAuth();
  if (window.location.pathname === '/account-recovery') return <AccountRecovery />;
  if (session?.user?.role === 'support' && !isPublicDownloadPath(getAppPath())) return <SupportWorkspace />;
  return <BusinessApp />;
}

function BusinessApp() {
  const { ready: authReady, session } = useAuth();
  const queryClient = useQueryClient();
  const desktop = isDesktop();
  const [page, setPage] = useState(() => pageIdFromPath(getAppPath()) || 'dashboard');
  const [projectDetailId, setProjectDetailId] = useState(() => parseProjectDetailId(getAppPath()));
  const [clientDetailId, setClientDetailId] = useState(() => parseClientDetailId(getAppPath()));
  const [year, setYear] = useState(2026);
  const [hidden, setHidden] = useState(false);
  const [ready, setReady] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [office, setOffice] = useState(DEFAULT_OFFICE_SETTINGS);
  const [officeReady, setOfficeReady] = useState(false);
  const [saveStatus, setSaveStatus] = useState('idle');
  const [dataEpoch, setDataEpoch] = useState(0);
  const [routePath, setRoutePath] = useState(() => getAppPath());
  const saveTimer = useRef(null);
  const skipOfficeSave = useRef(true);
  const saveStatusRef = useRef('idle');
  const officeReadyRef = useRef(false);
  const officeEditEpoch = useRef(0);
  const navGroups = useMemo(() => filterNavGroups(NAV_GROUPS, session?.user), [session]);

  const handleNavigate = useCallback((nextPage) => {
    setPage(nextPage);
    if (nextPage === 'checks') {
      const sub = parseChequeRoute(getAppPath());
      if (!sub) navigateApp('/cheques');
      return;
    }
    const target = pathForPage(nextPage);
    const current = (getAppPath() || '/').split('?')[0].replace(/\/+$/, '') || '/';
    if (current !== target) navigateApp(target);
  }, []);

  useEffect(() => {
    if (!desktop) return undefined;
    document.documentElement.dataset.desktop = 'true';
    document.documentElement.dataset.platform = window.oday?.platform || '';
    return () => {
      delete document.documentElement.dataset.desktop;
      delete document.documentElement.dataset.platform;
    };
  }, [desktop]);

  useEffect(() => {
    if (!session) {
      setReady(false);
      setOfficeReady(false);
      officeReadyRef.current = false;
      saveStatusRef.current = 'idle';
      return undefined;
    }
    let cancelled = false;
    officeReadyRef.current = false;
    officeEditEpoch.current += 1;
    saveStatusRef.current = 'idle';
    setOfficeReady(false);
    setSaveStatus('idle');
    (async () => {
      try {
        const [dash, officeData] = await Promise.all([getItem('dashboard-settings'), loadOfficeSettings({ strict: true, accept: () => !cancelled && !officeReadyRef.current })]);
        if (cancelled) return;
        if (dash && dash.value) {
          const parsed = JSON.parse(dash.value);
          if (parsed.year) setYear(parsed.year);
          if (typeof parsed.hidden === 'boolean') setHidden(parsed.hidden);
        }
        if (officeData && !officeReadyRef.current) {
          setOffice(officeData);
          applyOfficeAppearance(officeData);
          skipOfficeSave.current = true;
          officeReadyRef.current = true;
          setOfficeReady(true);
        }
      } catch {
        if (cancelled) return;
        applyOfficeAppearance(DEFAULT_OFFICE_SETTINGS);
        skipOfficeSave.current = true;
      }
      if (!cancelled) {
        setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [session]);

  useEffect(() => {
    if (!ready || !session) return;
    (async () => {
      try {
        await setItem('dashboard-settings', JSON.stringify({ year, hidden }));
      } catch {
        /* ignore persistence errors */
      }
    })();
  }, [year, hidden, ready, session]);

  useEffect(() => {
    if (!session) return undefined;
    let cancelled = false;
    let lastRevision = '';
    let officeRefreshPending = true;
    let failures = 0;
    let inFlight = false;
    const tick = async () => {
      if (inFlight || cancelled || document.visibilityState !== 'visible') return;
      inFlight = true;
      try {
        const payload = await api('/api/oday/mobile/revision');
        if (cancelled) return;
        const revision = String(payload?.revision || '');
        failures = 0;
        if (lastRevision && revision && revision !== lastRevision) {
          officeRefreshPending = true;
          await invalidateFinance();
          await syncFromServer();
          if (cancelled) return;
          window.dispatchEvent(new Event('oday:office-revision'));
        }
        const editing = () => ['saving', 'error'].includes(saveStatusRef.current);
        if ((!officeReadyRef.current || officeRefreshPending) && !editing() && !cancelled) {
          const epoch = officeEditEpoch.current;
          const officeData = await loadOfficeSettings({
            strict: true,
            accept: () => !cancelled && !editing() && officeEditEpoch.current === epoch,
          });
          if (officeData) {
            skipOfficeSave.current = true;
            setOffice(officeData);
            officeReadyRef.current = true;
            officeRefreshPending = false;
            setOfficeReady(true);
            applyOfficeAppearance(officeData);
          }
        }
        if (revision) lastRevision = revision;
      } catch {
        failures += 1;
      } finally {
        inFlight = false;
      }
    };
    const delay = () => Math.min(30_000, 4_000 + failures * 2_000);
    let timer = 0;
    const loop = () => {
      timer = window.setTimeout(async () => {
        await tick();
        if (!cancelled) loop();
      }, delay());
    };
    void tick();
    loop();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void tick();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onVisible);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onVisible);
    };
  }, [session]);

  useEffect(() => {
    if (!officeReady || !session) return undefined;
    applyOfficeAppearance(office);
    if (skipOfficeSave.current) {
      skipOfficeSave.current = false;
      return undefined;
    }
    setSaveStatus('saving');
    saveStatusRef.current = 'saving';
    if (saveTimer.current) clearTimeout(saveTimer.current);
    const epoch = officeEditEpoch.current;
    saveTimer.current = setTimeout(async () => {
      try {
        await saveOfficeSettings(office);
        if (officeEditEpoch.current === epoch) {
          setSaveStatus('saved');
          saveStatusRef.current = 'saved';
        }
      } catch (error) {
        if (officeEditEpoch.current === epoch) {
          setSaveStatus('error');
          saveStatusRef.current = 'error';
        }
        if (String(error?.message || '').includes('conflict') || error?.status === 409) {
          showToast('تعارض في إعدادات المكتب — توجد نسخة أحدث. حدّث الصفحة قبل إعادة الحفظ.', 'error');
        }
      }
    }, 700);
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [office, officeReady, session]);

  useEffect(() => {
    return subscribeAppRoute((nextPath) => {
      setRoutePath(nextPath || getAppPath());
    });
  }, []);

  useEffect(() => {
    function onKeyDown(event) {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
      if ((event.ctrlKey || event.metaKey) && event.key === ',') {
        event.preventDefault();
        handleNavigate('settings');
      }
      if ((event.ctrlKey || event.metaKey) && event.key >= '1' && event.key <= '9') {
        const allowed = navGroups.flatMap((group) => group.items.map((item) => item.id));
        const next = allowed[Number(event.key) - 1];
        if (next) {
          event.preventDefault();
          handleNavigate(next);
        }
      }
    }
    function onResize() {
      if (window.innerWidth >= 1024) setMenuOpen(false);
    }
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
    };
  }, [navGroups, handleNavigate]);

  useEffect(() => {
    const scroller = document.querySelector('[data-app-scroll]');
    if (!scroller) return undefined;
    const previous = scroller.style.overflowY;
    scroller.style.overflowY = menuOpen ? 'hidden' : previous;
    return () => {
      scroller.style.overflowY = previous;
    };
  }, [menuOpen]);

  useEffect(() => {
    const user = session?.user;
    if (!user) return;
    const allowed = Object.keys(PAGE_PERMISSIONS).filter((id) => canOpenPage(user, id));
    if (allowed.length && !allowed.includes(page)) setPage(allowed[0]);
  }, [session, page]);

  useEffect(() => {
    if (!session) return undefined;
    function syncFromPath() {
      const path = getAppPath();
      setRoutePath(path);
      const fromPath = pageIdFromPath(path);
      if (fromPath && fromPath !== page) setPage(fromPath);
      setProjectDetailId(parseProjectDetailId(path));
      setClientDetailId(parseClientDetailId(path));
    }
    syncFromPath();
    return subscribeAppRoute(syncFromPath);
  }, [session, page]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const backup = params.get('backup');
    if (!backup) return;
    if (backup === 'google-connected') {
      setPage('settings');
      showToast('تم ربط Google Drive بنجاح', 'ok');
      queryClient.invalidateQueries({ queryKey: ['backup-settings'] });
      window.dispatchEvent(new Event('oday:backup-oauth-complete'));
    } else if (backup === 'google-error') {
      setPage('settings');
      showToast('تعذر إكمال ربط Google Drive', 'error');
      queryClient.invalidateQueries({ queryKey: ['backup-settings'] });
    }
    if (params.get('section') === 'backup') {
      setPage('settings');
    }
    const clean = `${window.location.pathname}${window.location.hash || ''}`;
    window.history.replaceState({}, '', clean);
  }, [queryClient]);

  useEffect(() => {
    const lang = office.language === 'en' ? 'en' : 'ar';
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'en' ? 'ltr' : 'rtl';
  }, [office.language]);

  if (isLoginDownloadPreviewPath(routePath)) {
    return <LoginDownloadPreview />;
  }

  if (isPublicDownloadPath(routePath)) {
    return <DownloadCenter />;
  }

  if (!authReady) {
    return (
      <div className="h-dvh flex flex-col" style={{ background: C.paper, color: C.inkSoft, fontFamily: FONT_BODY }}>
        {desktop ? <DesktopTitleBar /> : null}
        <div className="flex-1 flex items-center justify-center">جارِ التحميل...</div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="h-svh flex flex-col overflow-hidden" style={{ background: C.sidebar }}>
        {desktop ? <DesktopTitleBar /> : null}
        <div className="flex-1 min-h-0">
          <Login />
        </div>
        <UpdateListener />
        <ToastHost />
      </div>
    );
  }

  return (
    <div dir={office.language === 'en' ? 'ltr' : 'rtl'} lang={office.language === 'en' ? 'en' : 'ar'} className="h-dvh overflow-hidden flex flex-col" style={{ fontFamily: FONT_BODY }}>
      {desktop ? <DesktopTitleBar /> : null}
      <div className="app-frame" style={{ background: C.paper }}>
        <Sidebar
          active={page}
          onNavigate={handleNavigate}
          navGroups={navGroups}
          sidebarDark={getPalette(office.paletteId).sidebarDark}
          menuOpen={menuOpen}
          onCloseMenu={() => setMenuOpen(false)}
          userLabel={displayName(session.user)}
          desktop={desktop}
        />

        <div className="app-main">
          <div
            className="absolute inset-0 pointer-events-none print-hide phone-hide"
            style={{
              backgroundImage: `radial-gradient(circle, ${C.dot} 1px, transparent 1px)`,
              backgroundSize: '24px 24px',
              opacity: 0.4,
            }}
          />
          <BrandLogo
            variant="lockup"
            decorative
            className="absolute pointer-events-none select-none print-hide phone-hide"
            style={{ width: 380, height: 'auto', left: -48, bottom: -28, opacity: 0.045 }}
          />
          <TopBar
            page={page}
            year={year}
            setYear={setYear}
            hidden={hidden}
            pageMeta={PAGE_META}
            years={YEARS}
            menuOpen={menuOpen}
            onToggleMenu={() => setMenuOpen((open) => !open)}
            desktop={desktop}
            onNavigate={handleNavigate}
            navGroups={navGroups}
          />
          <div className="app-scroll" data-app-scroll>
            <div className="app-content">
              <OfflineBanner />
              {devChequeGallery ? (
                <ChequeDesignGallery />
              ) : devChequePreview ? (
                <ChequePreviewPlayground />
              ) : page === 'dashboard' ? (
                <Dashboard
                  key={dataEpoch}
                  year={year}
                  hidden={hidden}
                  dashboardConfig={office.dashboard}
                  onNavigate={handleNavigate}
                />
              ) : page === 'projects' && projectDetailId ? (
                <ProjectDetail
                  projectId={projectDetailId}
                  hidden={hidden}
                  year={year}
                  projectServices={office.projectTypes}
                  onBack={() => {
                    setProjectDetailId(null);
                    navigateApp('/projects');
                  }}
                />
              ) : page === 'projects' ? (
                <Projects
                  hidden={hidden}
                  projectServices={office.projectTypes}
                  onOpenProject={(id) => {
                    setProjectDetailId(id);
                    navigateApp(pathForProject(id));
                  }}
                />
              ) : page === 'clients' ? (
                <Clients
                  hidden={hidden}
                  clientDetailId={clientDetailId}
                  onClientDetailClose={() => {
                    setClientDetailId(null);
                    navigateApp('/clients');
                  }}
                  onNavigate={handleNavigate}
                />
              ) : page === 'documents' ? (
                <Documents />
              ) : page === 'invoices' ? (
                <Invoices hidden={hidden} />
              ) : page === 'dead-debts' ? (
                <DeadDebts hidden={hidden} />
              ) : page === 'receipts' || page === 'payments' ? (
                <ReceiptVouchers
                  hidden={hidden}
                  onOpenCheques={() => {
                    setPage('checks');
                    navigateApp('/cheques');
                  }}
                />
              ) : page === 'checks' ? (
                <Cheques hidden={hidden} />
              ) : page === 'expenses' ? (
                <Expenses hidden={hidden} expenseCategories={office.expenseCategories} />
              ) : page === 'payroll' ? (
                <Payroll hidden={hidden} />
              ) : page === 'reports' ? (
                <Reports />
              ) : page === 'activity' ? (
                <ActivityLog />
              ) : page === 'ai-assistant' ? (
                <AiAssistant />
              ) : page === 'settings' ? (
                <>
                  <SessionPanel />
                  {session?.user?.role === 'owner' && <AccountSecurity />}
                  {!officeReady ? <div role="status" className="os-surface p-5">جارِ تحميل إعدادات المكتب من الخادم…</div> : <Settings
                    settings={office}
                    onChange={(value) => {
                      officeEditEpoch.current += 1;
                      saveStatusRef.current = 'saving';
                      setOffice(value);
                    }}
                    onSave={async () => {
                      if (saveTimer.current) clearTimeout(saveTimer.current);
                      const epoch = officeEditEpoch.current;
                      setSaveStatus('saving');
                      saveStatusRef.current = 'saving';
                      try {
                        await saveOfficeSettings(office);
                        if (officeEditEpoch.current === epoch) {
                          applyOfficeAppearance(office);
                          setSaveStatus('saved');
                          saveStatusRef.current = 'saved';
                        }
                      } catch (error) {
                        if (officeEditEpoch.current === epoch) {
                          setSaveStatus('error');
                          saveStatusRef.current = 'error';
                        }
                        showToast(error?.message || 'تعذر حفظ إعدادات المكتب', 'error');
                      }
                    }}
                    status={saveStatus}
                    loaded={officeReady}
                    onImported={async (payload) => {
                      if (payload.officeSettings) {
                        const next = await loadOfficeSettings({ strict: true });
                        skipOfficeSave.current = true;
                        setOffice(next);
                        applyOfficeAppearance(next);
                      }
                      if (payload.dashboardSettings) {
                        if (payload.dashboardSettings.year) setYear(payload.dashboardSettings.year);
                        if (typeof payload.dashboardSettings.hidden === 'boolean') {
                          setHidden(payload.dashboardSettings.hidden);
                        }
                      }
                      setDataEpoch((n) => n + 1);
                      setSaveStatus('saved');
                      saveStatusRef.current = 'saved';
                    }}
                  />}
                </>
              ) : (
                <Dashboard year={year} hidden={hidden} onNavigate={handleNavigate} />
              )}
            </div>
          </div>
        </div>
      </div>
      {desktop || menuOpen ? null : (
        <BottomNav
          active={page}
          onNavigate={handleNavigate}
          onMore={() => setMenuOpen(true)}
          navGroups={navGroups}
        />
      )}
      <UpdateListener />
      <ToastHost />
    </div>
  );
}
