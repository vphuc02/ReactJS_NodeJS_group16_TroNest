import React, { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './context/AuthContext';
import { ChatProvider } from './context/ChatContext';
import { ChatFloatingWidget } from './components/chat/ChatFloatingWidget';
import { ProtectedRoute } from './components/common/ProtectedRoute';

// Layouts
import { ClientLayout } from './components/layout/ClientLayout';
import { LandlordLayout } from './components/layout/LandlordLayout';
import { AdminLayout } from './components/layout/AdminLayout';

// Client Pages
import { HomePage } from './pages/client/HomePage';
import { RoomListPage } from './pages/client/RoomListPage';
import { RoomDetailPage } from './pages/client/RoomDetailPage';
import { LoginPage } from './pages/client/LoginPage';
import { RegisterPage } from './pages/client/RegisterPage';
import { ForgotPasswordPage } from './pages/client/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/client/ResetPasswordPage';
import { FavoritesPage } from './pages/client/FavoritesPage';
import { ProfilePage } from './pages/client/ProfilePage';
import { LandlordPublicDetailPage } from './pages/client/LandlordPublicDetailPage';
import { RoommateListPage } from './pages/client/RoommateListPage';
import { RoommateDetailPage } from './pages/client/RoommateDetailPage';
import { RoommateFormPage } from './pages/client/RoommateFormPage';
import { MyRoommatesPage } from './pages/client/MyRoommatesPage';
import { MessagesPage } from './pages/client/MessagesPage';

// Landlord Pages
import { LandlordDashboardPage } from './pages/landlord/LandlordDashboardPage';
import { LandlordRoomListPage } from './pages/landlord/LandlordRoomListPage';
import { LandlordRoomFormPage } from './pages/landlord/LandlordRoomFormPage';
import { LandlordProfilePage } from './pages/landlord/LandlordProfilePage';
import { LandlordVerificationPage } from './pages/landlord/LandlordVerificationPage';

// Admin Pages
import { AdminLoginPage } from './pages/admin/AdminLoginPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminRoomListPage } from './pages/admin/AdminRoomListPage';
import { AdminLandlordListPage } from './pages/admin/AdminLandlordListPage';
import { AdminUserListPage } from './pages/admin/AdminUserListPage';
import { AdminCategoryListPage } from './pages/admin/AdminCategoryListPage';
import { AdminRoommateListPage } from './pages/admin/AdminRoommateListPage';
import { AdminReviewListPage } from './pages/admin/AdminReviewListPage';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <AuthProvider>
        <ChatProvider>
        <Toaster
          position="top-right"
          toastOptions={{
            duration: 3500,
            style: {
              background: '#1C1B19',
              color: '#FAF7F2',
              fontSize: '13px',
              borderRadius: '16px',
              padding: '12px 18px',
              border: '1px solid rgba(255, 255, 255, 0.1)'
            },
            success: {
              iconTheme: {
                primary: '#10b981',
                secondary: '#fff'
              }
            },
            error: {
              iconTheme: {
                primary: '#ef4444',
                secondary: '#fff'
              }
            }
          }}
        />

        <Routes>
          {/* STANDALONE AUTH ROUTES (Giống hệt Pug SSR: Không bị Navbar/Footer đè) */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/admin/login" element={<AdminLoginPage />} />

          {/* CLIENT PORTAL ROUTES (Có Navbar và Footer) */}
          <Route element={<ClientLayout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/rooms" element={<RoomListPage />} />
            <Route path="/rooms/detail/:id" element={<RoomDetailPage />} />
            <Route path="/roommates" element={<RoommateListPage />} />
            <Route path="/roommates/detail/:id" element={<RoommateDetailPage />} />
            <Route
              path="/roommates/my-posts"
              element={
                <ProtectedRoute>
                  <MyRoommatesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/roommates/create"
              element={
                <ProtectedRoute>
                  <RoommateFormPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/roommates/edit/:id"
              element={
                <ProtectedRoute>
                  <RoommateFormPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/messages"
              element={
                <ProtectedRoute>
                  <MessagesPage />
                </ProtectedRoute>
              }
            />
            <Route path="/landlords/:id" element={<LandlordPublicDetailPage />} />
            <Route path="/chu-tro/:id" element={<LandlordPublicDetailPage />} />
            <Route
              path="/favorites"
              element={
                <ProtectedRoute>
                  <FavoritesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <ProfilePage />
                </ProtectedRoute>
              }
            />
          </Route>

          {/* LANDLORD PORTAL ROUTES */}
          <Route
            path="/landlord"
            element={
              <ProtectedRoute allowedRoles={['LANDLORD']}>
                <LandlordLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="/landlord/dashboard" replace />} />
            <Route path="dashboard" element={<LandlordDashboardPage />} />
            <Route path="rooms" element={<LandlordRoomListPage />} />
            <Route path="rooms/create" element={<LandlordRoomFormPage />} />
            <Route path="rooms/edit/:id" element={<LandlordRoomFormPage />} />
            <Route path="roommates" element={<Navigate to="/roommates/my-posts" replace />} />
            <Route path="roommates/create" element={<Navigate to="/roommates/create" replace />} />
            <Route path="roommates/*" element={<Navigate to="/roommates/my-posts" replace />} />
            <Route path="verification" element={<LandlordVerificationPage />} />
            <Route path="profile" element={<LandlordProfilePage />} />
            <Route path="cccd-scan" element={<Navigate to="/landlord/verification" replace />} />
          </Route>

          {/* ADMIN PORTAL ROUTES */}
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']}>
                <AdminLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="/admin/dashboard" replace />} />
            <Route path="dashboard" element={<AdminDashboardPage />} />
            <Route path="rooms" element={<AdminRoomListPage />} />
            <Route path="roommates" element={<AdminRoommateListPage />} />
            <Route path="landlords" element={<AdminLandlordListPage />} />
            <Route path="users" element={<AdminUserListPage />} />
            <Route path="categories" element={<AdminCategoryListPage />} />
            <Route path="reviews" element={<AdminReviewListPage />} />
          </Route>

          {/* CATCH ALL: 404 */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <ChatFloatingWidget />
        </ChatProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
