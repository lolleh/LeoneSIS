import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';
import { api } from '../api';
import {
  LayoutDashboard, Users, UserRound, GraduationCap, BookOpen, CalendarCheck, ClipboardList,
  MessageSquare, Megaphone, Settings, LogOut, Bell, Menu, X, Building2, ListOrdered,
  BarChart3, NotebookPen, CalendarRange, Wallet, ListTree,
} from 'lucide-react';

const NAV: Record<string, Array<{ to: string; label: string; icon: any }>> = {
  admin: [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/students', label: 'Students', icon: GraduationCap },
    { to: '/users', label: 'Staff & Users', icon: Users },
    { to: '/parents', label: 'Parents', icon: UserRound },
    { to: '/academics', label: 'Academics', icon: BookOpen },
    { to: '/subjects', label: 'Subjects & Structure', icon: ListTree },
    { to: '/attendance', label: 'Attendance', icon: CalendarCheck },
    { to: '/exams', label: 'Examinations', icon: ClipboardList },
    { to: '/reports', label: 'Analytics', icon: BarChart3 },
    { to: '/homework', label: 'Homework', icon: NotebookPen },
    { to: '/calendar', label: 'Calendar', icon: CalendarRange },
    { to: '/library', label: 'Library', icon: BookOpen },
    { to: '/timetable', label: 'Timetable', icon: ListOrdered },
    { to: '/fees', label: 'Fees', icon: Wallet },
    { to: '/messages', label: 'Messages', icon: MessageSquare },
    { to: '/announcements', label: 'Announcements', icon: Megaphone },
    { to: '/settings', label: 'Settings', icon: Settings },
  ],
  teacher: [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/subjects', label: 'Subjects & Structure', icon: ListTree },
    { to: '/attendance', label: 'Attendance', icon: CalendarCheck },
    { to: '/exams', label: 'Examinations', icon: ClipboardList },
    { to: '/reports', label: 'Analytics', icon: BarChart3 },
    { to: '/homework', label: 'Homework', icon: NotebookPen },
    { to: '/calendar', label: 'Calendar', icon: CalendarRange },
    { to: '/library', label: 'Library', icon: BookOpen },
    { to: '/timetable', label: 'My Timetable', icon: ListOrdered },
    { to: '/messages', label: 'Messages', icon: MessageSquare },
    { to: '/announcements', label: 'Announcements', icon: Megaphone },
  ],
  student: [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/my-results', label: 'My Results', icon: ClipboardList },
    { to: '/my-fees', label: 'My Fees', icon: Wallet },
    { to: '/homework', label: 'Homework', icon: NotebookPen },
    { to: '/my-attendance', label: 'My Attendance', icon: CalendarCheck },
    { to: '/calendar', label: 'Calendar', icon: CalendarRange },
    { to: '/library', label: 'Library', icon: BookOpen },
    { to: '/timetable', label: 'Timetable', icon: ListOrdered },
    { to: '/messages', label: 'Messages', icon: MessageSquare },
    { to: '/announcements', label: 'Announcements', icon: Megaphone },
  ],
  parent: [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/children', label: 'My Children', icon: UserRound },
    { to: '/my-fees', label: 'School Fees', icon: Wallet },
    { to: '/homework', label: 'Homework', icon: NotebookPen },
    { to: '/calendar', label: 'Calendar', icon: CalendarRange },
    { to: '/library', label: 'Library', icon: BookOpen },
    { to: '/messages', label: 'Messages', icon: MessageSquare },
    { to: '/announcements', label: 'Announcements', icon: Megaphone },
  ],
};

export default function AppLayout() {
  const { session, logout } = useAuth();
  const nav = useNavigate();
  const role = session?.user.role ?? 'admin';
  const items = NAV[role] ?? NAV.admin;
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifs, setNotifs] = useState<any[]>([]);
  const [unread, setUnread] = useState(0);
  const [logoFailed, setLogoFailed] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api<{ notifications: any[]; unread: number }>('GET', '/comms/notifications')
      .then((d) => { setNotifs(d.notifications); setUnread(d.unread); })
      .catch(() => undefined);
    const close = (e: MouseEvent) => {
      if (!notifRef.current?.contains(e.target as Node)) setNotifOpen(false);
      if (!profileRef.current?.contains(e.target as Node)) setProfileOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  useEffect(() => setSidebarOpen(false), [location.pathname]);

  const markRead = async () => {
    setUnread(0);
    await api('POST', '/comms/notifications/read').catch(() => undefined);
  };

  const initials = (session?.user.fullName ?? session?.user.username ?? '?')
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const title = items.find((it) => it.to === location.pathname)?.label ?? 'Dashboard';

  return (
    <div className="flex min-h-screen bg-brand-50">
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[268px] max-w-[86vw] flex-col bg-gradient-to-b from-brand-800 via-brand-900 to-[#00164b] text-white shadow-2xl shadow-brand-900/30 transition-transform lg:static lg:translate-x-0 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        <div className="flex h-[76px] shrink-0 items-center gap-3 border-b border-white/10 px-5">
          {session?.school.logoPath && !logoFailed ? (
            <img
              src={`/api/auth/logo/${session.school.code}`}
              alt=""
              onError={() => setLogoFailed(true)}
              className="h-10 w-10 rounded-xl bg-white object-contain p-1 shadow-sm"
            />
          ) : (
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 text-xs font-extrabold tracking-wide">
              {(session?.school.name ?? 'SL').slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <div className="truncate text-sm font-extrabold">{session?.school.name ?? 'LeoneSIS'}</div>
            <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-brand-200">{session?.school.code ?? 'School Portal'}</div>
          </div>
          <button className="ml-auto rounded-lg p-1.5 text-white/70 hover:bg-white/10 hover:text-white lg:hidden" onClick={() => setSidebarOpen(false)}>
            <X size={18} />
          </button>
        </div>

        <div className="px-5 pb-2 pt-5">
          <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-brand-200/80">Menu</div>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-6">
          {items.map((it) => (
            <NavLink
              key={it.to}
              to={it.to}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13px] font-semibold transition ${
                  isActive
                    ? 'bg-brand-600 text-white shadow-lg shadow-brand-900/30'
                    : 'text-brand-100/80 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              <it.icon size={17} className="opacity-90 transition group-hover:opacity-100" />
              <span className="truncate">{it.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-white/10 p-4">
          <div className="rounded-2xl bg-white/10 p-3.5">
            <div className="flex items-center gap-2 text-xs font-bold">
              <Building2 size={14} /> Every Student. Every School.
            </div>
            <p className="mt-1 text-[10px] leading-relaxed text-brand-100/70">One secure system for Sierra Leone schools.</p>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-[76px] shrink-0 items-center gap-3 border-b border-brand-100 bg-white/95 px-4 backdrop-blur lg:px-7">
          <button className="rounded-xl p-2 text-brand-700 hover:bg-brand-50 lg:hidden" onClick={() => setSidebarOpen(true)}>
            <Menu size={20} />
          </button>
          <div className="hidden min-w-0 lg:block">
            <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-brand-400">School Portal</div>
            <div className="truncate text-sm font-extrabold text-brand-800">{title}</div>
          </div>
          <div className="ml-auto flex items-center gap-1.5">
            <div ref={notifRef} className="relative">
              <button
                onClick={() => { setNotifOpen((o) => !o); if (unread) setTimeout(markRead, 600); }}
                className="relative rounded-xl p-2.5 text-brand-600 hover:bg-brand-50"
                aria-label="Notifications"
              >
                <Bell size={19} />
                {unread > 0 && (
                  <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-success-500 px-1 text-[9px] font-extrabold text-white">
                    {unread > 9 ? '9+' : unread}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 z-40 mt-2 w-[320px] overflow-hidden rounded-2xl border border-brand-100 bg-white shadow-2xl shadow-brand-900/15">
                  <div className="flex items-center justify-between border-b border-brand-100 px-4 py-3">
                    <span className="text-sm font-extrabold text-brand-800">Notifications</span>
                    <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-bold text-brand-600">{unread} new</span>
                  </div>
                  <div className="max-h-80 overflow-y-auto">
                    {notifs.length === 0 && <div className="px-4 py-8 text-center text-xs text-brand-400">No notifications yet</div>}
                    {notifs.map((n) => (
                      <div key={n.id} className={`border-b border-brand-50 px-4 py-3 ${!n.read_at ? 'bg-brand-50/60' : ''}`}>
                        <div className="text-xs font-bold text-brand-800">{n.title}</div>
                        {n.body && <div className="mt-0.5 text-[11px] text-brand-500">{n.body}</div>}
                        <div className="mt-1 text-[10px] text-brand-400">{new Date(n.created_at).toLocaleString()}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div ref={profileRef} className="relative">
              <button
                onClick={() => setProfileOpen((o) => !o)}
                className="flex items-center gap-2 rounded-xl p-1.5 hover:bg-brand-50"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-600 text-[11px] font-extrabold text-white shadow-sm">
                  {initials}
                </div>
                <div className="hidden text-left md:block">
                  <div className="text-xs font-extrabold text-brand-800">{session?.user.fullName}</div>
                  <div className="text-[10px] font-semibold capitalize text-brand-400">{role}</div>
                </div>
              </button>
              {profileOpen && (
                <div className="absolute right-0 z-40 mt-2 w-56 overflow-hidden rounded-2xl border border-brand-100 bg-white shadow-2xl shadow-brand-900/15">
                  <div className="border-b border-brand-100 px-4 py-3">
                    <div className="text-xs font-extrabold text-brand-800">{session?.user.fullName}</div>
                    <div className="mt-0.5 text-[11px] text-brand-400">{session?.user.email ?? session?.user.username}</div>
                  </div>
                  <NavLink to="/settings" onClick={() => setProfileOpen(false)} className="flex items-center gap-2 px-4 py-3 text-xs font-semibold text-brand-600 hover:bg-brand-50">
                    <Settings size={14} /> Settings
                  </NavLink>
                </div>
              )}
            </div>
            <button
              onClick={async () => { await logout(); nav('/'); }}
              className="ml-1 flex items-center gap-1.5 rounded-xl border border-brand-100 bg-white px-3 py-2 text-xs font-bold text-brand-700 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600"
              title="Sign out"
            >
              <LogOut size={15} /> <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </header>

        <main className="min-w-0 flex-1 p-3 sm:p-5 lg:p-7 xl:p-9">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
