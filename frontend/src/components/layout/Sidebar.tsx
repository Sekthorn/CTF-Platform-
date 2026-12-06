import React, { useState, useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Flag,
  Compass,
  Trophy,
  Award,
  User,
  Settings,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Users,
  BookOpen,
  KeyRound,
  TrendingUp,
  FileText,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/context/AuthContext';
import { UserAvatar } from '@/components/common/UserAvatar';
import { getNavCounts } from '@/utils/navCounts';

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  onNavigate?: () => void;
}

interface NavItem {
  label: string;
  path: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
}

interface NavSection {
  title: string;
  items: NavItem[];
}

export const Sidebar: React.FC<SidebarProps> = ({
  collapsed,
  onToggleCollapse,
  onNavigate,
}) => {
  const { user, admin, logout, isAdmin } = useAuth();
  const currentUser = user || admin;

  const [challengeCount, setChallengeCount] = useState<number | null>(null);
  const [knowledgeCount, setKnowledgeCount] = useState<number | null>(null);

  // Floating Cyber Tooltip State for Collapsed Mode
  const [hoveredTooltip, setHoveredTooltip] = useState<{
    label: string;
    section?: string;
    badge?: string;
    top: number;
  } | null>(null);

  const showTooltip = (
    e: React.MouseEvent<HTMLElement>,
    label: string,
    section?: string,
    badge?: string
  ) => {
    if (!collapsed) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setHoveredTooltip({
      label,
      section,
      badge,
      top: rect.top + rect.height / 2,
    });
  };

  const hideTooltip = () => {
    setHoveredTooltip(null);
  };

  useEffect(() => {
    if (!collapsed) {
      setHoveredTooltip(null);
    }
  }, [collapsed]);

  useEffect(() => {
    let active = true;

    getNavCounts()
      .then((counts) => {
        if (!active) return;
        if (counts.challenges !== null) setChallengeCount(counts.challenges);
        if (counts.knowledge !== null) setKnowledgeCount(counts.knowledge);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const platformItems: NavItem[] = [
    { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
    {
      label: 'Challenges',
      path: '/challenges',
      icon: Flag,
      ...(challengeCount !== null ? { badge: String(challengeCount) } : {}),
    },
    {
      label: 'Security Knowledge',
      path: '/knowledge',
      icon: BookOpen,
      ...(knowledgeCount !== null ? { badge: String(knowledgeCount) } : {}),
    },
    { label: 'Learning Progress', path: '/learning-progress', icon: TrendingUp },
  ];

  const adminItems: NavItem[] = [
    { label: 'Dashboard', path: '/admin/dashboard', icon: LayoutDashboard },
    {
      label: 'Challenges',
      path: '/admin/challenges',
      icon: Flag,
      ...(challengeCount !== null ? { badge: String(challengeCount) } : {}),
    },
    {
      label: 'Knowledge Admin',
      path: '/admin/knowledge',
      icon: BookOpen,
      ...(knowledgeCount !== null ? { badge: String(knowledgeCount) } : {}),
    },
    { label: 'Cryptography Admin', path: '/admin/cryptography', icon: KeyRound },
    { label: 'Roadmap Inspector', path: '/learning-progress', icon: TrendingUp, badge: 'ADMIN' },
  ];

  if (isAdmin) {
    adminItems.push({ label: 'Admin Management', path: '/admin/admins', icon: Users });
  }

  const platformOverviewItems: NavItem[] = [
    ...(isAdmin
      ? [
          {
            label: 'Security Knowledge',
            path: '/knowledge',
            icon: BookOpen,
            ...(knowledgeCount !== null ? { badge: String(knowledgeCount) } : {}),
          },
        ]
      : []),
    { label: 'Learning Paths', path: '/learning-paths', icon: Compass },
    { label: 'Scoreboard', path: '/leaderboard', icon: Trophy },
    { label: 'Achievements', path: '/achievements', icon: Award },
    { label: 'Documentation', path: '/docs', icon: FileText },
  ];

  const sections: NavSection[] = [
    {
      title: isAdmin ? 'Administration' : 'CTF Arena',
      items: isAdmin ? adminItems : platformItems,
    },
    {
      title: 'Platform Overview',
      items: platformOverviewItems,
    },
    {
      title: 'Account',
      items: [
        { label: isAdmin ? 'Admin Profile' : 'My Profile', path: '/profile', icon: User },
        { label: isAdmin ? 'System Settings' : 'Account Settings', path: '/settings', icon: Settings },
      ],
    },
  ];

  const handleLogout = async () => {
    await logout();
    window.location.href = '/login';
  };

  return (
    <aside
      data-collapsed={collapsed ? 'true' : 'false'}
      onMouseLeave={hideTooltip}
      className={cn(
        'workspace-sidebar relative z-20 flex h-dvh flex-col border-r border-cyber-border/75 font-sans',
        collapsed ? 'w-20' : 'w-60 xl:w-64'
      )}
    >
      {/* Brand Header */}
      <div
        className={cn(
          'flex h-[72px] shrink-0 items-center border-b border-cyber-border/70 transition-[padding] duration-300',
          collapsed ? 'justify-center px-2' : 'justify-between px-4'
        )}
      >
        {collapsed ? (
          <button
            onClick={() => {
              hideTooltip();
              onToggleCollapse();
            }}
            onMouseEnter={(e) => showTooltip(e, 'Expand Sidebar', 'Navigation')}
            onMouseLeave={hideTooltip}
            className="workspace-brand-mark relative hover:brightness-95"
            aria-label="Expand Sidebar"
          >
            <img
              src="/websec-mark.svg"
              alt="WebSec CTF Logo"
              className="h-8 w-8 object-contain"
            />
            <span className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full border border-cyber-border bg-cyber-card text-cyber-primary shadow-sm">
              <ChevronRight className="w-2.5 h-2.5" />
            </span>
          </button>
        ) : (
          <>
            <NavLink
              to="/"
              onClick={onNavigate}
              className="flex min-w-0 items-center gap-2.5"
            >
              <span className="workspace-brand-mark"><img src="/websec-mark.svg" alt="" className="h-8 w-8 object-contain" /></span>
              <span className="workspace-sidebar-collapse-label truncate text-[15px] font-extrabold tracking-tight text-cyber-text">
                WebSec <span className="text-cyber-primary">CTF</span>
              </span>
            </NavLink>

            {/* Desktop Collapse Toggle */}
            <button
              onClick={onToggleCollapse}
              className="workspace-sidebar-control"
              title="Collapse Sidebar"
              aria-label="Collapse Sidebar"
            >
              <ChevronLeft className="w-4 h-4 transition-transform duration-300" />
            </button>
          </>
        )}
      </div>

      {/* Navigation Sections */}
      <nav aria-label="Main navigation" className="flex-1 space-y-5 overflow-y-auto overflow-x-hidden px-3 py-4">
        {sections.map((section, idx) => (
          <div key={section.title} className="space-y-1">
            {collapsed && idx > 0 && (
              <div className="mx-2 my-2.5 border-t border-cyber-border/60 transition-opacity duration-200" />
            )}
            <div className="workspace-sidebar-section-heading mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-widest text-cyber-muted">
              {section.title}
            </div>

            {section.items.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  onClick={() => {
                    hideTooltip();
                    onNavigate?.();
                  }}
                  onMouseEnter={(e) => showTooltip(e, item.label, section.title, item.badge)}
                  onMouseLeave={hideTooltip}
                  end={item.path === '/'}
                  aria-label={collapsed ? item.label : undefined}
                  className="workspace-nav-link"
                >
                  <Icon className="h-[17px] w-[17px] shrink-0" aria-hidden="true" />
                  <span className="workspace-sidebar-collapse-label flex-1 truncate">
                    {item.label}
                  </span>
                  {item.badge && (
                    <span className="workspace-nav-count workspace-sidebar-collapse-label">
                      {item.badge}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Bottom User Area */}
      <div className="space-y-1.5 border-t border-cyber-border/70 p-3">
        <NavLink
          to="/profile"
          onClick={() => {
            hideTooltip();
            onNavigate?.();
          }}
          onMouseEnter={(e) =>
            showTooltip(
              e,
              currentUser?.username || 'Researcher Profile',
              currentUser?.role === 'ADMIN' ? 'Security Admin' : 'Researcher Account'
            )
          }
          onMouseLeave={hideTooltip}
          className={cn(
            'flex items-center rounded-lg border border-cyber-border/70 bg-cyber-bg p-2 transition-all duration-200 hover:bg-cyber-elevated active:scale-[0.985]',
            collapsed ? 'justify-center gap-0 px-0' : 'gap-2.5'
          )}
        >
          <UserAvatar
            src={currentUser?.avatarUrl}
            alt={currentUser?.username || 'User Profile'}
            size="sm"
            role={currentUser?.role}
          />
          <div className="workspace-sidebar-collapse-label flex-1 min-w-0">
            <div className="truncate text-xs font-semibold text-cyber-text">
              {currentUser?.username || 'Player'}
            </div>
            <div className="truncate text-[11px] text-cyber-muted">
              {currentUser?.role === 'ADMIN' ? 'Security Admin' : 'Player Account'}
            </div>
          </div>
        </NavLink>

        <button
          onClick={() => {
            hideTooltip();
            handleLogout();
          }}
          onMouseEnter={(e) => showTooltip(e, 'Logout Session', 'Authentication')}
          onMouseLeave={hideTooltip}
          aria-label="Logout"
          className={cn(
            'flex min-h-9 w-full items-center rounded-lg px-3 py-1.5 text-xs font-medium text-cyber-muted transition-all duration-200 hover:bg-cyber-elevated hover:text-cyber-primary active:scale-[0.985]',
            collapsed ? 'justify-center gap-0 px-0' : 'gap-3'
          )}
        >
          <LogOut className="w-4 h-4 flex-shrink-0" />
          <span className="workspace-sidebar-collapse-label">Logout</span>
        </button>

        <div className="workspace-sidebar-section-heading px-2 pt-1 text-[10px] text-cyber-muted">
          © 2026 SEK Thorn
        </div>
      </div>

      {/* Floating Blueprint Tooltip for Collapsed Sidebar */}
      {collapsed && hoveredTooltip && (
        <div
          className="fixed z-50 pointer-events-none -translate-y-1/2 flex items-center px-3 py-1.5 rounded-md bg-cyber-card border border-cyber-border text-cyber-text text-xs font-mono shadow-md animate-in fade-in zoom-in-95 duration-100"
          style={{ left: '86px', top: hoveredTooltip.top }}
        >
          {/* Arrow pointing back to the icon */}
          <div className="absolute -left-1.5 top-1/2 -translate-y-1/2 w-2.5 h-2.5 rotate-45 bg-cyber-card border-l border-b border-cyber-border" />

          <div className="flex flex-col min-w-0">
            {hoveredTooltip.section && (
              <span className="text-[9px] font-mono uppercase tracking-wider text-cyber-primary leading-tight">
                {hoveredTooltip.section}
              </span>
            )}
            <div className="flex items-center gap-2">
              <span className="font-bold text-cyber-text tracking-wide whitespace-nowrap">
                {hoveredTooltip.label}
              </span>
              {hoveredTooltip.badge && (
                <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-cyber-elevated text-cyber-primary border border-cyber-border font-bold">
                  {hoveredTooltip.badge}
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};

export default Sidebar;
