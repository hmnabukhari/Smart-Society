import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ProtectedRoute, getDashboardPathForRole } from './routes/ProtectedRoute';
import { DashboardLayout } from './layouts/DashboardLayout';
import { VendorFavoritesProvider } from './components/common/VendorFavorites';
import { ChatwootWidget } from './components/common/ChatwootWidget';

import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';

import { ResidentDashboard } from './pages/resident/ResidentDashboard';
import { ServiceMarketplace } from './pages/resident/ServiceMarketplace';
import { VendorDetailPage } from './pages/resident/VendorDetailPage';
import { MyBookingsPage } from './pages/resident/MyBookingsPage';
import { MyComplaintsPage } from './pages/resident/MyComplaintsPage';
import { DoctorsPage } from './pages/resident/DoctorsPage';
import { TutorsPage } from './pages/resident/TutorsPage';
import { GymsPage } from './pages/resident/GymsPage';
import { ResidentProfilePage } from './pages/resident/ResidentProfilePage';

import { VendorDashboard } from './pages/vendor/VendorDashboard';
import { VendorRequestsPage } from './pages/vendor/VendorRequestsPage';
import { VendorAvailabilityPage } from './pages/vendor/VendorAvailabilityPage';
import { VendorReviewsPage } from './pages/vendor/VendorReviewsPage';
import { VendorProfilePage } from './pages/vendor/VendorProfilePage';

import { AdminDashboard } from './pages/admin/AdminDashboard';
import { ManageComplaintsPage } from './pages/admin/ManageComplaintsPage';
import { ManageBookingsPage } from './pages/admin/ManageBookingsPage';
import { ManageResidentsPage } from './pages/admin/ManageResidentsPage';
import { ManageUnitsPage } from './pages/admin/ManageUnitsPage';
import { ManageVendorsPage } from './pages/admin/ManageVendorsPage';
import { ManageCategoriesPage } from './pages/admin/ManageCategoriesPage';
import { ManageDepartmentsPage } from './pages/admin/ManageDepartmentsPage';
import { ManageDirectoryPage } from './pages/admin/ManageDirectoryPage';
import { AdminAiInsightsPage } from './pages/admin/AdminAiInsightsPage';
import { AdminSettingsPage } from './pages/admin/AdminSettingsPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 20_000,
      retry: 1,
    },
  },
});

function RootRedirect() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={getDashboardPathForRole(user.role)} replace />;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <ChatwootWidget />
          <Routes>
            <Route path="/" element={<RootRedirect />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />

            {/* Resident Portal */}
            <Route element={<ProtectedRoute allowedRoles={['resident']} />}>
              <Route element={<VendorFavoritesProvider><DashboardLayout /></VendorFavoritesProvider>}>
                <Route path="/resident/dashboard" element={<ResidentDashboard />} />
                <Route path="/resident/services" element={<ServiceMarketplace />} />
                <Route path="/resident/vendors/:id" element={<VendorDetailPage />} />
                <Route path="/resident/bookings" element={<MyBookingsPage />} />
                <Route path="/resident/complaints" element={<MyComplaintsPage />} />
                <Route path="/resident/doctors" element={<DoctorsPage />} />
                <Route path="/resident/tutors" element={<TutorsPage />} />
                <Route path="/resident/gyms" element={<GymsPage />} />
                <Route path="/resident/profile" element={<ResidentProfilePage />} />
              </Route>
            </Route>

            {/* Vendor Portal */}
            <Route element={<ProtectedRoute allowedRoles={['vendor']} />}>
              <Route element={<DashboardLayout />}>
                <Route path="/vendor/dashboard" element={<VendorDashboard />} />
                <Route path="/vendor/requests" element={<VendorRequestsPage />} />
                <Route path="/vendor/availability" element={<VendorAvailabilityPage />} />
                <Route path="/vendor/reviews" element={<VendorReviewsPage />} />
                <Route path="/vendor/profile" element={<VendorProfilePage />} />
              </Route>
            </Route>

            {/* Admin Portal */}
            <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
              <Route element={<DashboardLayout />}>
                <Route path="/admin/dashboard" element={<AdminDashboard />} />
                <Route path="/admin/complaints" element={<ManageComplaintsPage />} />
                <Route path="/admin/bookings" element={<ManageBookingsPage />} />
                <Route path="/admin/residents" element={<ManageResidentsPage />} />
                <Route path="/admin/units" element={<ManageUnitsPage />} />
                <Route path="/admin/vendors" element={<ManageVendorsPage />} />
                <Route path="/admin/categories" element={<ManageCategoriesPage />} />
                <Route path="/admin/departments" element={<ManageDepartmentsPage />} />
                <Route path="/admin/directory" element={<ManageDirectoryPage />} />
                <Route path="/admin/ai-insights" element={<AdminAiInsightsPage />} />
                <Route path="/admin/settings" element={<AdminSettingsPage />} />
              </Route>
            </Route>

            <Route path="*" element={<RootRedirect />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
