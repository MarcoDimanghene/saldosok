import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import AppLayout from '../component/layout/AppLayout';
import ProtectedRoute from './ProtectedRoute';

const Login = lazy(() => import('../pages/Login/Login'));
const Dashboard = lazy(() => import('../pages/Dashboard/Dashboard'));
const Users = lazy(() => import('../pages/Users/Users'));
const Companies = lazy(() => import('../pages/Companies/Companies'));
const Invoices = lazy(() => import('../pages/Invoices/Invoices'));
const OperatingResults = lazy(() => import('../pages/OperatingResults/OperatingResults'));
const Reports = lazy(() => import('../pages/Reports/Reports'));
const ImportExcel = lazy(() => import('../pages/ImportExcel/ImportExcel'));
const PaymentRequests = lazy(() => import('../pages/PaymentRequests/PaymentRequests'));
const EmailVerification = lazy(() => import('../pages/EmailVerification/EmailVerification'));
const ForgotPassword = lazy(() => import('../pages/ForgotPassword/ForgotPassword'));
const ResetPassword = lazy(() => import('../pages/ResetPassword/ResetPassword'));
const Profile = lazy(() => import('../pages/Profile/Profile'));

const AppRoutes = () => (
  <Suspense fallback={<div role="status" aria-live="polite">Cargando página…</div>}>
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<Login />} />
      <Route path="/verify-email" element={<EmailVerification />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route
        element={(
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        )}
      >
        <Route path="/dashboard" element={<Dashboard />} />
        <Route
          path="/profile"
          element={(
            <ProtectedRoute fullAccessOnly>
              <Profile />
            </ProtectedRoute>
          )}
        />
        <Route path="/companies" element={<Companies />} />
        <Route path="/invoices" element={<Invoices />} />
        <Route path="/payment-requests" element={<PaymentRequests />} />
        <Route path="/operating-results" element={<OperatingResults />} />
        <Route path="/imports" element={<ImportExcel />} />
        <Route path="/reports" element={<Reports />} />
        <Route
          path="/users/*"
          element={(
            <ProtectedRoute usersAdminOnly>
              <Users />
            </ProtectedRoute>
          )}
        />
        <Route
          path="/users/audit"
          element={(
            <ProtectedRoute fullAccessOnly>
              <Navigate to="/audit" replace />
            </ProtectedRoute>
          )}
        />
        <Route
          path="/audit"
          element={(
            <ProtectedRoute fullAccessOnly>
              <Users />
            </ProtectedRoute>
          )}
        />
      </Route>
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  </Suspense>
);

export default AppRoutes;
