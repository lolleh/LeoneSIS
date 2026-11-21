import { useEffect, useState } from 'react';
import { Document, Page, pdfjs } from 'react-pdf';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';
import { api, getAccessToken } from '../api';
import { useAuth } from '../auth';
import { Badge, Button, Card, CardHeader, EmptyState, Field, Input, Loading, Modal, Select, Textarea, Toast } from '../components/ui';
import { BookOpen, ChevronLeft, ChevronRight, Download, Plus, Search, ZoomIn, ZoomOut, X } from 'lucide-react';

pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();

const CATEGORY_LABELS: Record<string, string> = {
  textbook: 'Textbook', past_paper: 'Past Paper', revision: 'Revision', study_guide: 'Study Guide', reading: 'Reading Material',
  waec_syllabus: 'WAEC Syllabus', bece_syllabus: 'BECE Syllabus',
};

export default function LibraryPage() {
  const { session } = useAuth();
  const isAdminOrTeacher = session?.user.role === 'admin' || session?.user.role === 'teacher';
  const [resources, setResources] = useState<any[] | null>(null);
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [showUpload, setShowUpload] = useState(false);
  const [viewer, setViewer] = useState<any | null>(null);
  const [toast, setToast] = useState<{ msg: string; tone: 'green' | 'red' } | null>(null);

  const load = async () => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (category) params.set('category', category);
    const d = await api<{ resources: any[] }>('GET', `/library?${params}`);
    setResources(d.resources);
  };
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [q, category]);

  const openViewer = async (r: any) => {
    const res = await fetch(`/api/library/${r.id}/file`, { headers: { authorization: `Bearer ${getAccessToken()}` } });
    if (!res.ok) { setToast({ msg: 'Could not open document', tone: 'red' }); return; }
    const blob = await res.blob();
    setViewer({ ...r, url: URL.createObjectURL(blob) });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">School Library</h1>
          <p className="text-sm text-slate-500">Read PDF books and materials right inside the platform.</p>
        </div>
        {isAdminOrTeacher && <Button onClick={() => setShowUpload(true)}><Plus size={15} /> Upload resource</Button>}
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative min-w-[240px] flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title, author, description…" className="pl-9" />
        </div>
        <Select value={category} onChange={(e) => setCategory(e.target.value)} className="max-w-[200px]">
          <option value="">All categories</option>
          {Object.entries(CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
      </div>

      {!resources ? <Loading /> : resources.length === 0 ? (
        <Card><EmptyState icon={<BookOpen size={22} />} title="The library is empty" subtitle={isAdminOrTeacher ? 'Upload the first PDF resource.' : 'Check back soon for materials.'} /></Card>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {resources.map((r) => (
            <Card key={r.id} className="group flex flex-col overflow-hidden transition hover:shadow-md">
              <button onClick={() => openViewer(r)} className="block bg-slate-100">
                <div className="flex h-40 items-center justify-center bg-gradient-to-br from-blue-600 to-sky-500 text-white">
                  {r.cover_path
                    ? <img src={r.cover_path} className="h-full w-full object-cover" alt="" />
                    : <div className="text-center"><BookOpen size={30} className="mx-auto mb-1 opacity-80" /><div className="px-3 text-[11px] font-bold leading-tight">{r.title}</div></div>}
                </div>
              </button>
              <div className="flex flex-1 flex-col p-3">
                <div className="text-xs font-bold leading-snug text-slate-800 line-clamp-2">{r.title}</div>
                <div className="mt-0.5 text-[10px] text-slate-500">{r.author ?? 'Unknown'}{r.class_name ? ` · ${r.class_name}` : ''}</div>
                <div className="mt-2 flex items-center gap-1.5">
                  <Badge tone="blue">{CATEGORY_LABELS[r.category] ?? r.category}</Badge>
                  {r.allow_download && (
                    <button
                      className="ml-auto text-slate-400 hover:text-blue-700"
                      title="Download"
                      onClick={async () => {
                        const res = await fetch(`/api/library/${r.id}/download`, { headers: { authorization: `Bearer ${getAccessToken()}` } });
                        if (res.ok) {
                          const blob = await res.blob();
                          const a = document.createElement('a');
                          a.href = URL.createObjectURL(blob);
                          a.download = `${r.title}.pdf`;
                          a.click();
                        }
                      }}
                    ><Download size={14} /></button>
                  )}
                </div>
                <button onClick={() => openViewer(r)} className="mt-2 text-[11px] font-bold text-blue-700 hover:underline">Read now →</button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {showUpload && <UploadModal onClose={() => setShowUpload(false)} onDone={(msg) => { setShowUpload(false); setToast({ msg, tone: 'green' }); load(); }} />}
      {viewer && <PdfViewerModal resource={viewer} onClose={() => { URL.revokeObjectURL(viewer.url); setViewer(null); }} />}
      {toast && <Toast message={toast.msg} tone={toast.tone} onClose={() => setToast(null)} />}
    </div>
  );
}

function UploadModal({ onClose, onDone }: { onClose: () => void; onDone: (msg: string) => void }) {
  const [subjects, setSubjects] = useState<any[]>([]);
  const [classes, setClasses] = useState<any[]>([]);
  const [f, setF] = useState({ title: '', author: '', category: 'textbook', subjectId: '', classId: '', description: '', allowDownload: 'true' });
  const [pdf, setPdf] = useState<File | null>(null);
  const [cover, setCover] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k: string, v: any) => setF((s) => ({ ...s, [k]: v }));

  useEffect(() => {
    api<{ subjects: any[] }>('GET', '/academics/subjects').then((d) => setSubjects(d.subjects));
    api<{ classes: any[] }>('GET', '/academics/classes').then((d) => setClasses(d.classes));
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pdf) { setError('Choose a PDF file'); return; }
    setBusy(true); setError('');
    try {
      const form = new FormData();
      form.append('pdf', pdf);
      if (cover) form.append('cover', cover);
      form.append('title', f.title);
      form.append('author', f.author);
      form.append('category', f.category);
      if (f.subjectId) form.append('subjectId', f.subjectId);
      if (f.classId) form.append('classId', f.classId);
      if (f.description) form.append('description', f.description);
      form.append('allowDownload', f.allowDownload);
      await api('POST', '/library', form);
      onDone(`"${f.title}" uploaded to the library.`);
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <Modal title="Upload library resource" onClose={onClose} wide>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Title" required><Input value={f.title} onChange={(e) => set('title', e.target.value)} required /></Field>
        <Field label="Author"><Input value={f.author} onChange={(e) => set('author', e.target.value)} /></Field>
        <Field label="Category">
          <Select value={f.category} onChange={(e) => set('category', e.target.value)}>
            {Object.entries(CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </Field>
        <Field label="Allow download">
          <Select value={f.allowDownload} onChange={(e) => set('allowDownload', e.target.value)}>
            <option value="true">Yes</option>
            <option value="false">No (view only)</option>
          </Select>
        </Field>
        <Field label="Subject">
          <Select value={f.subjectId} onChange={(e) => set('subjectId', e.target.value)}>
            <option value="">— General —</option>
            {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
        </Field>
        <Field label="Class level">
          <Select value={f.classId} onChange={(e) => set('classId', e.target.value)}>
            <option value="">— All classes —</option>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        <div className="sm:col-span-2"><Field label="Description"><Textarea value={f.description} onChange={(e: any) => set('description', e.target.value)} rows={3} /></Field></div>
        <Field label="PDF file" required hint={`Max 30 MB`}>
          <Input type="file" accept="application/pdf" onChange={(e) => setPdf((e.target as any).files?.[0] ?? null)} required />
        </Field>
        <Field label="Cover image (optional)">
          <Input type="file" accept="image/*" onChange={(e) => setCover((e.target as any).files?.[0] ?? null)} />
        </Field>
        {error && <div className="sm:col-span-2 rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">{error}</div>}
        <div className="sm:col-span-2 flex justify-end gap-2">
          <Button variant="secondary" type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy}>Upload</Button>
        </div>
      </form>
    </Modal>
  );
}

function PdfViewerModal({ resource, onClose }: { resource: any; onClose: () => void }) {
  const [numPages, setNumPages] = useState(0);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(1.0);
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-800">
      <div className="flex items-center gap-3 bg-slate-900 px-4 py-3 text-white">
        <BookOpen size={18} />
        <div className="min-w-0 flex-1 truncate text-sm font-semibold">{resource.title}</div>
        <button onClick={() => setPage((p) => Math.max(1, p - 1))} className="rounded-lg p-1.5 hover:bg-white/10"><ChevronLeft size={16} /></button>
        <span className="text-xs text-slate-300">{page} / {numPages || '…'}</span>
        <button onClick={() => setPage((p) => Math.min(numPages, p + 1))} className="rounded-lg p-1.5 hover:bg-white/10"><ChevronRight size={16} /></button>
        <button onClick={() => setZoom((z) => Math.max(0.5, z - 0.2))} className="rounded-lg p-1.5 hover:bg-white/10"><ZoomOut size={16} /></button>
        <span className="text-xs text-slate-300">{Math.round(zoom * 100)}%</span>
        <button onClick={() => setZoom((z) => Math.min(2.5, z + 0.2))} className="rounded-lg p-1.5 hover:bg-white/10"><ZoomIn size={16} /></button>
        <button onClick={onClose} className="rounded-lg p-1.5 hover:bg-white/10"><X size={18} /></button>
      </div>
      <div className="flex-1 overflow-auto p-4">
        <div className="mx-auto w-fit">
          <Document
            file={resource.url}
            onLoadSuccess={({ numPages: n }: any) => setNumPages(n)}
            loading={<div className="p-10 text-sm text-slate-300">Loading document…</div>}
            error={<div className="p-10 text-sm text-red-300">Failed to load document</div>}
          >
            <Page pageNumber={page} scale={zoom} renderTextLayer={false} />
          </Document>
        </div>
      </div>
    </div>
  );
}
