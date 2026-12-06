import React, { useState, Suspense } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Sidebar } from '@/components/layout/Sidebar';
import { Topbar } from '@/components/layout/Topbar';
import { MobileDrawer } from '@/components/layout/MobileDrawer';
import { ErrorBoundary } from '@/components/common/ErrorBoundary';
import '@/components/layout/workspaceChrome.css';

const OutletLoadingFallback: React.FC = () => (
  <div className="flex flex-col items-center justify-center min-h-[45vh] space-y-2.5 font-mono workspace-page-enter">
    <div className="w-7 h-7 rounded-full border-2 border-cyber-border border-t-cyber-primary animate-spin" />
    <span className="text-[11px] text-cyber-muted tracking-wider uppercase">Loading Workspace...</span>
  </div>
);

export const AppLayout: React.FC = () => {
  const location = useLocation();
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    return localStorage.getItem('websec_sidebar_collapsed') === 'true';
  });
  const [mobileNavOpen, setMobileNavOpen] = useState<boolean>(false);

  const toggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem('websec_sidebar_collapsed', String(next));
      return next;
    });
  };

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-cyber-bg font-sans text-cyber-text">
      {/* Desktop Sidebar */}
      <div className="hidden md:block">
        <Sidebar
          collapsed={collapsed}
          onToggleCollapse={toggleCollapse}
        />
      </div>

      {/* Mobile Drawer */}
      <MobileDrawer
        isOpen={mobileNavOpen}
        onClose={() => setMobileNavOpen(false)}
      />

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Topbar onOpenMobileNav={() => setMobileNavOpen(true)} />

        <main className="flex-1 overflow-y-auto bg-cyber-bg p-3 sm:p-4 md:p-5 lg:px-6 lg:py-5">
          <div className="w-full max-w-[1720px] mx-auto space-y-4">
            <ErrorBoundary key={location.pathname} resetKey={location.pathname}>
              <div key={location.pathname} className="workspace-page-enter">
                <Suspense fallback={<OutletLoadingFallback />}>
                  <Outlet />
                </Suspense>
              </div>
            </ErrorBoundary>
          </div>
        </main>
      </div>
    </div>
  );
};

export default AppLayout;
