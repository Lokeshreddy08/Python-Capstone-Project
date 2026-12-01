import { useState, useEffect, useCallback } from 'react';
import { Navbar, type PageView } from './components/Navbar';
import { HomePage } from './components/HomePage';
import { AvailableFoodPage } from './components/AvailableFoodPage';
import { DonateFoodPage } from './components/DonateFoodPage';
import { AuthPage } from './components/AuthPage';
import { Dashboards } from './components/Dashboards';
import { ToastContainer, type ToastItem } from './components/Toast';
import { apiRequest, setAuthToken } from './lib/api';
import type { FoodDonation, PlatformStats, UserProfile } from './types';

export default function App() {
  const [currentPage, setCurrentPage] = useState<PageView>('home');
  const [user, setUser] = useState<UserProfile | null>(null);
  const [stats, setStats] = useState<PlatformStats | null>(null);
  const [featuredDonations, setFeaturedDonations] = useState<FoodDonation[]>([]);
  const [selectedDonation, setSelectedDonation] = useState<FoodDonation | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const addToast = useCallback((toast: Omit<ToastItem, 'id'>) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const loadGlobalData = useCallback(async () => {
    try {
      const [statsRes, donationsRes] = await Promise.all([
        apiRequest<PlatformStats>('/api/stats'),
        apiRequest<{ donations: FoodDonation[] }>('/api/donations'),
      ]);
      setStats(statsRes);
      setFeaturedDonations(donationsRes.donations);
    } catch {
      // silent fallback
    }
  }, []);

  useEffect(() => {
    loadGlobalData();
  }, [loadGlobalData]);

  const handleNavigate = (page: PageView, sectionId?: string) => {
    setCurrentPage(page);
    if (sectionId) {
      setTimeout(() => {
        const el = document.getElementById(sectionId);
        el?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleAuthSuccess = (authenticatedUser: UserProfile, token: string) => {
    setAuthToken(token);
    setUser(authenticatedUser);
    setCurrentPage('dashboard');
    loadGlobalData();
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setAuthToken(null);
    setUser(null);
    setCurrentPage('home');
  };

  const handleSelectDonationFromHome = (donation: FoodDonation) => {
    setSelectedDonation(donation);
    setCurrentPage('available');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAF9] text-[#0F2419]">
      <Navbar
        currentPage={currentPage}
        onNavigate={handleNavigate}
        user={user}
        onLogout={handleLogout}
      />

      <div className="flex-1">
        {currentPage === 'home' && (
          <HomePage
            stats={stats}
            featuredDonations={featuredDonations}
            onNavigate={handleNavigate}
            onSelectDonation={handleSelectDonationFromHome}
          />
        )}

        {currentPage === 'available' && (
          <AvailableFoodPage
            user={user}
            selectedDonation={selectedDonation}
            onSelectDonation={setSelectedDonation}
            onNavigate={handleNavigate}
            onRefreshGlobal={loadGlobalData}
          />
        )}

        {currentPage === 'donate' && (
          <DonateFoodPage
            user={user}
            onNavigate={handleNavigate}
            onSuccessRefresh={loadGlobalData}
          />
        )}

        {currentPage === 'auth' && <AuthPage onAuthSuccess={handleAuthSuccess} />}

        {currentPage === 'dashboard' && user && (
          <Dashboards
            user={user}
            onUserUpdated={setUser}
            onNavigate={handleNavigate}
            onRefreshGlobal={loadGlobalData}
            onNotify={addToast}
          />
        )}

        {currentPage === 'dashboard' && !user && (
          <AuthPage onAuthSuccess={handleAuthSuccess} />
        )}
      </div>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
