import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { Button, Card, EmptyState, Field, Input, Loading, Modal, Select, Textarea, Toast } from '../components/ui';
import { MessageSquare, Paperclip, Plus, Send, Users, X } from 'lucide-react';

export default function MessagesPage() {
  const { session } = useAuth();
  const role = session?.user.role;
  const canCompose = role === 'admin' || role === 'teacher';
  const [convs, setConvs] = useState<any[] | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [thread, setThread] = useState<any[] | null>(null);
  const [reply, setReply] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [sending, setSending] = useState(false);
  const [showCompose, setShowCompose] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: 'green' | 'red' } | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const loadConvs = async () => {
    const d = await api<{ conversations: any[] }>('GET', '/comms/conversations');
    setConvs(d.conversations);
    return d.conversations;
  };

  useEffect(() => { loadConvs(); }, []);

  useEffect(() => {
    if (!active) { setThread(null); return; }
    api<{ messages: any[] }>('GET', `/comms/conversations/${active}`).then((d) => {
      setThread(d.messages);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
    });
    loadConvs();
  }, [active]);

  const sendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!reply.trim() && files.length === 0) || !active) return;
    const text = reply;
    setReply(''); setFiles([]); setSending(true);
    try {
      if (files.length) {
        const form = new FormData();
        form.append('message', text);
        for (const file of files) form.append('attachments', file);
        await api('POST', `/comms/conversations/${active}/messages`, form);
      } else {
        await api('POST', `/comms/conversations/${active}/messages`, { message: text });
      }
      const d = await api<{ messages: any[] }>('GET', `/comms/conversations/${active}`);
      setThread(d.messages);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
      loadConvs();
    } catch (e: any) {
      setReply(text); setFiles(files);
      setToast({ msg: e.message, tone: 'red' });
    } finally { setSending(false); }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
      <div className="space-y-3">
        {canCompose && (
          <Button className="w-full" onClick={() => setShowCompose(true)}><Plus size={15} /> New conversation</Button>
        )}
        <Card className="divide-y divide-slate-100 overflow-hidden">
          {!convs ? <Loading /> : convs.length === 0 ? (
            <EmptyState icon={<MessageSquare size={20} />} title="No conversations" subtitle={canCompose ? 'Start one with a parent, student or colleague.' : 'Messages from teachers will appear here.'} />
          ) : convs.map((c) => (
            <button
              key={c.id}
              onClick={() => setActive(c.id)}
              className={`block w-full px-4 py-3 text-left transition hover:bg-slate-50 ${active === c.id ? 'bg-blue-50/60' : ''}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-semibold text-slate-800">
                  {c.subject || (c.others ?? []).map((o: any) => o.name).join(', ') || 'Conversation'}
                </span>
                {c.unread > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-blue-600 px-1.5 text-[10px] font-bold text-white">{c.unread}</span>}
              </div>
              <div className="truncate text-xs text-slate-500">{c.last_sender ? `${c.last_sender}: ` : ''}{c.last_message}</div>
              <div className="mt-0.5 text-[10px] text-slate-400">{c.last_at ? new Date(c.last_at).toLocaleString() : ''}</div>
            </button>
          ))}
        </Card>
      </div>

      <Card className="flex min-h-[60vh] flex-col">
        {!active || !thread ? (
          <EmptyState icon={<MessageSquare size={22} />} title="Select a conversation" />
        ) : (
          <>
            <div className="border-b border-slate-100 px-5 py-3">
              <div className="text-sm font-bold text-slate-900">
                {(convs ?? []).find((c) => c.id === active)?.subject || 'Conversation'}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                {((convs ?? []).find((c) => c.id === active)?.others ?? []).length > 1 ? 'Group message · ' : 'With '}
                {((convs ?? []).find((c) => c.id === active)?.others ?? []).map((o: any) => o.name).join(', ') || '—'}
              </div>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto p-5">
              {thread.map((m) => {
                const mine = m.sender_id === session?.user.id;
                return (
                  <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[75%] rounded-2xl px-4 py-2.5 text-sm shadow-sm ${mine ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-800'}`}>
                      {!mine && <div className="mb-0.5 text-[10px] font-bold text-slate-500">{m.sender_name} · <span className="capitalize">{m.sender_role}</span></div>}
                      {m.body && <div className="whitespace-pre-wrap">{m.body}</div>}
                      {(m.attachments ?? []).length > 0 && (
                        <div className="mt-2 space-y-1">
                          {m.attachments.map((a: any) => (
                            <a
                              key={a.id}
                              href={a.url}
                              target="_blank"
                              rel="noreferrer"
                              className={`flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-medium ${mine ? 'bg-white/15 hover:bg-white/25' : 'bg-white hover:bg-slate-50'}`}
                            >
                              <Paperclip size={11} /> <span className="truncate">{a.fileName}</span>
                            </a>
                          ))}
                        </div>
                      )}
                      <div className={`mt-1 text-right text-[10px] ${mine ? 'text-blue-200' : 'text-slate-400'}`}>{new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                    </div>
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>
            <form onSubmit={sendReply} className="border-t border-slate-100 p-4">
              {files.length > 0 && (
                <div className="mb-2 flex flex-wrap gap-2">
                  {files.map((file, i) => (
                    <span key={`${file.name}-${i}`} className="flex items-center gap-1 rounded-lg bg-plum-50 px-2 py-1 text-[11px] font-medium text-plum-700">
                      <Paperclip size={11} /> <span className="max-w-[180px] truncate">{file.name}</span>
                      <button type="button" onClick={() => setFiles(files.filter((_, j) => j !== i))} aria-label="Remove attachment">
                        <X size={11} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <div className="flex gap-2">
                <Input value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Type a reply or attach a file…" />
                <label className="flex cursor-pointer items-center justify-center rounded-xl border border-slate-200 px-3 text-slate-500 transition hover:bg-slate-50 hover:text-slate-700" title="Attach files">
                  <Paperclip size={16} />
                  <input type="file" multiple hidden onChange={(e) => setFiles(Array.from(e.target.files ?? []))} />
                </label>
                <Button type="submit" loading={sending} disabled={!reply.trim() && files.length === 0}><Send size={15} /></Button>
              </div>
              <div className="mt-1.5 text-[10px] text-slate-400">Up to 5 files, 10 MB each. You can send a file without typing a message.</div>
            </form>
          </>
        )}
      </Card>

      {showCompose && <ComposeModal onClose={() => setShowCompose(false)} onDone={(msg) => { setShowCompose(false); setToast({ msg, tone: 'green' }); loadConvs(); }} />}
      {toast && <Toast message={toast.msg} tone={toast.tone} onClose={() => setToast(null)} />}
    </div>
  );
}

function ComposeModal({ onClose, onDone }: { onClose: () => void; onDone: (msg: string) => void }) {
  const { session } = useAuth();
  const role = session?.user.role;
  const [mode, setMode] = useState<'individual' | 'class'>('individual');
  const [contacts, setContacts] = useState<any[]>([]);
  const [classes, setClasses] = useState<any[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [f, setF] = useState({ subject: '', message: '', classId: '', audience: 'parents' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k: string, v: any) => setF((s) => ({ ...s, [k]: v }));

  useEffect(() => {
    api<{ contacts: any[] }>('GET', '/comms/contacts').then((d) => setContacts(d.contacts)).catch(() => undefined);
    api<{ classes: any[] }>('GET', '/academics/classes').then((d) => setClasses(d.classes)).catch(() => undefined);
  }, []);

  const toggle = (id: string) => {
    const s = new Set(selected);
    if (s.has(id)) s.delete(id); else s.add(id);
    setSelected(s);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      if (mode === 'class') {
        const res = await api<any>('POST', '/comms/class-message', {
          classId: f.classId, audience: f.audience, subject: f.subject || undefined, message: f.message,
        });
        onDone(`Message sent to ${res.recipients} ${f.audience}.`);
      } else {
        await api('POST', '/comms/conversations', {
          recipientIds: [...selected], subject: f.subject || undefined, message: f.message,
        });
        onDone(`Conversation started with ${selected.size} recipient(s).`);
      }
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <Modal title="New message" onClose={onClose} wide>
      <form onSubmit={submit} className="space-y-4">
        <div className="flex gap-1 rounded-xl bg-slate-100 p-1">
          {(['individual', 'class'] as const).map((m) => (
            <button key={m} type="button" onClick={() => setMode(m)} className={`flex-1 rounded-lg px-3 py-2 text-xs font-bold ${mode === m ? 'bg-white shadow-sm' : 'text-slate-500'}`}>
              {m === 'individual' ? 'Individuals' : 'Whole class'}
            </button>
          ))}
        </div>

        {mode === 'class' ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Class" required>
              <Select value={f.classId} onChange={(e) => set('classId', e.target.value)} required>
                <option value="">Select class…</option>
                {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </Field>
            <Field label="Send to">
              <Select value={f.audience} onChange={(e) => set('audience', e.target.value)}>
                <option value="parents">Parents of the class</option>
                <option value="students">Students of the class</option>
              </Select>
            </Field>
          </div>
        ) : (
          <div>
            <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500"><Users size={12} /> Recipients</h4>
            <div className="max-h-48 space-y-1 overflow-y-auto rounded-xl border border-slate-200 p-2">
              {contacts.length === 0 && <div className="px-2 py-4 text-center text-xs text-slate-400">No recipients available (parents of your assigned classes appear here)</div>}
              {contacts.map((c) => {
                const uid = c.user_id;
                if (!uid) return null;
                const key = `${uid}-${c.id}`;
                return (
                  <label key={key} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-slate-50">
                    <input type="checkbox" checked={selected.has(uid)} onChange={() => toggle(uid)} className="h-3.5 w-3.5 rounded border-slate-300" />
                    <span className="font-medium text-slate-700">{c.first_name} {c.last_name}</span>
                    <span className="text-slate-400">parent of {c.child_first} {c.child_last}</span>
                  </label>
                );
              })}
            </div>
          </div>
        )}

        <Field label="Subject"><Input value={f.subject} onChange={(e) => set('subject', e.target.value)} placeholder="Optional" /></Field>
        <Field label="Message" required><Textarea value={f.message} onChange={(e: any) => set('message', e.target.value)} rows={4} required /></Field>
        {error && <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">{error}</div>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy} disabled={mode === 'individual' && selected.size === 0}>Send</Button>
        </div>
      </form>
    </Modal>
  );
}
