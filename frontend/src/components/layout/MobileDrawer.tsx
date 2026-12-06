import React, { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Flag,
  BookOpen,
  KeyRound,
  Compass,
  Trophy,
  Award,
  TrendingUp,
  User,
  Settings,
  X,
  LogOut,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { UserAvatar } from '@/components/common/UserAvatar';
import { getNavCounts } from '@/utils/navCounts';

interface MobileDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

export const MobileDrawer: React.FC<MobileDrawerProps> = ({
  isOpen,
  onClose,
}) => {
  const { user, admin, isAdmin, logout } = useAuth();
  const currentUser = user || admin;
  const [challengeCount, setChallengeCount] = useState<number | null>(null);
  const [knowledgeCount, setKnowledgeCount] = useState<number | null>(null);

  useEffect(() => {
    if (!isOpen) return;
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
  }, [isOpen]);

  if (!isOpen) return null;

  const sections = [
    {
      title: isAdmin ? 'Administration' : 'Learning',
      items: isAdmin
        ? [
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
            {
              label: 'Security Knowledge',
              path: '/knowledge',
              icon: BookOpen,
              ...(knowledgeCount !== null ? { badge: String(knowledgeCount) } : {}),
            },
            { label: 'Cryptography Admin', path: '/admin/cryptography', icon: KeyRound },
            { label: 'Learning Progress', path: '/learning-progress', icon: TrendingUp },
            { label: 'Learning Paths', path: '/learning-paths', icon: Compass },
          ]
        : [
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
            { label: 'Learning Paths', path: '/learning-paths', icon: Compass },
          ],
    },
    {
      title: 'Community',
      items: [
        { label: 'Leaderboard', path: '/leaderboard', icon: Trophy },
        { label: 'Achievements', path: '/achievements', icon: Award },
      ],
    },
    {
      title: 'Account',
      items: [
        { label: 'My Profile', path: '/profile', icon: User },
        { label: 'Settings', path: '/settings', icon: Settings },
      ],
    },
  ];

  return (
    <div className="fixed inset-0 z-50 md:hidden flex">
      {/* Backdrop */}
      <div
        className="workspace-backdrop-enter fixed inset-0 bg-cyber-text/35 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Drawer */}
      <div className="workspace-sidebar workspace-drawer-enter relative z-10 flex h-full w-72 max-w-[85vw] flex-col shadow-2xl">
        {/* Header */}
        <div className="flex h-[72px] shrink-0 items-center justify-between border-b border-cyber-border/70 px-4">
          <NavLink
            to="/"
            onClick={onClose}
            className="flex items-center space-x-3"
          >
            <span className="workspace-brand-mark"><img src="/websec-mark.svg" alt="" className="h-8 w-8" /></span>
            <span className="text-[15px] font-extrabold tracking-tight text-cyber-text">
              WebSec <span className="text-cyber-primary">CTF</span>
            </span>
          </NavLink>

          <button
            onClick={onClose}
            className="workspace-sidebar-control"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Links */}
        <nav aria-label="Mobile navigation" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
          {sections.map((section) => (
            <div key={section.title} className="space-y-1">
              <div className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-widest text-cyber-muted">
                {section.title}
              </div>

              {section.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    onClick={onClose}
                    end={item.path === '/'}
                    className="workspace-nav-link"
                  >
                    <Icon className="h-[17px] w-[17px] shrink-0" aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
                    {item.badge && (
                      <span className="workspace-nav-count">
                        {item.badge}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-cyber-border/70 p-4">
          <div className="flex items-center space-x-3">
            <UserAvatar
              src={currentUser?.avatarUrl}
              alt={currentUser?.username || 'Player'}
              size="xs"
              role={currentUser?.role}
            />
            <div className="text-xs">
              <div className="font-semibold text-cyber-text">{currentUser?.username || 'Player'}</div>
              <div className="text-[11px] text-cyber-muted">
                {currentUser?.role === 'ADMIN' ? 'Security Admin' : 'Researcher'}
              </div>
            </div>
          </div>
          <button
            onClick={() => {
              onClose();
              logout();
            }}
            className="workspace-sidebar-control"
            title="Logout"
            aria-label="Logout"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default MobileDrawer;
