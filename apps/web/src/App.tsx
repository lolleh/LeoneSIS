import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth';
import type { ReactNode } from 'react';
import AppLayout from './components/AppLayout';
import LoginPage from './pages/LoginPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import PlatformLoginPage from './pages/PlatformLoginPage';
import DashboardPage from './pages/DashboardPage';
import StudentsPage from './pages/StudentsPage';
import UsersPage from './pages/UsersPage';
import ParentsPage from './pages/ParentsPage';
import AcademicsPage from './pages/AcademicsPage';
import AttendancePage from './pages/AttendancePage';
import ExamsPage from './pages/ExamsPage';
import LibraryPage from './pages/LibraryPage';
import TimetablePage from './pages/TimetablePage';
import MessagesPage from './pages/MessagesPage';
import AnnouncementsPage from './pages/AnnouncementsPage';
import SettingsPage from './pages/SettingsPage';
import MyResultsPage from './pages/MyResultsPage';
import ChildrenPage from './pages/ChildrenPage';
import PlatformPage from './pages/PlatformPage';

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
            <Route path="/attendance" element={<Protected roles={['admin', 'teacher']}><AttendancePage /></Protected>} />
            <Route path="/exams" element={<Protected roles={['admin', 'teacher']}><ExamsPage /></Protected>} />
            <Route path="/library" element={<LibraryPage />} />
            <Route path="/timetable" element={<TimetablePage />} />
            <Route path="/messages" element={<MessagesPage />} />
            <Route path="/announcements" element={<AnnouncementsPage />} />
            <Route path="/settings" element={<Protected roles={['admin']}><SettingsPage /></Protected>} />
            <Route path="/my-results" element={<Protected roles={['student', 'parent']}><MyResultsPage /></Protected>} />
            <Route path="/children" element={<Protected roles={['parent']}><ChildrenPage /></Protected>} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
