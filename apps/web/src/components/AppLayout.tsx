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
  // The homepage carries the warm PIH-inspired treatment; inner pages keep the neutral canvas.
  const onDashboard = useLocation().pathname === '/dashboard';
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifs, setNotifs] = useState<any[]>([]);
  const [unread, setUnread] = useState(0);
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

  const markRead = async () => {
    setUnread(0);
    await api('POST', '/comms/notifications/read').catch(() => undefined);
  };

  const accent = session?.school.primaryColor ?? '#0f8a3d';

  return (
    <div className={`flex min-h-screen ${onDashboard ? 'bg-[#ece8e1]' : 'bg-slate-100'}`}>
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 max-w-[86vw] transform bg-[#3e362a] font-bold text-slate-200 transition-transform lg:static lg:translate-x-0 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        <div className="flex h-16 items-center gap-3 border-b border-white/10 px-5">
          {session?.school.logoPath ? (
            <img src={`/api/auth/logo/${session.school.code}`} alt="" className="h-9 w-9 rounded-xl bg-white object-contain p-0.5" />
          ) : (
            <div className="flex h-9 w-9 items-center justify-center rounded-xl text-sm font-bold text-white" style={{ backgroundColor: accent }}>
              {(session?.school.name ?? 'SL').slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <div className="truncate text-sm font-bold text-white">{session?.school.name}</div>
            <div className="text-[10px] font-bold text-slate-400">{session?.school.code}</div>
          </div>
          <button className="ml-auto lg:hidden" onClick={() => setSidebarOpen(false)}><X size={18} /></button>
        </div>
        <nav className="space-y-0.5 overflow-y-auto p-3 pb-24" style={{ maxHeight: 'calc(100vh - 4rem)' }}>
          {items.map((it) => (
            <NavLink
              key={it.to}
              to={it.to}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-bold transition ${isActive ? 'text-white shadow-sm' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`
              }
              style={({ isActive }) => (isActive ? { backgroundColor: accent } : undefined)}
            >
              <it.icon size={17} />
              {it.label}
            </NavLink>
          ))}
        </nav>
      </aside>

      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className={`sticky top-0 z-30 flex h-16 items-center gap-3 border-b px-4 backdrop-blur lg:px-6 ${onDashboard ? 'border-[#d9d2c4] bg-[#f8f4ec]/95' : 'border-slate-200 bg-white/90'}`}>
          <button className="rounded-lg p-2 hover:bg-slate-100 lg:hidden" onClick={() => setSidebarOpen(true)}><Menu size={18} /></button>
          <div className="hidden truncate text-sm font-semibold text-slate-700 lg:block">{session?.school.name}</div>
          <div className="ml-auto flex items-center gap-1.5">
            {/* Notifications */}
            <div ref={notifRef} className="relative">
              <button
                onClick={() => { setNotifOpen((o) => !o); if (unread) setTimeout(markRead, 600); }}
                className="relative rounded-xl p-2.5 text-slate-500 hover:bg-slate-100"
                aria-label="Notifications"
              >
                <Bell size={18} />
                {unread > 0 && (
                  <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-bold text-white">
                    {unread > 9 ? '9+' : unread}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 z-40 mt-2 w-80 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
                  <div className="border-b border-slate-100 px-4 py-3 text-sm font-semibold text-slate-800">Notifications</div>
                  <div className="max-h-80 overflow-y-auto">
                    {notifs.length === 0 && <div className="px-4 py-8 text-center text-xs text-slate-400">No notifications</div>}
                    {notifs.map((n) => (
                      <div key={n.id} className={`border-b border-slate-50 px-4 py-3 ${!n.read_at ? 'bg-blue-50/40' : ''}`}>
                        <div className="text-xs font-semibold text-slate-800">{n.title}</div>
                        {n.body && <div className="mt-0.5 text-[11px] text-slate-500">{n.body}</div>}
                        <div className="mt-1 text-[10px] text-slate-400">{new Date(n.created_at).toLocaleString()}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
            {/* Profile menu */}
            <div ref={profileRef} className="relative">
              <button
                onClick={() => setProfileOpen((o) => !o)}
                className="flex items-center gap-2 rounded-xl p-1.5 hover:bg-slate-100"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-white" style={{ backgroundColor: accent }}>
                  {(session?.user.fullName ?? session?.user.username ?? '?').split(' ').map((p) => p[0]).slice(0, 2).join('')}
                </div>
                <div className="hidden text-left md:block">
                  <div className="text-xs font-semibold text-slate-800">{session?.user.fullName}</div>
                  <div className="text-[10px] capitalize text-slate-400">{role}</div>
                </div>
              </button>
              {profileOpen && (
                <div className="absolute right-0 z-40 mt-2 w-52 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
                  <div className="px-4 py-3">
                    <div className="text-xs font-semibold text-slate-800">{session?.user.fullName}</div>
                    <div className="text-[11px] text-slate-400">{session?.user.email ?? session?.user.username}</div>
                  </div>
                </div>
              )}
            </div>
            {/* Sign out is always visible — no need to open the profile menu */}
            <button
              onClick={async () => { await logout(); nav('/'); }}
              className="ml-1 flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600"
              title="Sign out"
            >
              <LogOut size={15} /> <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </header>

        <main className={`min-w-0 flex-1 p-3 sm:p-5 lg:p-6 xl:p-8 ${onDashboard ? 'bg-[#ece8e1]' : ''}`}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
