import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth';
import type { ReactNode } from 'react';
import AppLayout from './components/AppLayout';
import LoginPage from './pages/LoginPage';

// Route-level code splitting: each page loads in its own chunk.
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage'));
const PlatformLoginPage = lazy(() => import('./pages/PlatformLoginPage'));
const PlatformPage = lazy(() => import('./pages/PlatformPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const StudentsPage = lazy(() => import('./pages/StudentsPage'));
const UsersPage = lazy(() => import('./pages/UsersPage'));
const ParentsPage = lazy(() => import('./pages/ParentsPage'));
const AcademicsPage = lazy(() => import('./pages/AcademicsPage'));
const SubjectsPage = lazy(() => import('./pages/SubjectsPage'));
const AttendancePage = lazy(() => import('./pages/AttendancePage'));
const ExamsPage = lazy(() => import('./pages/ExamsPage'));
const LibraryPage = lazy(() => import('./pages/LibraryPage'));
const TimetablePage = lazy(() => import('./pages/TimetablePage'));
const MessagesPage = lazy(() => import('./pages/MessagesPage'));
const AnnouncementsPage = lazy(() => import('./pages/AnnouncementsPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const MyResultsPage = lazy(() => import('./pages/MyResultsPage'));
const MyAttendancePage = lazy(() => import('./pages/MyAttendancePage'));
const ChildrenPage = lazy(() => import('./pages/ChildrenPage'));
const FeesPage = lazy(() => import('./pages/FeesPage'));
const HomeworkPage = lazy(() => import('./pages/HomeworkPage'));
const CalendarPage = lazy(() => import('./pages/CalendarPage'));
const ReportsPage = lazy(() => import('./pages/ReportsPage'));
const MyFeesPage = lazy(() => import('./pages/MyFeesPage'));

function PageFallback() {
  return <div className="flex min-h-[40vh] items-center justify-center text-sm text-slate-500">Loading…</div>;
}

function Protected({ children, roles }: { children: ReactNode; roles?: string[] }) {
  const { session, loading } = useAuth();
  if (loading) {
    return <div className="flex min-h-screen items-center justify-center bg-slate-100"><div className="text-sm text-slate-500">Loading…</div></div>;
  }
  if (!session) return <Navigate to="/" replace />;
  if (roles && !roles.includes(session.user.role)) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Suspense fallback={<PageFallback />}>
          <Routes>
            <Route path="/" element={<LoginPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/platform-login" element={<PlatformLoginPage />} />
            <Route path="/platform" element={<PlatformPage />} />
            <Route element={<Protected><AppLayout /></Protected>}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/students" element={<Protected roles={['admin', 'teacher']}><StudentsPage /></Protected>} />
              <Route path="/users" element={<Protected roles={['admin']}><UsersPage /></Protected>} />
              <Route path="/parents" element={<Protected roles={['admin']}><ParentsPage /></Protected>} />
              <Route path="/academics" element={<Protected roles={['admin', 'teacher']}><AcademicsPage /></Protected>} />
              <Route path="/subjects" element={<Protected roles={['admin', 'teacher']}><SubjectsPage /></Protected>} />
              <Route path="/attendance" element={<Protected roles={['admin', 'teacher']}><AttendancePage /></Protected>} />
              <Route path="/exams" element={<Protected roles={['admin', 'teacher']}><ExamsPage /></Protected>} />
              <Route path="/reports" element={<Protected roles={['admin', 'teacher']}><ReportsPage /></Protected>} />
              <Route path="/fees" element={<Protected roles={['admin']}><FeesPage /></Protected>} />
              <Route path="/my-fees" element={<Protected roles={['parent', 'student']}><MyFeesPage /></Protected>} />
              <Route path="/homework" element={<HomeworkPage />} />
              <Route path="/calendar" element={<CalendarPage />} />
              <Route path="/library" element={<LibraryPage />} />
              <Route path="/timetable" element={<TimetablePage />} />
              <Route path="/messages" element={<MessagesPage />} />
              <Route path="/announcements" element={<AnnouncementsPage />} />
              <Route path="/settings" element={<Protected roles={['admin']}><SettingsPage /></Protected>} />
              <Route path="/my-results" element={<Protected roles={['student', 'parent']}><MyResultsPage /></Protected>} />
              <Route path="/children" element={<Protected roles={['parent']}><ChildrenPage /></Protected>} />
              <Route path="/my-attendance" element={<Protected roles={['student']}><MyAttendancePage /></Protected>} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  );
}
