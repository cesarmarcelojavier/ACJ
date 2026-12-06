import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';

export const ProtectedRoute: React.FC = () => {
  const { profile, loading } = useAuth();

  if (loading) {
    return <LoadingSpinner fullScreen label="Verificando sesión..." />;
  }

  if (!profile) {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
};
