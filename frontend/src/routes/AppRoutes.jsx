import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from '../components/ProtectedRoute';
import { getDashboardPathForRole, useAuth } from '../context/AuthContext';
import { MainLayout } from '../layouts/MainLayout';
import { AddPropertyPage } from '../pages/AddPropertyPage';
import { AdminAuditLogsPage } from '../pages/admin/AdminAuditLogsPage';
import { AdminDashboardPage } from '../pages/admin/AdminDashboardPage';
import { AdminPropertiesPage } from '../pages/admin/AdminPropertiesPage';
import { AdminReportsPage } from '../pages/admin/AdminReportsPage';
import { AdminUsersPage } from '../pages/admin/AdminUsersPage';
import { AdminVerificationPage } from '../pages/AdminVerificationPage';
import { ConversationsPage } from '../pages/ConversationsPage';
import { EditPropertyPage } from '../pages/EditPropertyPage';
import { ExplorePage } from '../pages/ExplorePage';
import { HomePage } from '../pages/HomePage';
import { LoginPage } from '../pages/LoginPage';
import { MyPropertiesPage } from '../pages/MyPropertiesPage';
import { MyReportsPage } from '../pages/MyReportsPage';
import { OwnerApplicationDetailPage } from '../pages/OwnerApplicationDetailPage';
import { OwnerApplicationsPage } from '../pages/OwnerApplicationsPage';
import { OwnerDashboardPage } from '../pages/OwnerDashboardPage';
import { OwnerVerificationPage } from '../pages/OwnerVerificationPage';
import { ProfilePage } from '../pages/ProfilePage';
import { PropertyDetailPage } from '../pages/PropertyDetailPage';
import { PropertyPreviewPage } from '../pages/PropertyPreviewPage';
import { RegisterPage } from '../pages/RegisterPage';
import { SavedPropertiesPage } from '../pages/SavedPropertiesPage';
import { TenantApplicationDetailPage } from '../pages/TenantApplicationDetailPage';
import { TenantApplicationsPage } from '../pages/TenantApplicationsPage';
import { TenantDashboardPage } from '../pages/TenantDashboardPage';
import { TenantVerificationPage } from '../pages/TenantVerificationPage';
import { VerificationCenterPage } from '../pages/VerificationCenterPage';

function DashboardRedirect() {
  const { user } = useAuth();
  return <Navigate to={getDashboardPathForRole(user?.role)} replace />;
}

export function AppRoutes() {
  return (
    <MainLayout>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/properties" element={<ExplorePage />} />
        <Route path="/properties/:propertyId" element={<PropertyDetailPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />

        <Route
          path="/favorites"
          element={
            <ProtectedRoute allowedRoles={['tenant']}>
              <SavedPropertiesPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <DashboardRedirect />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/tenant"
          element={
            <ProtectedRoute allowedRoles={['tenant']}>
              <TenantDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/owner"
          element={
            <ProtectedRoute allowedRoles={['owner']}>
              <OwnerDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/profile"
          element={
            <ProtectedRoute allowedRoles={['tenant', 'owner', 'reviewer', 'admin']}>
              <ProfilePage />
            </ProtectedRoute>
          }
        />

        {/* Phase 3 Verification Routes */}
        <Route
          path="/verification"
          element={
            <ProtectedRoute allowedRoles={['tenant', 'owner']}>
              <VerificationCenterPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/verification/tenant"
          element={
            <ProtectedRoute allowedRoles={['tenant']}>
              <TenantVerificationPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/verification/owner"
          element={
            <ProtectedRoute allowedRoles={['owner']}>
              <OwnerVerificationPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/verifications"
          element={
            <ProtectedRoute allowedRoles={['reviewer', 'admin']}>
              <AdminVerificationPage />
            </ProtectedRoute>
          }
        />

        {/* Phase 4 Owner Property Listing Routes */}
        <Route
          path="/owner/properties"
          element={
            <ProtectedRoute allowedRoles={['owner']}>
              <MyPropertiesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/owner/properties/new"
          element={
            <ProtectedRoute allowedRoles={['owner']}>
              <AddPropertyPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/owner/properties/:propertyId/edit"
          element={
            <ProtectedRoute allowedRoles={['owner']}>
              <EditPropertyPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/owner/properties/:propertyId/preview"
          element={
            <ProtectedRoute allowedRoles={['owner']}>
              <PropertyPreviewPage />
            </ProtectedRoute>
          }
        />

        {/* Phase 6 Rental Applications & Visit Scheduling Routes */}
        <Route
          path="/tenant/applications"
          element={
            <ProtectedRoute allowedRoles={['tenant']}>
              <TenantApplicationsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/tenant/applications/:applicationId"
          element={
            <ProtectedRoute allowedRoles={['tenant']}>
              <TenantApplicationDetailPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/owner/applications"
          element={
            <ProtectedRoute allowedRoles={['owner']}>
              <OwnerApplicationsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/owner/applications/:applicationId"
          element={
            <ProtectedRoute allowedRoles={['owner']}>
              <OwnerApplicationDetailPage />
            </ProtectedRoute>
          }
        />

        {/* Phase 7 Real-Time Direct Messaging Routes */}
        <Route
          path="/tenant/messages"
          element={
            <ProtectedRoute allowedRoles={['tenant']}>
              <ConversationsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/owner/messages"
          element={
            <ProtectedRoute allowedRoles={['owner']}>
              <ConversationsPage />
            </ProtectedRoute>
          }
        />

        {/* Phase 9 User Reporting & Admin Trust Management Routes */}
        <Route
          path="/reports"
          element={
            <ProtectedRoute allowedRoles={['tenant', 'owner']}>
              <MyReportsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/dashboard"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/users"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminUsersPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/properties"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminPropertiesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/reports"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminReportsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/audit-logs"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminAuditLogsPage />
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </MainLayout>
  );
}
