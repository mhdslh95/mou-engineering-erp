import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Archive, Building2, CloudOff, FolderKanban, MapPin, Moon, Plus, RefreshCw, Search, Sun, Wifi } from 'lucide-react';
import type { Branch, LegalEntity, Project, Site, SyncConflict } from '@mou/contracts';
import { api, isHttpError } from './lib/api';
import { enqueue, loadQueue, removeOperations } from './lib/offline-queue';
import { Button } from './components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from './components/ui/card';
import { Input } from './components/ui/input';
import { Badge } from './components/ui/badge';

const statusAr: Record<string, string> = { planned: 'مخطط', active: 'نشط', on_hold: 'متوقف', completed: 'مكتمل', archived: 'مؤرشف' };

export default function App() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [entities, setEntities] = useState<LegalEntity[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [selected, setSelected] = useState<Project | null>(null);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [offlineMode, setOfflineMode] = useState(false);
  const [queueCount, setQueueCount] = useState(loadQueue().length);
  const [conflicts, setConflicts] = useState<SyncConflict[]>([]);
  const [dark, setDark] = useState(false);
  const [projectForm, setProjectForm] = useState({ code: '', nameAr: '', nameEn: '', currency: 'EGP', managerName: '' });
  const [siteForm, setSiteForm] = useState({ code: '', nameAr: '', nameEn: '', address: '' });

  const refresh = useCallback(async () => {
    setError('');
    try {
      const [projectRows, entityRows, branchRows, conflictRows] = await Promise.all([
        api.projects(search), api.legalEntities(), api.branches(), api.conflicts(),
      ]);
      setProjects(projectRows); setEntities(entityRows); setBranches(branchRows); setConflicts(conflictRows);
      const current = selected ? projectRows.find(p => p.id === selected.id) ?? null : projectRows[0] ?? null;
      setSelected(current);
      setSites(current ? await api.sites(current.id) : []);
    } catch {
      setError('تعذر الاتصال بالـAPI. تأكد من تشغيل PostgreSQL والـAPI محليًا، أو فعّل وضع Offline لإضافة عمليات لقائمة المزامنة.');
    }
  }, [search, selected?.id]);

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => { document.documentElement.classList.toggle('dark', dark); }, [dark]);

  const stats = useMemo(() => ({
    total: projects.length,
    active: projects.filter(p => p.status === 'active').length,
    sites: sites.length,
    conflicts: conflicts.length,
  }), [projects, sites, conflicts]);

  async function submitProject(event: FormEvent) {
    event.preventDefault();
    const entity = entities[0];
    if (!entity && !offlineMode) { setError('لا يوجد كيان قانوني بعد. شغّل db:seed محليًا أولًا.'); return; }
    const payload = { id: crypto.randomUUID(), ...projectForm, legalEntityId: entity?.id ?? '11111111-1111-4111-8111-111111111111',
      branchId: branches[0]?.id ?? null, status: 'active' };
    if (offlineMode) {
      enqueue('project.create', payload); setQueueCount(loadQueue().length);
      setNotice('أُضيف المشروع إلى قائمة Offline وسيُزامن بمعرّف عملية وIdempotency Key.');
    } else {
      try { await api.createProject(payload); setNotice('تم إنشاء المشروع وحفظه في قاعدة البيانات.'); await refresh(); }
      catch (err) {
        if (isHttpError(err)) setError(`رفض الخادم إنشاء المشروع (${err.status}): ${err.message}`);
        else { enqueue('project.create', payload); setQueueCount(loadQueue().length); setError('انقطع الاتصال، فحُفظت العملية في قائمة Offline بدل فقدها.'); }
      }
    }
    setProjectForm({ code: '', nameAr: '', nameEn: '', currency: 'EGP', managerName: '' });
  }

  async function submitSite(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    const payload = { id: crypto.randomUUID(), projectId: selected.id, ...siteForm, status: 'active' };
    if (offlineMode) {
      enqueue('site.create', payload); setQueueCount(loadQueue().length); setNotice('أُضيف الموقع إلى قائمة Offline.');
    } else {
      try { await api.createSite(selected.id, payload); setNotice('تم إنشاء الموقع.'); await refresh(); }
      catch (err) {
        if (isHttpError(err)) setError(`رفض الخادم إنشاء الموقع (${err.status}): ${err.message}`);
        else { enqueue('site.create', payload); setQueueCount(loadQueue().length); setError('انقطع الاتصال، فحُفظ الموقع في قائمة Offline.'); }
      }
    }
    setSiteForm({ code: '', nameAr: '', nameEn: '', address: '' });
  }

  async function syncQueue() {
    const queue = loadQueue();
    if (!queue.length) { setNotice('قائمة Offline فارغة.'); return; }
    try {
      const results = await api.sync(queue);
      const done = results.filter(r => r.status === 'synced' || r.status === 'duplicate' || r.status === 'failed').map(r => r.operationId);
      removeOperations(done); setQueueCount(loadQueue().length);
      const conflictCount = results.filter(r => r.status === 'conflict').length;
      const failed = results.filter(r => r.status === 'failed');
      if (failed.length) setError(`فشلت ${failed.length} عملية على الخادم: ${failed.map(r => r.message).join('؛ ')}`);
      setNotice(conflictCount ? `اكتملت المزامنة، وظهر ${conflictCount} تعارض يحتاج قرارًا.` : 'اكتملت المزامنة.');
      await refresh();
    } catch (err) {
      if (isHttpError(err)) setError(`رفض الخادم المزامنة (${err.status}): ${err.message} — العمليات ما زالت محفوظة محليًا.`);
      else setError('تعذرت المزامنة لانقطاع الاتصال؛ العمليات ما زالت محفوظة محليًا.');
    }
  }

  async function resolve(conflict: SyncConflict, resolution: 'keep_server' | 'apply_client') {
    await api.resolveConflict(conflict.id, resolution);
    removeOperations([conflict.operationId]); setQueueCount(loadQueue().length);
    setNotice(resolution === 'keep_server' ? 'تم الاحتفاظ بنسخة الخادم.' : 'تم تطبيق نسخة العميل بعد مراجعة التعارض.');
    await refresh();
  }

  return (
    <div className="min-h-screen">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-primary p-2 text-primary-foreground"><Building2 /></div>
            <div><h1 className="text-xl font-bold">MOu Engineering ERP</h1><p className="text-sm text-muted-foreground">المرحلة الأولى — المشروعات والمواقع</p></div>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setOfflineMode(v => !v)}>{offlineMode ? <CloudOff /> : <Wifi />}{offlineMode ? 'Offline' : 'Online'}</Button>
            <Button variant="ghost" aria-label="تبديل المظهر" onClick={() => setDark(v => !v)}>{dark ? <Sun /> : <Moon />}</Button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl gap-5 px-4 py-6">
        {error && <div className="rounded-lg border border-red-300 bg-red-50 p-4 text-red-800 dark:bg-red-950 dark:text-red-100">{error}</div>}
        {notice && <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-4 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-100">{notice}</div>}

        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ['إجمالي المشروعات', stats.total, FolderKanban], ['مشروعات نشطة', stats.active, Building2],
            ['مواقع المشروع المختار', stats.sites, MapPin], ['تعارضات مفتوحة', stats.conflicts, CloudOff],
          ].map(([label, value, Icon]) => (
            <Card key={String(label)}><CardContent className="flex items-center justify-between p-5">
              <div><p className="text-sm text-muted-foreground">{String(label)}</p><p className="text-3xl font-bold">{String(value)}</p></div>
              {/* @ts-expect-error icon tuple */}
              <Icon className="text-primary" />
            </CardContent></Card>
          ))}
        </section>

        <section className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
          <Card>
            <CardHeader className="gap-3">
              <div className="flex items-center justify-between"><CardTitle>المشروعات</CardTitle>
                <Button variant="outline" onClick={() => void refresh()}><RefreshCw />تحديث</Button></div>
              <div className="relative"><Search className="absolute right-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input className="pr-9" placeholder="ابحث بالكود أو الاسم" value={search} onChange={e => setSearch(e.target.value)} /></div>
            </CardHeader>
            <CardContent className="grid gap-3">
              {projects.length === 0 && <p className="text-muted-foreground">لا توجد مشروعات معروضة بعد.</p>}
              {projects.map(project => (
                <button key={project.id} onClick={() => { setSelected(project); void api.sites(project.id).then(setSites); }}
                  className={`rounded-lg border p-4 text-right transition hover:bg-muted ${selected?.id === project.id ? 'ring-2 ring-ring' : ''}`}>
                  <div className="flex items-center justify-between gap-3">
                    <div><p className="font-bold">{project.nameAr}</p><p className="text-sm text-muted-foreground">{project.code} · {project.nameEn} · v{project.version}</p></div>
                    <Badge>{statusAr[project.status]}</Badge>
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">المدير: {project.managerName ?? '—'} · العملة: {project.currency}</p>
                </button>
              ))}
            </CardContent>
          </Card>

          <div className="grid content-start gap-5">
            <Card><CardHeader><CardTitle>مشروع جديد</CardTitle></CardHeader><CardContent>
              <form className="grid gap-3" onSubmit={submitProject}>
                <Input required placeholder="الكود مثال PRJ-002" value={projectForm.code} onChange={e => setProjectForm({ ...projectForm, code: e.target.value })} />
                <Input required placeholder="الاسم بالعربية" value={projectForm.nameAr} onChange={e => setProjectForm({ ...projectForm, nameAr: e.target.value })} />
                <Input required placeholder="Name in English" value={projectForm.nameEn} onChange={e => setProjectForm({ ...projectForm, nameEn: e.target.value })} />
                <div className="grid grid-cols-2 gap-3">
                  <Input required maxLength={3} placeholder="EGP" value={projectForm.currency} onChange={e => setProjectForm({ ...projectForm, currency: e.target.value.toUpperCase() })} />
                  <Input placeholder="مدير المشروع" value={projectForm.managerName} onChange={e => setProjectForm({ ...projectForm, managerName: e.target.value })} />
                </div>
                <Button type="submit"><Plus />إنشاء مشروع</Button>
              </form>
            </CardContent></Card>

            <Card><CardHeader><CardTitle>مزامنة Offline</CardTitle></CardHeader><CardContent className="grid gap-3">
              <p className="text-sm text-muted-foreground">عمليات منتظرة: <strong>{queueCount}</strong>. كل عملية لها Operation ID وIdempotency Key، والتعارض لا يكتب فوق الخادم صامتًا.</p>
              <Button onClick={() => void syncQueue()}><RefreshCw />مزامنة الآن</Button>
              {conflicts.map(conflict => (
                <div key={conflict.id} className="rounded-lg border border-amber-300 p-3 text-sm">
                  <p className="font-semibold">تعارض {conflict.entityType} — نسخة العميل مبنية على v{conflict.baseVersion} والخادم v{conflict.serverVersion}</p>
                  <div className="mt-3 flex gap-2">
                    <Button variant="outline" onClick={() => void resolve(conflict, 'keep_server')}>نسخة الخادم</Button>
                    <Button onClick={() => void resolve(conflict, 'apply_client')}>تطبيق نسختي</Button>
                  </div>
                </div>
              ))}
            </CardContent></Card>
          </div>
        </section>

        <section className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
          <Card><CardHeader><CardTitle>مواقع {selected?.nameAr ?? 'المشروع'}</CardTitle></CardHeader><CardContent className="grid gap-3">
            {sites.length === 0 && <p className="text-muted-foreground">لا توجد مواقع لهذا المشروع بعد.</p>}
            {sites.map(site => <div key={site.id} className="flex items-center justify-between rounded-lg border p-4">
              <div><p className="font-bold">{site.nameAr}</p><p className="text-sm text-muted-foreground">{site.code} · {site.address ?? 'بدون عنوان'} · v{site.version}</p></div>
              <Badge>{statusAr[site.status]}</Badge></div>)}
            {selected && selected.status !== 'archived' && (
              <Button variant="destructive" onClick={() => void api.archiveProject(selected.id, selected.version).then(refresh)}>
                <Archive />أرشفة المشروع المختار
              </Button>)}
          </CardContent></Card>

          <Card><CardHeader><CardTitle>موقع جديد</CardTitle></CardHeader><CardContent>
            <form className="grid gap-3" onSubmit={submitSite}>
              <Input required placeholder="الكود مثال SITE-02" value={siteForm.code} onChange={e => setSiteForm({ ...siteForm, code: e.target.value })} />
              <Input required placeholder="الاسم بالعربية" value={siteForm.nameAr} onChange={e => setSiteForm({ ...siteForm, nameAr: e.target.value })} />
              <Input required placeholder="Name in English" value={siteForm.nameEn} onChange={e => setSiteForm({ ...siteForm, nameEn: e.target.value })} />
              <Input placeholder="العنوان" value={siteForm.address} onChange={e => setSiteForm({ ...siteForm, address: e.target.value })} />
              <Button type="submit" disabled={!selected}><Plus />إنشاء موقع</Button>
            </form>
          </CardContent></Card>
        </section>
      </main>
    </div>
  );
}
