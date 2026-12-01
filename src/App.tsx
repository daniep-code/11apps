import React, { useState, useEffect } from 'react';
import { 
  PanelLeftOpen,
  DollarSign,
  Languages,
  LogOut,
  User as UserIcon,
  Loader2,
  RefreshCw,
  Cloud,
  X,
  FileText
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import IncomeTracker from './components/IncomeTracker';
import Translations from './components/Translations';
import MonthlyWork from './components/MonthlyWork';
import LoginView from './components/LoginView';
import { auth, signInWithGoogle, logout, onAuthStateChanged, type User } from './lib/firebase';
import { pushAllLocalDataToCloud, onSyncStatusChange, type SyncStatus } from './lib/cloudSync';

type AppId = 'incomes' | 'translations' | 'monthly-work';

interface NavApp {
  id: AppId;
  name: string;
  icon: React.ComponentType<{ className?: string }>;
}

const APPS: NavApp[] = [
  { id: 'incomes', name: 'Incomes Tracking', icon: DollarSign },
  { id: 'translations', name: 'Translations', icon: Languages },
  { id: 'monthly-work', name: 'Monthly work', icon: FileText },
];

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeId, setActiveId] = useState<AppId>('incomes');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('synced');
  const [isManualSyncing, setIsManualSyncing] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const unsubscribeSync = onSyncStatusChange((status) => {
      setSyncStatus(status);
    });
    return () => unsubscribeSync();
  }, []);

  const handleLogin = async () => {
    await signInWithGoogle();
  };

  const handleLogout = async () => {
    try {
      await logout();
    } catch (err) {
      console.error('Error logging out:', err);
    }
  };

  const handleManualSync = async () => {
    if (!user) return;
    setIsManualSyncing(true);
    try {
      await pushAllLocalDataToCloud(user.uid);
    } finally {
      setTimeout(() => setIsManualSyncing(false), 600);
    }
  };

  // Loading screen while verifying auth session
  if (loading) {
    return (
      <div className="h-screen w-full flex flex-col items-center justify-center bg-neutral-100">
        <Loader2 className="w-8 h-8 animate-spin text-neutral-800 mb-3" />
        <p className="text-xs text-neutral-500 font-medium tracking-wide">Loading ElevenApps...</p>
      </div>
    );
  }

  // Not logged in: Show the dedicated Google Login screen
  if (!user) {
    return <LoginView onLogin={handleLogin} />;
  }

  // Logged in: Show apps and sidebar with Logout
  return (
    <div className="flex h-screen w-full bg-neutral-50 text-neutral-900 overflow-hidden font-sans relative">
      
      {/* Mobile Backdrop Overlay */}
      <AnimatePresence>
        {sidebarOpen && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 bg-black/40 z-40 backdrop-blur-xs md:hidden"
          />
        )}
      </AnimatePresence>

      {/* Sidebar Container with Hover-to-Deploy */}
      <div 
        className={`absolute top-0 bottom-0 left-0 z-50 flex ${
          sidebarOpen ? 'w-[280px]' : 'w-10'
        }`}
        onMouseEnter={() => setSidebarOpen(true)}
        onMouseLeave={() => setSidebarOpen(false)}
      >
        {/* Collapsed Trigger Area */}
        <div 
          className={`h-full w-10 bg-white border-r border-neutral-200 shadow-sm hover:bg-neutral-50 flex flex-col items-center py-4 cursor-pointer transition-colors ${
            sidebarOpen ? 'hidden' : 'flex'
          }`}
          onClick={() => setSidebarOpen(true)}
        >
          <div className="flex flex-col items-center h-full w-full min-w-[40px]">
            <div className="w-7 h-7 flex items-center justify-center rounded-md bg-neutral-100 mb-4 mt-1">
              <svg viewBox="0 0 20 24" className="h-3 w-auto fill-current text-black">
                <rect x="0" y="0" width="7" height="24" />
                <rect x="13" y="0" width="7" height="24" />
              </svg>
            </div>
            
            <div className="flex-1 flex items-center justify-center">
              <PanelLeftOpen className="w-4 h-4 text-neutral-400" />
            </div>

            {/* Bottom collapsed user icon / sync dot */}
            <div className="mt-auto flex flex-col items-center gap-2">
              <div 
                className={`w-2 h-2 rounded-full ${syncStatus === 'saving' ? 'bg-amber-400 animate-pulse' : syncStatus === 'error' ? 'bg-rose-500' : 'bg-emerald-500'}`} 
                title={`Cloud status: ${syncStatus}`}
              />
              {user.photoURL ? (
                <img 
                  src={user.photoURL} 
                  alt={user.displayName || 'User'} 
                  referrerPolicy="no-referrer"
                  className="w-6 h-6 rounded-full border border-neutral-200 object-cover"
                />
              ) : (
                <div className="w-6 h-6 rounded-full bg-neutral-200 text-neutral-600 flex items-center justify-center text-[10px] font-bold">
                  {user.displayName ? user.displayName.charAt(0).toUpperCase() : <UserIcon className="w-3 h-3" />}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Expanded Sidebar */}
        <AnimatePresence initial={false}>
          {sidebarOpen && (
            <motion.div 
              initial={{ x: '-100%', opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: '-100%', opacity: 0 }}
              transition={{ type: 'spring', bounce: 0, duration: 0.25 }}
              className="absolute top-0 bottom-0 left-0 w-[280px] bg-white border-r border-neutral-200 flex flex-col shadow-2xl h-full"
            >
              <div className="p-4 border-b border-neutral-100 flex items-center justify-between">
                <div className="flex items-center text-black">
                  <div className="text-[1.15rem] tracking-tight flex items-center leading-none">
                    <svg viewBox="0 0 26 24" className="w-auto fill-current" style={{ height: '0.74em', marginTop: '-0.04em' }}>
                      <rect x="0" y="0" width="7" height="24" />
                      <rect x="13" y="0" width="7" height="24" />
                    </svg>
                    <span className="font-bold">Eleven</span>
                    <span className="font-normal">Apps</span>
                  </div>
                </div>
                <button
                  onClick={() => setSidebarOpen(false)}
                  className="p-1.5 text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer"
                  title="Close menu"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Navigation list */}
              <div className="flex-1 overflow-y-auto p-3 space-y-1">
                <div className="text-xs font-semibold text-neutral-400 uppercase tracking-wider mb-3 px-2 mt-2">
                  My Apps
                </div>
                
                {APPS.map((app) => {
                  const Icon = app.icon;
                  const isActive = activeId === app.id;
                  return (
                    <button
                      key={app.id}
                      onClick={() => {
                        setActiveId(app.id);
                        setSidebarOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg transition-all duration-200 group text-sm cursor-pointer ${
                        isActive 
                          ? 'bg-neutral-100 text-black font-medium' 
                          : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900'
                      }`}
                    >
                      <div className="flex items-center gap-3 truncate">
                        <Icon className={`w-4 h-4 flex-shrink-0 ${isActive ? 'text-black' : 'text-neutral-400'}`} />
                        <span className="truncate">{app.name}</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Bottom user profile, Cloud Sync status & Log Out button */}
              <div className="p-3 border-t border-neutral-200 bg-neutral-50/70">
                {/* Cloud Sync Status Bar */}
                <div 
                  className="flex items-center justify-between px-2.5 py-1.5 mb-2.5 text-xs bg-white border border-neutral-200/80 rounded-xl shadow-xs"
                  title={
                    syncStatus === 'quota-exceeded'
                      ? 'Daily cloud write quota reached. All data is saved safely in local storage.'
                      : syncStatus === 'error'
                      ? 'Temporary sync error (saved locally)'
                      : syncStatus === 'saving'
                      ? 'Saving to cloud...'
                      : 'All changes synced with cloud'
                  }
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div className={`w-2 h-2 rounded-full shrink-0 ${
                      syncStatus === 'saving' 
                        ? 'bg-amber-400 animate-pulse' 
                        : syncStatus === 'quota-exceeded' 
                        ? 'bg-amber-500' 
                        : syncStatus === 'error' 
                        ? 'bg-rose-500' 
                        : 'bg-emerald-500'
                    }`} />
                    <span className="text-[11px] font-medium text-neutral-600 truncate">
                      {syncStatus === 'saving' 
                        ? 'Saving to cloud...' 
                        : syncStatus === 'quota-exceeded'
                        ? 'Saved locally (Quota reached)'
                        : syncStatus === 'error' 
                        ? 'Sync error' 
                        : 'Cloud Synced'}
                    </span>
                  </div>
                  <button
                    onClick={handleManualSync}
                    disabled={isManualSyncing || syncStatus === 'quota-exceeded'}
                    className="p-1 text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
                    title={syncStatus === 'quota-exceeded' ? 'Cloud quota reached for today' : 'Force sync data with cloud now'}
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isManualSyncing ? 'animate-spin text-indigo-600' : ''}`} />
                  </button>
                </div>

                {/* User info */}
                <div className="flex items-center gap-3 px-2 py-1.5 mb-2">
                  {user.photoURL ? (
                    <img 
                      src={user.photoURL} 
                      alt={user.displayName || 'User'} 
                      referrerPolicy="no-referrer"
                      className="w-8 h-8 rounded-full border border-neutral-300 object-cover shrink-0" 
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-700 font-bold flex items-center justify-center text-xs shrink-0">
                      {user.displayName ? user.displayName.charAt(0).toUpperCase() : <UserIcon className="w-4 h-4" />}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-neutral-800 truncate leading-tight">
                      {user.displayName || 'User'}
                    </p>
                    <p className="text-[11px] text-neutral-500 truncate leading-tight mt-0.5">
                      {user.email}
                    </p>
                  </div>
                </div>

                {/* Log Out Button */}
                <button
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-rose-600 hover:text-rose-700 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition-all cursor-pointer"
                  title="Log out"
                >
                  <LogOut className="w-4 h-4 shrink-0" />
                  <span>Log out</span>
                </button>
              </div>

            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 relative bg-neutral-100/50 ml-10">
        <main className="flex-1 relative overflow-auto">
          {activeId === 'incomes' ? (
            <IncomeTracker />
          ) : activeId === 'translations' ? (
            <Translations />
          ) : (
            <MonthlyWork />
          )}
        </main>
      </div>

    </div>
  );
}
