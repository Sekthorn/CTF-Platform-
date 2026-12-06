import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useLocation, Link, useNavigate } from 'react-router-dom';
import {
  Menu,
  Search,
  Bell,
  ChevronDown,
  User,
  Settings,
  HelpCircle,
  CheckCircle2,
  Flag,
  Zap,
  PanelsTopLeft,
  Shield,
  LogOut,
  X,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { DifficultyBadge } from '@/components/ui/DifficultyBadge';
import { useAuth } from '@/context/AuthContext';
import { UserAvatar } from '@/components/common/UserAvatar';
import { mockChallenges } from '@/data/mock/challenges';

interface TopbarProps {
  onOpenMobileNav: () => void;
}

export const Topbar: React.FC<TopbarProps> = ({ onOpenMobileNav }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, admin, logout, isAdmin } = useAuth();
  const currentUser = user || admin;
  const [showNotifications, setShowNotifications] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  const notifRef = useRef<HTMLDivElement>(null);
  const userRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (mobileSearchOpen) searchInputRef.current?.focus();
  }, [mobileSearchOpen]);

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setShowNotifications(false);
      }
      if (userRef.current && !userRef.current.contains(e.target as Node)) {
        setShowUserMenu(false);
      }
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setIsSearchOpen(false);
        setMobileSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsSearchOpen(false);
        setMobileSearchOpen(false);
        setShowNotifications(false);
        setShowUserMenu(false);
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setMobileSearchOpen(true);
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Live matching challenges
  const searchResults = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return [];
    return mockChallenges
      .filter((c) => {
        const cat =
          typeof c.category === 'string'
            ? c.category
            : (c.category as any)?.name || '';
        return (
          c.title.toLowerCase().includes(q) ||
          c.shortDescription?.toLowerCase().includes(q) ||
          c.owaspReference?.toLowerCase().includes(q) ||
          c.cweReference?.toLowerCase().includes(q) ||
          cat.toLowerCase().includes(q) ||
          c.tags?.some((t) => t.toLowerCase().includes(q))
        );
      })
      .slice(0, 6);
  }, [searchQuery]);

  const getPageContext = (pathname: string) => {
    if (pathname.startsWith('/challenges/') || pathname.startsWith('/admin/challenges/')) {
      return { title: 'Challenge Workspace', subtitle: 'Interactive Penetration Testing Target' };
    }
    switch (pathname) {
      case '/':
      case '/dashboard':
        return { title: 'Dashboard', subtitle: 'Training overview' };
      case '/admin/dashboard':
        return { title: 'Admin Dashboard', subtitle: 'Platform overview' };
      case '/knowledge':
        return { title: 'Security Knowledge', subtitle: 'Defense lesson library' };
      case '/admin/knowledge':
        return { title: 'Knowledge Admin', subtitle: 'Manage defense lessons' };
      case '/learning-progress':
        return { title: 'Learning Progress', subtitle: 'Curriculum roadmap' };
      case '/admin/admins':
      case '/admin/management':
        return { title: 'Admin Management', subtitle: 'Manage Administrators & Security Audit Trail' };
      case '/admin/audit-logs':
        return { title: 'Audit Trail', subtitle: 'Tamper-Evident Security Event Log' };
      case '/challenges':
      case '/admin/challenges':
        return { title: 'Challenges', subtitle: 'Hands-on Web Security Labs' };
      case '/learning-paths':
        return { title: 'Learning Paths', subtitle: 'Offensive Security Roadmap' };
      case '/labs':
      case '/admin/labs':
        return { title: 'Practice Labs', subtitle: 'Dedicated Vulnerability Environments' };
      case '/leaderboard':
        return { title: 'Leaderboard', subtitle: 'Global Player Scoreboard' };
      case '/achievements':
        return { title: 'Achievements', subtitle: 'Exploitation Badges & Milestones' };
      case '/profile':
        return { title: 'Researcher Profile', subtitle: 'Personal Statistics & Solve History' };
      case '/settings':
        return {
          title: isAdmin ? 'Platform Settings' : 'Account Settings',
          subtitle: isAdmin
            ? 'Preferences & System Configurations'
            : 'Preferences & Account Configurations',
        };
      case '/docs':
        return { title: 'Documentation', subtitle: 'Standards & Rules of Engagement' };
      default:
        return { title: 'WebSec CTF', subtitle: 'Practical Penetration Testing Platform' };
    }
  };

  const { title, subtitle } = getPageContext(location.pathname);

  const handleSearchSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/challenges?q=${encodeURIComponent(searchQuery.trim())}`);
      setIsSearchOpen(false);
      setMobileSearchOpen(false);
    }
  };

  const handleSelectChallenge = (slug: string) => {
    navigate(`/challenges/${slug}`);
    setIsSearchOpen(false);
    setMobileSearchOpen(false);
    setSearchQuery('');
  };

  return (
    <header className="relative z-40 flex h-[72px] shrink-0 items-center justify-between gap-2 border-b border-cyber-border/75 bg-cyber-card px-3 sm:gap-4 md:px-6">
      {/* Left: Mobile Toggle & Page Context */}
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          onClick={onOpenMobileNav}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-cyber-border text-cyber-muted hover:bg-cyber-elevated hover:text-cyber-primary md:hidden"
          aria-label="Open Navigation"
        >
          <Menu className="w-5 h-5" />
        </button>

        <span className="hidden h-10 w-10 shrink-0 place-items-center rounded-lg border border-cyber-border/75 bg-cyber-elevated text-cyber-primary md:grid">
          <PanelsTopLeft className="h-[17px] w-[17px]" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 className="truncate text-lg font-bold leading-tight text-cyber-text md:text-xl">{title}</h2>
          <p className="mt-0.5 hidden truncate text-[11px] text-cyber-muted lg:block">
            {subtitle}
          </p>
        </div>
      </div>

      {/* Right: Search, Notifications & Profile */}
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
        {/* Search Bar with Live Cyber Dropdown */}
        <div ref={searchRef} className="relative">
          <button
            type="button"
            className="grid h-9 w-9 place-items-center rounded-lg border border-cyber-border text-cyber-muted hover:bg-cyber-elevated sm:hidden"
            aria-label="Open search"
            aria-expanded={mobileSearchOpen}
            onClick={() => setMobileSearchOpen((open) => !open)}
          >
            <Search className="h-4 w-4" aria-hidden="true" />
          </button>
          <div className={mobileSearchOpen
            ? 'fixed inset-x-3 top-[76px] rounded-lg border border-cyber-border bg-cyber-card p-2 shadow-lg sm:static sm:w-64 sm:border-0 sm:p-0 sm:shadow-none lg:w-80'
            : 'hidden sm:block sm:w-64 lg:w-80'}>
            <form onSubmit={handleSearchSubmit} className="relative w-full">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-cyber-muted" />
              <Input
                ref={searchInputRef}
                type="search"
                aria-label="Search challenges or CWE"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setIsSearchOpen(true);
                }}
                onFocus={() => {
                  if (searchQuery.trim()) setIsSearchOpen(true);
                }}
                placeholder="Search challenges or CWE"
                className="h-10 w-full rounded-lg border-cyber-border/75 bg-cyber-bg pl-9 pr-12 text-xs text-cyber-text shadow-none placeholder:text-cyber-muted [&::-webkit-search-cancel-button]:hidden"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setIsSearchOpen(false);
                  }}
                  className="absolute right-3 top-3 text-cyber-muted hover:text-cyber-text"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </form>

            {/* Live Search Results Popup */}
            {isSearchOpen && searchQuery.trim().length >= 1 && (
              <div className="absolute right-0 top-full z-50 mt-2 w-full max-w-[calc(100vw-1.5rem)] divide-y divide-cyber-border/60 overflow-hidden rounded-xl border border-cyber-border bg-cyber-card shadow-xl sm:w-80 lg:w-96">
                <div className="px-3.5 py-2 bg-cyber-bg/80 flex items-center justify-between text-[10px] font-mono text-cyber-muted">
                  <span>MATCHING CHALLENGES</span>
                  <span>{searchResults.length} shown</span>
                </div>

                <div className="max-h-72 overflow-y-auto divide-y divide-cyber-border/40">
                  {searchResults.length > 0 ? (
                    searchResults.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => handleSelectChallenge(c.slug)}
                        className="group flex w-full items-start justify-between gap-3 p-3 text-left transition-colors hover:bg-cyber-elevated/70"
                      >
                        <span className="min-w-0 flex-1 space-y-1">
                          <span className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-bold text-cyber-text group-hover:text-cyber-primary transition-colors line-clamp-1">
                              {c.title}
                            </span>
                            <DifficultyBadge difficulty={c.difficulty} />
                          </span>
                          <span className="flex items-center gap-1.5 truncate font-mono text-[10px] text-cyber-muted">
                            <span>{typeof c.category === 'object' && c.category !== null ? (c.category as any).name : c.category}</span>
                            {c.cweReference && (
                              <>
                                <span>•</span>
                                <span className="text-cyber-secondary font-semibold">{c.cweReference}</span>
                              </>
                            )}
                          </span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="text-xs font-mono font-bold text-cyber-primary">
                            +{c.points}
                          </span>
                          <span className="text-[9px] text-cyber-muted block font-mono">PTS</span>
                        </span>
                      </button>
                    ))
                  ) : (
                    <div className="p-4 text-center space-y-1 text-xs">
                      <p className="text-cyber-muted">No challenges matching "{searchQuery}"</p>
                      <p className="text-[10px] text-cyber-muted/60 font-mono">
                        Try searching by CWE (e.g. CWE-89) or vulnerability name.
                      </p>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => handleSearchSubmit()}
                  className="flex w-full items-center justify-center gap-1.5 bg-cyber-bg px-3.5 py-2.5 text-xs font-semibold text-cyber-primary transition-colors hover:bg-cyber-elevated"
                >
                  <span>View all results</span>
                  <span aria-hidden="true">→</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Notifications Dropdown */}
        <div className="relative" ref={notifRef}>
          <button
            onClick={() => setShowNotifications(!showNotifications)}
            className="relative grid h-9 w-9 place-items-center rounded-lg border border-cyber-border text-cyber-muted transition-colors hover:bg-cyber-elevated hover:text-cyber-primary"
            aria-label="Notifications"
            aria-expanded={showNotifications}
          >
            <Bell className="w-4 h-4" />
            <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full border border-white bg-cyber-primary" />
          </button>

          {showNotifications && (
            <div className="fixed inset-x-3 top-[76px] z-50 rounded-xl border border-cyber-border bg-cyber-card p-3 shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80">
              <div className="flex items-center justify-between pb-2 border-b border-cyber-border">
                <span className="text-xs font-semibold text-cyber-text font-mono">Platform Feed</span>
                <span className="text-[10px] text-cyber-primary font-mono font-semibold">3 New</span>
              </div>
              <div className="divide-y divide-cyber-border/60 text-xs">
                <div className="py-2.5 flex items-start gap-2.5">
                  <div className="w-6 h-6 rounded bg-success-pale border border-success-border text-success-ink flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Flag className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <p className="text-cyber-text font-medium text-[11px]">Unionized Infiltration Solved</p>
                    <p className="text-cyber-muted text-[10px]">You earned +100 points for successful exploitation.</p>
                  </div>
                </div>

                <div className="py-2.5 flex items-start gap-2.5">
                  <div className="w-6 h-6 rounded bg-cyber-elevated border border-cyber-border text-cyber-primary flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Zap className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <p className="text-cyber-text font-medium text-[11px]">New Lab: SSRF Metadata Leak</p>
                    <p className="text-cyber-muted text-[10px]">New AWS IMDSv1 extraction scenario published.</p>
                  </div>
                </div>

                <div className="py-2.5 flex items-start gap-2.5">
                  <div className="w-6 h-6 rounded bg-cyber-elevated border border-cyber-border text-cyber-secondary flex items-center justify-center flex-shrink-0 mt-0.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <p className="text-cyber-text font-medium text-[11px]">Badge Unlocked: Injection Specialist</p>
                    <p className="text-cyber-muted text-[10px]">Solved all beginner SQLi challenges.</p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* User Menu Dropdown */}
        <div className="relative" ref={userRef}>
          <button
            onClick={() => setShowUserMenu(!showUserMenu)}
            aria-label="Account menu"
            aria-expanded={showUserMenu}
            className="flex min-h-9 items-center gap-2 rounded-lg border border-cyber-border/80 bg-cyber-card px-1.5 py-1 transition-colors hover:bg-cyber-elevated sm:px-2"
          >
            <UserAvatar
              src={currentUser?.avatarUrl}
              alt={currentUser?.username || 'Player'}
              size="xs"
              role={currentUser?.role}
              showGlow={isAdmin}
            />
            <div className="text-left hidden md:block">
              <span className="block text-xs font-semibold text-cyber-text leading-tight">
                {currentUser?.username || 'Player'}
              </span>
              <span className="block text-[10px] text-cyber-muted">{isAdmin ? 'Administrator' : 'Player account'}</span>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-cyber-muted hidden sm:block" />
          </button>

          {showUserMenu && (
            <div className="absolute right-0 mt-2 w-56 rounded-xl border border-cyber-border bg-cyber-card shadow-2xl p-1.5 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
              <div className="px-3 py-2 border-b border-cyber-border mb-1">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-cyber-text">{currentUser?.username || 'Player'}</p>
                  <span className={`text-[9px] font-mono font-semibold px-1.5 py-0.5 rounded border ${isAdmin ? 'text-success-ink bg-success-pale border-success-border' : 'text-cyber-primary bg-cyber-elevated border-cyber-border'}`}>
                    {isAdmin ? 'ADMIN' : 'PLAYER'}
                  </span>
                </div>
                <p className="text-[10px] text-cyber-muted truncate font-mono mt-0.5">{currentUser?.email || 'player@websec.ctf'}</p>
              </div>

              {isAdmin && (
                <Link
                  to="/admin/management"
                  onClick={() => setShowUserMenu(false)}
                  className="flex items-center space-x-2 px-3 py-2 text-xs text-cyber-muted hover:text-cyber-text hover:bg-cyber-elevated rounded-lg transition-colors"
                >
                  <Shield className="w-4 h-4 text-cyber-primary" />
                  <span>Admin Management</span>
                </Link>
              )}

              <Link
                to="/profile"
                onClick={() => setShowUserMenu(false)}
                className="flex items-center space-x-2 px-3 py-2 text-xs text-cyber-muted hover:text-cyber-text hover:bg-cyber-elevated rounded-lg transition-colors"
              >
                <User className="w-4 h-4 text-cyber-primary" />
                <span>My Profile</span>
              </Link>

              <Link
                to="/settings"
                onClick={() => setShowUserMenu(false)}
                className="flex items-center space-x-2 px-3 py-2 text-xs text-cyber-muted hover:text-cyber-text hover:bg-cyber-elevated rounded-lg transition-colors"
              >
                <Settings className="w-4 h-4" />
                <span>Account Settings</span>
              </Link>

              <Link
                to="/docs"
                onClick={() => setShowUserMenu(false)}
                className="flex items-center space-x-2 px-3 py-2 text-xs text-cyber-muted hover:text-cyber-text hover:bg-cyber-elevated rounded-lg transition-colors"
              >
                <HelpCircle className="w-4 h-4" />
                <span>Documentation</span>
              </Link>

              <div className="border-t border-cyber-border my-1" />

              <button
                type="button"
                onClick={async () => {
                  setShowUserMenu(false);
                  await logout();
                  navigate('/login');
                }}
                className="w-full flex items-center space-x-2 px-3 py-2 text-xs text-cyber-danger hover:bg-rose-50 rounded-lg transition-colors text-left"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

export default Topbar;
