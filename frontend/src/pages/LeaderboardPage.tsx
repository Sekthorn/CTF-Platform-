import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Trophy,
  Search,
  Crown,
  Award,
  RefreshCw,
  ShieldAlert,
  Flag,
  Zap,
  BookOpen,
  ArrowRight,
  CheckCircle2,
  Layers,
  Target,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { DifficultyBadge } from '@/components/ui/DifficultyBadge';
import { apiClient } from '@/services/api';
import { collectPages } from '@/services/pagination';
import { getChallengeCatalog, type CatalogChallenge } from '@/services/challenges.service';
import { knowledgeService } from '@/services/knowledge.service';
import { LeaderboardUser, type KnowledgeProgress } from '@/types';
import { useAuth } from '@/context/AuthContext';
import { getAvatarUrl } from '@/data/avatars';
import { UserAvatar } from '@/components/common/UserAvatar';

interface ScoreboardPage {
  items: Array<{
    id: string;
    username: string;
    rank?: number;
    avatarUrl?: string | null;
    totalPoints: number;
    solvedChallengesCount: number;
    role: string;
  }>;
  pagination: { totalPages: number };
  isAdminView: boolean;
  totalParticipants: number;
}

const TIER_ORDER = ['BEGINNER', 'EASY', 'MEDIUM', 'HARD'] as const;

function getResearcherTier(points: number) {
  if (points >= 4000) return 'Elite Operator';
  if (points >= 2000) return 'Senior Hunter';
  if (points >= 750) return 'Security Specialist';
  if (points >= 150) return 'Apprentice Researcher';
  return 'Field Initiate';
}

async function getScoreboard() {
  const loadPage = async (page: number) => {
    const { data } = await apiClient.get<ScoreboardPage | { data: ScoreboardPage }>('/leaderboard', {
      params: { page, limit: 100 },
    });
    return 'data' in data ? data.data : data;
  };
  const first = await loadPage(1);
  const items = await collectPages(async (page) => {
    const result = page === 1 ? first : await loadPage(page);
    return { items: result.items, totalPages: result.pagination.totalPages };
  });
  return { ...first, items };
}

export const LeaderboardPage: React.FC = () => {
  const { user, isAdmin, isLoading: authLoading } = useAuth();
  const [users, setUsers] = useState<LeaderboardUser[]>([]);
  const [catalog, setCatalog] = useState<CatalogChallenge[]>([]);
  const [knowledgeProgress, setKnowledgeProgress] = useState<KnowledgeProgress | null>(null);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isAdminView, setIsAdminView] = useState(false);
  const [totalParticipants, setTotalParticipants] = useState<number>(1);
  const [search, setSearch] = useState('');
  const deferredSearch = React.useDeferredValue(search);

  const fetchLeaderboard = useCallback((showSpinner = false) => {
    if (showSpinner) setIsRefreshing(true);
    else setLoading(true);

    Promise.allSettled([
      getScoreboard(),
      getChallengeCatalog(),
      knowledgeService.getProgress(),
    ])
      .then(([boardRes, catalogRes, knowledgeRes]) => {
        if (boardRes.status === 'fulfilled' && boardRes.value?.items && Array.isArray(boardRes.value.items)) {
          const payload = boardRes.value;
          const apiUsers: LeaderboardUser[] = payload.items.map((item, index) => ({
            rank: item.rank || index + 1,
            id: item.id,
            username: item.username,
            handle: `@${item.username}`,
            avatar: getAvatarUrl(item.avatarUrl),
            country: 'Global',
            points: item.totalPoints,
            solvedCount: item.solvedChallengesCount || 0,
            streakDays: 5,
            badge: item.role === 'ADMIN' ? 'Root Administrator' : 'Security Researcher',
          }));
          setUsers(apiUsers);
          setIsAdminView(Boolean(payload.isAdminView));
          setTotalParticipants(payload.totalParticipants || apiUsers.length);
        } else if (user) {
          setUsers([
            {
              rank: 1,
              id: user.id,
              username: user.username,
              handle: `@${user.username}`,
              avatar: getAvatarUrl(user.avatarUrl),
              country: 'Global',
              points: 0,
              solvedCount: 0,
              streakDays: 1,
              badge: isAdmin ? 'Root Administrator' : 'Security Researcher',
            },
          ]);
          setTotalParticipants(1);
        } else {
          setUsers([]);
          setTotalParticipants(0);
        }

        if (catalogRes.status === 'fulfilled' && Array.isArray(catalogRes.value)) {
          setCatalog(catalogRes.value);
        }
        if (knowledgeRes.status === 'fulfilled' && knowledgeRes.value) {
          setKnowledgeProgress(knowledgeRes.value);
        }
      })
      .finally(() => {
        setLoading(false);
        setIsRefreshing(false);
      });
  }, [user, isAdmin]);

  useEffect(() => {
    fetchLeaderboard();
  }, [fetchLeaderboard]);

  const arenaStats = useMemo(() => {
    const totalChallenges = catalog.length;
    const solvedChallenges = catalog.filter((c) => c.isSolved);
    const totalPoolPoints = catalog.reduce((sum, c) => sum + (c.points || 0), 0);
    const earnedFromCatalog = solvedChallenges.reduce((sum, c) => sum + (c.points || 0), 0);

    const tierBreakdown = TIER_ORDER.map((tier) => {
      const items = catalog.filter((c) => c.difficulty === tier);
      const solved = items.filter((c) => c.isSolved);
      const earnedPts = solved.reduce((sum, c) => sum + (c.points || 0), 0);
      const maxPts = items.reduce((sum, c) => sum + (c.points || 0), 0);
      const pct = items.length > 0 ? Math.round((solved.length / items.length) * 100) : 0;
      return {
        tier,
        label: tier.charAt(0) + tier.slice(1).toLowerCase(),
        solved: solved.length,
        total: items.length,
        earnedPts,
        maxPts,
        pct,
      };
    });

    const catMap = new Map<
      string,
      { slug: string; name: string; solved: number; total: number; earnedPts: number; maxPts: number }
    >();
    for (const c of catalog) {
      const slug = c.category?.slug || 'general';
      const name = c.category?.name || 'General';
      const curr = catMap.get(slug) || { slug, name, solved: 0, total: 0, earnedPts: 0, maxPts: 0 };
      curr.total += 1;
      curr.maxPts += c.points || 0;
      if (c.isSolved) {
        curr.solved += 1;
        curr.earnedPts += c.points || 0;
      }
      catMap.set(slug, curr);
    }

    const categories = Array.from(catMap.values())
      .sort((a, b) => b.solved - a.solved || b.earnedPts - a.earnedPts || b.total - a.total)
      .slice(0, 6);

    return {
      totalChallenges,
      solvedChallenges,
      totalPoolPoints,
      earnedFromCatalog,
      tierBreakdown,
      categories,
    };
  }, [catalog]);

  // Loading Skeleton State
  if (authLoading || loading) {
    return (
      <div className="space-y-6 font-sans">
        <div className="flex items-center justify-between pb-1">
          <div className="space-y-2">
            <div className="h-6 w-48 bg-cyber-elevated rounded animate-pulse" />
            <div className="h-3.5 w-72 bg-cyber-elevated/70 rounded animate-pulse" />
          </div>
          <div className="h-9 w-24 bg-cyber-elevated rounded-md animate-pulse" />
        </div>
        <div className="h-44 rounded-xl border border-cyber-border bg-cyber-card animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 h-64 rounded-xl border border-cyber-border bg-cyber-card animate-pulse" />
          <div className="lg:col-span-5 h-64 rounded-xl border border-cyber-border bg-cyber-card animate-pulse" />
        </div>
      </div>
    );
  }

  const currentUsername = user?.username || '';

  // ==========================================
  // VIEW A: ADMIN MASTER SCOREBOARD
  // ==========================================
  if (isAdminView) {
    const filteredUsers = users.filter(
      (u) =>
        u.username.toLowerCase().includes(deferredSearch.toLowerCase()) ||
        u.handle.toLowerCase().includes(deferredSearch.toLowerCase()),
    );
    const top3 = users.slice(0, 3);

    return (
      <div className="space-y-6 font-sans">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-1">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl md:text-2xl font-bold text-cyber-text tracking-tight flex items-center gap-2">
                <Trophy className="w-5 h-5 text-cyber-warning" />
                Global Leaderboard
              </h1>
              <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-amber-950 text-cyber-warning border border-amber-700/30 flex items-center gap-1">
                <ShieldAlert className="w-3 h-3" />
                ADMIN MASTER VIEW ({totalParticipants} Participants)
              </span>
            </div>
            <p className="text-xs md:text-sm text-cyber-muted mt-0.5">
              Full administrative scoreboard across all platform participants.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-cyber-muted" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search researcher..."
                className="pl-8 text-xs h-9 bg-cyber-card border-cyber-border text-cyber-text placeholder:text-cyber-muted/60"
              />
            </div>
            <button
              onClick={() => fetchLeaderboard(true)}
              disabled={isRefreshing}
              title="Refresh Leaderboard"
              className="p-2 rounded-md border border-cyber-border bg-cyber-card hover:bg-cyber-elevated text-cyber-text hover:text-cyber-primary transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-cyber-primary' : ''}`} />
            </button>
          </div>
        </div>

        {/* Podium for Admin */}
        {top3.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
            {top3[1] && (
              <div className="rounded-xl border border-cyber-border bg-cyber-card p-5 flex flex-col items-center text-center space-y-3 order-2 md:order-1 shadow-sm">
                <div className="w-8 h-8 rounded-full bg-cyber-elevated text-cyber-text font-bold font-mono flex items-center justify-center text-xs border border-cyber-border">
                  #2
                </div>
                <UserAvatar src={top3[1]?.avatar} alt={top3[1]?.username} size="lg" />
                <div>
                  <h3 className="font-bold text-cyber-text text-sm">{top3[1]?.username}</h3>
                  <p className="text-xs text-cyber-muted font-mono">{top3[1]?.handle}</p>
                </div>
                <div className="text-cyber-primary font-mono font-bold text-base">
                  {top3[1]?.points} <span className="text-xs text-cyber-muted font-normal">PTS</span>
                </div>
                <span className="text-[10px] font-mono px-2.5 py-0.5 rounded border border-cyber-border bg-cyber-bg text-cyber-muted">
                  {top3[1]?.solvedCount} Solves
                </span>
              </div>
            )}

            {top3[0] && (
              <div className="rounded-xl border border-amber-700/35 bg-cyber-card p-6 flex flex-col items-center text-center space-y-3 order-1 md:order-2 shadow-sm blueprint-grid">
                <div className="w-9 h-9 rounded-full bg-amber-950 text-cyber-warning font-bold font-mono flex items-center justify-center text-sm border border-amber-700/35">
                  <Crown className="w-4 h-4 text-cyber-warning" />
                </div>
                <UserAvatar src={top3[0]?.avatar} alt={top3[0]?.username} size="xl" showGlow={true} />
                <div>
                  <h3 className="font-extrabold text-cyber-text text-base">{top3[0]?.username}</h3>
                  <p className="text-xs text-cyber-muted font-mono">{top3[0]?.handle}</p>
                </div>
                <div className="text-cyber-warning font-mono font-extrabold text-xl">
                  {top3[0]?.points} <span className="text-xs text-cyber-muted font-normal">PTS</span>
                </div>
                <span className="text-[10px] font-mono px-2.5 py-0.5 rounded bg-amber-950 text-cyber-warning border border-amber-700/30 font-semibold">
                  {top3[0]?.solvedCount} Solves
                </span>
              </div>
            )}

            {top3[2] && (
              <div className="rounded-xl border border-cyber-border bg-cyber-card p-5 flex flex-col items-center text-center space-y-3 order-3 shadow-sm">
                <div className="w-8 h-8 rounded-full bg-cyber-elevated text-cyber-secondary font-bold font-mono flex items-center justify-center text-xs border border-cyber-border">
                  #3
                </div>
                <UserAvatar src={top3[2]?.avatar} alt={top3[2]?.username} size="lg" />
                <div>
                  <h3 className="font-bold text-cyber-text text-sm">{top3[2]?.username}</h3>
                  <p className="text-xs text-cyber-muted font-mono">{top3[2]?.handle}</p>
                </div>
                <div className="text-cyber-primary font-mono font-bold text-base">
                  {top3[2]?.points} <span className="text-xs text-cyber-muted font-normal">PTS</span>
                </div>
                <span className="text-[10px] font-mono px-2.5 py-0.5 rounded border border-cyber-border bg-cyber-bg text-cyber-muted">
                  {top3[2]?.solvedCount} Solves
                </span>
              </div>
            )}
          </div>
        )}

        {/* Scoreboard Table for Admin */}
        <div className="rounded-xl border border-cyber-border bg-cyber-card overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-sans">
              <thead className="bg-cyber-bg border-b border-cyber-border text-cyber-muted uppercase tracking-wider font-mono text-[10px]">
                <tr>
                  <th className="py-3 px-4 w-16 text-center">Rank</th>
                  <th className="py-3 px-4">Researcher</th>
                  <th className="py-3 px-4 text-center">Role</th>
                  <th className="py-3 px-4 text-center">Solved</th>
                  <th className="py-3 px-4 text-right">Points</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cyber-border/60">
                {filteredUsers.map((item) => {
                  const isCurrentUser =
                    item.id === user?.id ||
                    item.username.toLowerCase() === currentUsername.toLowerCase();
                  return (
                    <tr
                      key={item.id}
                      className={`transition-colors ${
                        isCurrentUser
                          ? 'bg-cyber-elevated/70 hover:bg-cyber-elevated border-l-2 border-l-cyber-primary'
                          : 'hover:bg-cyber-bg'
                      }`}
                    >
                      <td className="py-3 px-4 text-center font-mono font-bold">
                        {item.rank === 1 ? (
                          <span className="text-cyber-warning inline-flex items-center gap-1">
                            <Crown className="w-3.5 h-3.5 inline text-cyber-warning" />
                            #1
                          </span>
                        ) : item.rank === 2 ? (
                          <span className="text-cyber-text">#2</span>
                        ) : item.rank === 3 ? (
                          <span className="text-cyber-secondary">#3</span>
                        ) : (
                          <span className="text-cyber-muted">#{item.rank}</span>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex items-center space-x-3">
                          <UserAvatar src={item.avatar} alt={item.username} size="sm" />
                          <div>
                            <div className="font-semibold text-cyber-text flex items-center gap-1.5">
                              {item.username}
                              {isCurrentUser && (
                                <span className="text-[10px] font-mono font-semibold text-cyber-primary bg-cyber-card px-1.5 py-0.2 rounded border border-cyber-border">
                                  YOU
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] font-mono text-cyber-muted">{item.handle}</span>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4 text-center">
                        <span
                          className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                            item.badge === 'Root Administrator'
                              ? 'bg-amber-950 text-cyber-warning border-amber-700/30'
                              : 'bg-cyber-bg text-cyber-muted border-cyber-border'
                          }`}
                        >
                          {item.badge}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-center font-mono text-cyber-muted">
                        {item.solvedCount}
                      </td>

                      <td className="py-3 px-4 text-right font-mono font-bold text-cyber-primary text-sm">
                        {item.points} <span className="text-[10px] font-normal text-cyber-muted">PTS</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // ==========================================
  // VIEW B: REGULAR PLAYER STANDING (NO RANK / OWN DATA ONLY)
  // ==========================================
  const myRecord = users[0] || {
    id: user?.id || 'me',
    username: user?.username || 'player',
    handle: `@${user?.username || 'player'}`,
    avatar: getAvatarUrl(user?.avatarUrl),
    points: 0,
    solvedCount: 0,
    badge: 'Security Researcher',
  };

  const totalChallenges = arenaStats.totalChallenges;
  const solvedCount = myRecord.solvedCount || arenaStats.solvedChallenges.length;
  const solvePct = totalChallenges > 0 ? Math.round((solvedCount / totalChallenges) * 100) : 0;
  const totalLessons = knowledgeProgress?.totalLessons ?? totalChallenges;
  const unlockedLessons = knowledgeProgress?.unlockedCount ?? 0;
  const completedLessons = knowledgeProgress?.completedCount ?? 0;
  const researcherTier = getResearcherTier(myRecord.points);

  return (
    <div className="space-y-5 font-sans">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl md:text-2xl font-bold text-cyber-text tracking-tight flex items-center gap-2">
              <Trophy className="w-5 h-5 text-cyber-warning" />
              Player Scoreboard &amp; Standing
            </h1>
            <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-success-pale text-success-ink border border-success-border inline-flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-success-ink" />
              ACTIVE PLAYER
            </span>
          </div>
          <p className="text-xs md:text-sm text-cyber-muted mt-1">
            Your live challenge bounty points, mastery breakdown, and verified flag captures.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            onClick={() => fetchLeaderboard(true)}
            disabled={isRefreshing}
            title="Refresh Scoreboard"
            className="inline-flex items-center gap-1.5 px-3 h-8 rounded-md border border-cyber-border bg-cyber-card hover:bg-cyber-elevated text-cyber-text hover:text-cyber-primary text-xs font-mono transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-cyber-primary' : ''}`} />
            <span>Refresh</span>
          </button>
          <Link to="/challenges">
            <Button size="sm" variant="outline" className="text-xs font-mono h-8 gap-1.5">
              <span>Challenge Arena</span>
              <ArrowRight className="w-3.5 h-3.5 text-cyber-primary" />
            </Button>
          </Link>
        </div>
      </div>

      {/* Blueprint Identity + KPI Banner */}
      <section className="rounded-xl border border-cyber-border bg-cyber-card blueprint-grid p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-6">
          {/* Player Identity */}
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 text-center sm:text-left">
            <UserAvatar
              src={myRecord.avatar}
              alt={myRecord.username}
              size="xl"
              showGlow={true}
            />
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <h2 className="text-xl md:text-2xl font-bold text-cyber-text tracking-tight">
                  {myRecord.username}
                </h2>
                <span className="text-[10px] font-mono font-semibold text-cyber-primary bg-cyber-elevated px-2 py-0.5 rounded border border-cyber-border">
                  YOU
                </span>
                <span className="text-[10px] font-mono font-semibold text-success-ink bg-success-pale px-2 py-0.5 rounded border border-success-border">
                  {researcherTier}
                </span>
              </div>
              <p className="text-xs text-cyber-muted font-mono">
                {myRecord.handle} · Security Researcher
              </p>

              <div className="max-w-md pt-1 space-y-1.5">
                <div className="flex items-center justify-between gap-4 text-[11px] font-mono">
                  <span className="text-cyber-muted">Arena Completion</span>
                  <span className="font-semibold text-cyber-primary">
                    {solvedCount} / {totalChallenges} ({solvePct}%)
                  </span>
                </div>
                <Progress value={solvePct} className="h-2 bg-cyber-elevated" />
              </div>
            </div>
          </div>

          {/* Balanced 3-Column KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 xl:min-w-[460px]">
            <div className="rounded-lg border border-cyber-border bg-cyber-card p-3.5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono uppercase tracking-wider text-cyber-muted">
                  Bounty Points
                </span>
                <span className="w-6 h-6 rounded border border-cyber-border bg-cyber-elevated text-cyber-primary flex items-center justify-center">
                  <Zap className="w-3.5 h-3.5" />
                </span>
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-cyber-text tabular-nums">
                {myRecord.points.toLocaleString()}
                <span className="ml-1 text-xs font-normal text-cyber-muted">PTS</span>
              </p>
              <p className="mt-0.5 text-[11px] font-mono text-cyber-muted">
                of {arenaStats.totalPoolPoints.toLocaleString()} pool
              </p>
            </div>

            <div className="rounded-lg border border-cyber-border bg-cyber-card p-3.5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono uppercase tracking-wider text-cyber-muted">
                  Flags Captured
                </span>
                <span className="w-6 h-6 rounded border border-success-border bg-success-pale text-success-ink flex items-center justify-center">
                  <Flag className="w-3.5 h-3.5" />
                </span>
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-cyber-text tabular-nums">
                {solvedCount}
                <span className="ml-1 text-xs font-normal text-cyber-muted">/ {totalChallenges}</span>
              </p>
              <p className="mt-0.5 text-[11px] font-mono text-cyber-muted">
                {Math.max(0, totalChallenges - solvedCount)} labs remaining
              </p>
            </div>

            <div className="rounded-lg border border-cyber-border bg-cyber-card p-3.5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono uppercase tracking-wider text-cyber-muted">
                  Defense Guides
                </span>
                <span className="w-6 h-6 rounded border border-amber-700/30 bg-amber-950 text-cyber-warning flex items-center justify-center">
                  <BookOpen className="w-3.5 h-3.5" />
                </span>
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-cyber-text tabular-nums">
                {unlockedLessons}
                <span className="ml-1 text-xs font-normal text-cyber-muted">/ {totalLessons}</span>
              </p>
              <p className="mt-0.5 text-[11px] font-mono text-cyber-muted">
                {completedLessons} completed
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Two-Column Breakdown: Difficulty Tiers & Domain Standing */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Difficulty Tier Mastery */}
        <section className="lg:col-span-7 rounded-xl border border-cyber-border bg-cyber-card p-5 shadow-sm flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between border-b border-cyber-border/70 pb-3">
            <div className="flex items-center gap-2">
              <Target className="w-4 h-4 text-cyber-primary" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-cyber-text">
                Difficulty Tier Breakdown
              </h3>
            </div>
            <span className="text-[10px] font-mono text-cyber-muted">
              {arenaStats.totalPoolPoints.toLocaleString()} Total Arena PTS
            </span>
          </div>

          <div className="space-y-3.5">
            {arenaStats.tierBreakdown.map((item) => (
              <div key={item.tier} className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                  <div className="flex items-center gap-2">
                    <DifficultyBadge difficulty={item.tier} />
                    <span className="text-cyber-text font-medium">
                      {item.solved} / {item.total} solved
                    </span>
                  </div>
                  <span className="text-cyber-muted">
                    <strong className="text-cyber-primary">{item.earnedPts.toLocaleString()}</strong>
                    {' / '}
                    {item.maxPts.toLocaleString()} PTS ({item.pct}%)
                  </span>
                </div>
                <Progress value={item.pct} className="h-2 bg-cyber-elevated" />
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-cyber-border/60 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
            <span className="text-cyber-muted">
              Remaining bounty available:{' '}
              <strong className="text-cyber-text">
                {Math.max(0, arenaStats.totalPoolPoints - myRecord.points).toLocaleString()} PTS
              </strong>
            </span>
            <Link to="/achievements" className="text-cyber-primary hover:underline inline-flex items-center gap-1">
              <span>View Achievements</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </section>

        {/* Top Domain Coverage */}
        <section className="lg:col-span-5 rounded-xl border border-cyber-border bg-cyber-card p-5 shadow-sm flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between border-b border-cyber-border/70 pb-3">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-cyber-primary" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-cyber-text">
                Security Domain Standing
              </h3>
            </div>
            <Link to="/challenges" className="text-[11px] font-mono text-cyber-primary hover:underline">
              All domains
            </Link>
          </div>

          <div className="divide-y divide-cyber-border/50">
            {arenaStats.categories.map((cat) => {
              const pct = cat.total > 0 ? Math.round((cat.solved / cat.total) * 100) : 0;
              return (
                <Link
                  key={cat.slug}
                  to={`/challenges?category=${encodeURIComponent(cat.slug)}`}
                  className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0 group"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-cyber-text group-hover:text-cyber-primary transition-colors truncate">
                      {cat.name}
                    </p>
                    <p className="text-[11px] font-mono text-cyber-muted">
                      {cat.solved} / {cat.total} labs · {pct}%
                    </p>
                  </div>
                  <span className="shrink-0 text-[11px] font-mono font-semibold px-2 py-0.5 rounded border border-cyber-border bg-cyber-bg text-cyber-primary group-hover:bg-cyber-elevated transition-colors">
                    +{cat.earnedPts} / {cat.maxPts} PTS
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      </div>

      {/* Verified Captures / Standing Record */}
      <section className="rounded-xl border border-cyber-border bg-cyber-card overflow-hidden shadow-sm">
        <div className="px-5 py-3.5 border-b border-cyber-border/70 bg-cyber-bg flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-cyber-primary" />
            <h3 className="font-semibold text-xs text-cyber-text uppercase tracking-wider">
              Verified Flag Captures
            </h3>
          </div>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded border border-cyber-border bg-cyber-card text-cyber-muted">
            {arenaStats.solvedChallenges.length} Solved Records
          </span>
        </div>

        {arenaStats.solvedChallenges.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-sans">
              <thead className="bg-cyber-elevated/60 border-b border-cyber-border text-cyber-muted uppercase tracking-wider font-mono text-[10px]">
                <tr>
                  <th className="py-3 px-4">Challenge</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4 text-center">Difficulty</th>
                  <th className="py-3 px-4 text-right">Bounty</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cyber-border/60">
                {arenaStats.solvedChallenges.map((c) => (
                  <tr key={c.id} className="hover:bg-cyber-bg transition-colors">
                    <td className="py-3 px-4 font-semibold text-cyber-text">
                      <span className="inline-flex items-center gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-success-ink shrink-0" />
                        <span>{c.title}</span>
                      </span>
                    </td>
                    <td className="py-3 px-4 text-cyber-muted font-mono text-[11px]">
                      {c.category?.name || 'Web Security'}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <DifficultyBadge difficulty={c.difficulty} />
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-success-ink">
                      +{c.points} PTS
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Link to={`/challenges/${c.slug}`}>
                        <Button size="sm" variant="outline" className="h-7 text-[11px] font-mono">
                          Review
                        </Button>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-8 text-center space-y-3">
            <div className="mx-auto w-11 h-11 rounded-lg border border-cyber-border bg-cyber-elevated text-cyber-primary flex items-center justify-center">
              <Flag className="w-5 h-5" />
            </div>
            <div className="space-y-1 max-w-md mx-auto">
              <h4 className="text-sm font-bold text-cyber-text">No verified flags captured yet</h4>
              <p className="text-xs text-cyber-muted">
                Launch a challenge instance, exploit the vulnerability, and submit your first flag to record points on your standing.
              </p>
            </div>
            <Link to="/challenges" className="inline-block pt-1">
              <Button size="sm" variant="outline" className="text-xs font-mono gap-1.5">
                <span>Start First Challenge</span>
                <ArrowRight className="w-3.5 h-3.5 text-cyber-primary" />
              </Button>
            </Link>
          </div>
        )}
      </section>
    </div>
  );
};

export default LeaderboardPage;
