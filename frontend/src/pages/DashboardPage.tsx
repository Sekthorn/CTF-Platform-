import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Flag,
  ArrowRight,
  CheckCircle2,
  Sparkles,
  Shield,
  Zap,
  BookOpen,
  ChevronRight,
  Compass,
  Settings,
  Users,
  TrendingUp,
  Layers,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { StatCard } from '@/components/ui/StatCard';
import { DifficultyBadge } from '@/components/ui/DifficultyBadge';
import { mockChallenges } from '@/data/mock/challenges';
import { mockLearningPaths } from '@/data/mock/learningPaths';
import { getAvatarUrl } from '@/data/avatars';
import { useAuth } from '@/context/AuthContext';
import { apiClient } from '@/services/api';
import { knowledgeService } from '@/services/knowledge.service';
import { KnowledgeProgress } from '@/types';
import './dashboardPage.css';

interface CachedDashboardData {
  stats: {
    challengesCompleted: number;
    totalChallenges: number;
    totalPoints: number;
    domainCount: number;
  };
  allChallenges: any[];
  recommendedChallenges: any[];
  solvedChallenges: any[];
  knowledgeProgress: KnowledgeProgress | null;
  timestamp: number;
}

// Lightweight memory cache to avoid redundant API refetches on route transitions
let dashboardCache: CachedDashboardData | null = null;
const CACHE_TTL_MS = 30000;

const getCategoryName = (challenge: any): string => {
  if (typeof challenge?.category === 'object' && challenge.category !== null) {
    return challenge.category.name || challenge.category.slug || 'Web Security';
  }
  return challenge?.category || 'Web Security';
};

export const DashboardPage: React.FC = () => {
  const { user, admin, isAdmin } = useAuth();
  const currentUser = user || admin;

  const isCacheFresh =
    dashboardCache !== null &&
    Date.now() - dashboardCache.timestamp < CACHE_TTL_MS;

  const [stats, setStats] = useState(() =>
    isCacheFresh && dashboardCache
      ? dashboardCache.stats
      : {
          challengesCompleted: 0,
          totalChallenges: mockChallenges.length,
          totalPoints: 0,
          domainCount: mockLearningPaths.length,
        },
  );

  const [allChallenges, setAllChallenges] = useState<any[]>(() =>
    isCacheFresh && dashboardCache ? dashboardCache.allChallenges : [],
  );
  const [recommendedChallenges, setRecommendedChallenges] = useState<any[]>(
    () =>
      isCacheFresh && dashboardCache
        ? dashboardCache.recommendedChallenges
        : [],
  );
  const [solvedChallenges, setSolvedChallenges] = useState<any[]>(() =>
    isCacheFresh && dashboardCache ? dashboardCache.solvedChallenges : [],
  );
  const [knowledgeProgress, setKnowledgeProgress] =
    useState<KnowledgeProgress | null>(() =>
      isCacheFresh && dashboardCache ? dashboardCache.knowledgeProgress : null,
    );

  useEffect(() => {
    if (
      dashboardCache &&
      Date.now() - dashboardCache.timestamp < CACHE_TTL_MS
    ) {
      return;
    }

    let mounted = true;

    Promise.allSettled([
      apiClient.get('/users/me'),
      apiClient.get('/challenges', { params: { limit: 100 } }),
      knowledgeService.getProgress(),
    ]).then(([userRes, challengesRes, knowledgeRes]) => {
      if (!mounted) return;

      let challengesCompleted = 0;
      let totalPoints = 0;
      if (userRes.status === 'fulfilled') {
        const u = userRes.value.data?.data || userRes.value.data;
        if (u) {
          challengesCompleted = u.solvedCount || 0;
          totalPoints = u.totalPoints || 0;
        }
      }

      let items: any[] = [];
      if (challengesRes.status === 'fulfilled') {
        const fetched =
          challengesRes.value.data?.data?.items ||
          challengesRes.value.data?.items;
        if (Array.isArray(fetched) && fetched.length > 0) {
          items = fetched;
        }
      }

      if (items.length === 0) {
        items = mockChallenges;
      }

      const solved = items.filter(
        (c: any) => c.userProgress?.status === 'SOLVED' || c.isSolved || c.solved,
      );
      const unsolved = items.filter(
        (c: any) =>
          c.userProgress?.status !== 'SOLVED' && !c.isSolved && !c.solved,
      );

      // Prioritize beginner / Foundations starter labs in recommendations
      const difficultyRank: Record<string, number> = {
        BEGINNER: 0,
        EASY: 1,
        MEDIUM: 2,
        HARD: 3,
      };
      const sortedRecommended = [...unsolved]
        .sort((a, b) => {
          const dA =
            difficultyRank[String(a.difficulty || '').toUpperCase()] ?? 9;
          const dB =
            difficultyRank[String(b.difficulty || '').toUpperCase()] ?? 9;
          return dA - dB;
        })
        .slice(0, 3);

      const uniqueCategories = new Set(
        items.map((c: any) => getCategoryName(c).toLowerCase()),
      );
      const domainCount = Math.max(
        uniqueCategories.size,
        mockLearningPaths.length,
      );

      const nextKnowledge =
        knowledgeRes.status === 'fulfilled' ? knowledgeRes.value : null;

      const nextStats = {
        challengesCompleted:
          userRes.status === 'fulfilled' ? challengesCompleted : solved.length,
        totalChallenges: items.length,
        totalPoints,
        domainCount,
      };

      const topSolved = solved.slice(0, 5);
      setStats(nextStats);
      setAllChallenges(items);
      setSolvedChallenges(topSolved);
      setRecommendedChallenges(sortedRecommended);
      setKnowledgeProgress(nextKnowledge);

      dashboardCache = {
        stats: nextStats,
        allChallenges: items,
        recommendedChallenges: sortedRecommended,
        solvedChallenges: topSolved,
        knowledgeProgress: nextKnowledge,
        timestamp: Date.now(),
      };
    });

    return () => {
      mounted = false;
    };
  }, []);

  const activePath = mockLearningPaths[0];
  const completionPercentage =
    stats.totalChallenges > 0
      ? Math.round((stats.challengesCompleted / stats.totalChallenges) * 100)
      : 0;

  // Compute exact solved / total metrics across all live challenges
  const owaspMastery = useMemo(() => {
    const computeDomain = (
      label: string,
      colorClass: string,
      matcher: (c: any) => boolean,
      filterCategory: string,
    ) => {
      const matched = allChallenges.filter(matcher);
      const solved = matched.filter(
        (c: any) => c.userProgress?.status === 'SOLVED' || c.isSolved || c.solved,
      ).length;
      const total = matched.length;
      const pct = total > 0 ? Math.round((solved / total) * 100) : 0;
      return { label, colorClass, solved, total, pct, filterCategory };
    };

    const textOf = (c: any) =>
      `${c.owaspReference || ''} ${getCategoryName(c)}`.toLowerCase();

    return [
      computeDomain(
        'A00: Web Security Fundamentals',
        'text-cyan-400',
        (c) => textOf(c).includes('foundation'),
        'Foundations',
      ),
      computeDomain(
        'A03: Injection (SQLi & Command)',
        'text-emerald-400',
        (c) => textOf(c).includes('injection') || textOf(c).includes('xss'),
        'sql-injection',
      ),
      computeDomain(
        'A01: Broken Access Control & IDOR',
        'text-sky-400',
        (c) =>
          textOf(c).includes('access') ||
          textOf(c).includes('idor') ||
          textOf(c).includes('traversal'),
        'auth-access-control',
      ),
      computeDomain(
        'A07: Authentication & JWT',
        'text-amber-400',
        (c) => textOf(c).includes('auth') || textOf(c).includes('jwt'),
        'jwt',
      ),
      computeDomain(
        'A10: SSRF & Server-Side Logic',
        'text-purple-400',
        (c) =>
          textOf(c).includes('ssrf') ||
          textOf(c).includes('api') ||
          textOf(c).includes('deserialization'),
        'ssrf',
      ),
    ];
  }, [allChallenges]);

  const foundationsProgress = useMemo(() => {
    const foundations = allChallenges.filter((c) =>
      getCategoryName(c).toLowerCase().includes('foundation'),
    );
    const total = allChallenges.length ? foundations.length : activePath.challengesCount;
    const solved = foundations.filter(
      (c: any) => c.userProgress?.status === 'SOLVED' || c.isSolved || c.solved,
    ).length;
    return {
      solved,
      total,
      pct: total > 0 ? Math.round((solved / total) * 100) : 0,
    };
  }, [allChallenges, activePath.challengesCount]);

  const totalLessons = knowledgeProgress?.totalLessons ?? stats.totalChallenges;
  const curriculumMetrics = [
    { label: 'Paths', count: mockLearningPaths.length, Icon: Layers },
    { label: 'Labs', count: stats.totalChallenges, Icon: Flag },
    { label: 'Guides', count: totalLessons, Icon: BookOpen },
  ];
  const completedLessons = knowledgeProgress?.completedCount || 0;
  const unlockedLessons = isAdmin
    ? totalLessons
    : knowledgeProgress?.unlockedCount || 0;

  return (
    <div className="mx-auto w-full max-w-[1620px] space-y-5 pb-10 font-sans">
      <section className="dashboard-hero overflow-hidden rounded-[16px] border border-cyber-border/80 shadow-sm">
        <div className="relative z-10 min-w-0 p-5 sm:p-7 xl:p-9">
          <Link to="/settings" className="inline-flex items-center gap-2 rounded-full border border-cyber-border/80 bg-cyber-card py-1 pl-1 pr-3 text-xs font-semibold text-cyber-muted hover:text-cyber-primary" title="Customize avatar and profile">
            <img src={getAvatarUrl(currentUser?.avatarUrl)} alt="" className="h-7 w-7 rounded-full object-cover" />
            {isAdmin ? 'Administrator' : 'Player workspace'}
          </Link>
          <h1 className="mt-4 break-words text-4xl font-bold leading-none tracking-tight text-cyber-text sm:text-5xl xl:text-6xl">
            Welcome back, <span className="text-cyber-primary">{currentUser?.username || 'Researcher'}</span>
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-cyber-muted">
            You have solved <strong className="text-cyber-text">{stats.challengesCompleted} of {stats.totalChallenges}</strong> challenges
            and earned <strong className="text-cyber-text">{stats.totalPoints.toLocaleString()} points</strong>.
          </p>
          <div className="mt-6 flex flex-wrap gap-2.5">
            <Link to="/challenges" className="inline-flex min-h-10 items-center gap-2 rounded-md border border-cyber-border bg-cyber-card px-4 text-xs font-semibold text-cyber-text hover:bg-cyber-elevated hover:text-cyber-primary transition-colors">
              Browse challenges <ArrowRight className="h-4 w-4 text-cyber-primary" aria-hidden="true" />
            </Link>
            <Link to="/learning-paths" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-cyber-border bg-cyber-card px-4 text-xs font-semibold text-cyber-text hover:bg-cyber-elevated">
              <Compass className="h-4 w-4 text-cyber-primary" aria-hidden="true" /> Learning paths
            </Link>
            {isAdmin && (
              <Link to="/admin/knowledge" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-cyber-border bg-cyber-card px-4 text-xs font-semibold text-cyber-text hover:bg-cyber-elevated">
                <Settings className="h-4 w-4 text-cyber-primary" aria-hidden="true" /> Knowledge Admin
              </Link>
            )}
          </div>
        </div>
        <div className="dashboard-hero-art" aria-hidden="true">
          <div className="dashboard-hero-orbit" />
          <img src="/websec-mark.svg" alt="" width="184" height="184" />
        </div>
      </section>

      {/* ==================================================================== */}
      {/* 2. KEY METRICS STATS GRID                                            */}
      {/* ==================================================================== */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
        <StatCard
          label="Challenges Solved"
          value={stats.challengesCompleted}
          subValue={`/ ${stats.totalChallenges}`}
          icon={Flag}
          trend={`${completionPercentage}% of challenges`}
          accentColor="green"
        />
        <StatCard
          label="Total Points"
          value={stats.totalPoints.toLocaleString()}
          subValue="PTS"
          icon={Zap}
          accentColor="cyan"
        />
        <StatCard
          label="Security Domains"
          value={stats.domainCount}
          subValue="Categories"
          icon={Shield}
          trend="OWASP, WSTG & ASVS"
          accentColor="purple"
        />
        <StatCard
          label="Security Knowledge"
          value={completedLessons}
          subValue={`/ ${totalLessons}`}
          icon={BookOpen}
          trend={
            isAdmin
              ? `Admin Master (${unlockedLessons}/${totalLessons} Unlocked)`
              : `${unlockedLessons} Unlocked Guides`
          }
          accentColor="amber"
        />
      </div>

      {/* Admin-only Quick Command Strip */}
      {isAdmin && (
        <div className="rounded-xl border border-purple-500/25 bg-purple-950/15 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
          <div className="flex items-center gap-2 text-purple-300 font-semibold">
            <Shield className="w-4 h-4 text-purple-400" />
            <span>Administrator Quick Operations</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/admin/knowledge"
              className="px-2.5 py-1 rounded-lg bg-purple-500/15 hover:bg-purple-500/25 text-purple-200 border border-purple-500/30 transition-colors inline-flex items-center gap-1.5"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Knowledge Admin ({totalLessons})</span>
            </Link>
            <Link
              to="/admin/management"
              className="px-2.5 py-1 rounded-lg bg-cyber-card hover:bg-cyber-elevated text-cyber-text border border-cyber-border transition-colors inline-flex items-center gap-1.5"
            >
              <Users className="w-3.5 h-3.5 text-sky-400" />
              <span>Admin Management</span>
            </Link>
            <Link
              to="/learning-progress"
              className="px-2.5 py-1 rounded-lg bg-cyber-card hover:bg-cyber-elevated text-cyber-text border border-cyber-border transition-colors inline-flex items-center gap-1.5"
            >
              <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
              <span>Progress Roadmap</span>
            </Link>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* 3. CURRICULUM ROADMAP & OWASP MASTERY                                */}
      {/* ==================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Active Learning Path */}
        <section
          aria-labelledby="dashboard-roadmap-title"
          className="dashboard-roadmap flex min-w-0 flex-col rounded-2xl border border-cyber-border/75 bg-cyber-card shadow-sm lg:col-span-2"
        >
          <div className="dashboard-roadmap-body flex-1">
            <div className="dashboard-roadmap-track flex min-w-0 flex-col gap-5">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-cyber-border/80 bg-cyber-elevated text-cyber-primary">
                    <Compass className="h-[18px] w-[18px]" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-xs font-semibold text-cyber-text">Curriculum roadmap</p>
                    <p className="mt-0.5 font-mono text-[11px] text-cyber-muted">
                      Path 1 of {mockLearningPaths.length}
                    </p>
                  </div>
                </div>
                <DifficultyBadge difficulty={activePath.difficulty} />
              </div>

              <div>
                <h2 id="dashboard-roadmap-title" className="text-3xl font-bold leading-none tracking-tight text-cyber-text">
                  {activePath.title}
                </h2>
                <p className="mt-2 max-w-prose text-sm leading-relaxed text-cyber-muted">
                  {activePath.description}
                </p>
              </div>

              <div className="rounded-xl border border-cyber-border/60 bg-cyber-bg p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-cyber-text">Foundations progress</p>
                    <p className="mt-0.5 text-xs text-cyber-muted">
                      {foundationsProgress.solved} of {foundationsProgress.total} labs solved
                    </p>
                  </div>
                  <span aria-hidden="true" className="font-mono text-xl font-semibold tabular-nums tracking-tight text-cyber-primary">
                    {foundationsProgress.pct}%
                  </span>
                </div>
                <Progress
                  role="progressbar"
                  aria-label="Foundations progress"
                  aria-valuenow={foundationsProgress.pct}
                  value={foundationsProgress.pct}
                  className="mt-3 h-1.5 bg-cyber-border/45"
                  indicatorClassName="bg-cyber-primary motion-reduce:transition-none"
                />
              </div>

              <div className="mt-auto flex flex-wrap items-center gap-2">
                <Link
                  to="/challenges?category=Foundations"
                  className="dashboard-roadmap-action inline-flex min-h-10 items-center gap-2 rounded-lg bg-cyber-primary px-3.5 text-xs font-semibold text-white hover:bg-emerald-600"
                >
                  Start Foundations <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  to="/learning-paths"
                  className="dashboard-roadmap-action inline-flex min-h-10 items-center rounded-lg border border-cyber-border/80 px-3.5 text-xs font-semibold text-cyber-primary hover:bg-cyber-elevated"
                >
                  Explore paths
                </Link>
              </div>
            </div>

            <div className="dashboard-roadmap-topics min-w-0">
              <h3 className="text-xl font-bold tracking-tight text-cyber-text">Topics covered</h3>
              <ul className="mt-3" role="list">
                {activePath.topics.map((topic) => (
                  <li key={topic} className="dashboard-roadmap-topic flex items-center gap-3 py-2.5 text-sm leading-snug text-cyber-text">
                    <span className="dashboard-roadmap-marker" aria-hidden="true" />
                    <span>{topic}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3 rounded-b-2xl border-t border-cyber-border/60 bg-cyber-bg/70 px-4 py-3 sm:px-6">
            <dl className="flex flex-wrap items-center gap-x-4 gap-y-2 sm:gap-x-6">
              {curriculumMetrics.map(({ label, count, Icon }) => (
                <div key={label} className="flex items-center gap-1.5 text-xs">
                  <Icon className="h-4 w-4 shrink-0 text-cyber-primary" aria-hidden="true" />
                  <dt className="order-last text-cyber-muted">{label}</dt>
                  <dd className="font-mono font-semibold tabular-nums text-cyber-text">{count}</dd>
                </div>
              ))}
            </dl>
            <Link
              to="/learning-progress"
              className="dashboard-roadmap-action inline-flex min-h-8 items-center gap-2 rounded-md text-xs font-semibold text-cyber-primary hover:underline"
            >
              <TrendingUp className="h-4 w-4" aria-hidden="true" />
              View progress map
            </Link>
          </div>
        </section>

        {/* OWASP & Security Domain Coverage */}
        <div className="flex flex-col justify-between space-y-4 rounded-[14px] border border-cyber-border/75 bg-cyber-card p-4 shadow-sm sm:p-6">
          <div>
            <h3 className="flex items-center gap-2 text-xl font-bold tracking-tight text-cyber-text">
              <Shield className="w-4 h-4 text-cyber-primary" />
              <span>OWASP Top 10 Mastery</span>
            </h3>
            <p className="mt-1 text-xs text-cyber-muted">
              Progress across {stats.totalChallenges} challenges.
            </p>

            <div className="mt-4 space-y-3 text-xs">
              {owaspMastery.map((item) => (
                <Link
                  key={item.label}
                  to={`/challenges?category=${encodeURIComponent(
                    item.filterCategory,
                  )}`}
                  className="block space-y-1 group"
                >
                  <div className="flex justify-between items-center text-[11px]">
                    <span className="text-cyber-muted group-hover:text-cyber-text transition-colors truncate pr-2">
                      {item.label}
                    </span>
                    <span className={`${item.colorClass} shrink-0 font-bold`}>
                      {item.solved}/{item.total} ({item.pct}%)
                    </span>
                  </div>
                  <Progress
                    value={item.pct}
                    className="h-1.5 bg-cyber-elevated"
                  />
                </Link>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-cyber-border">
            <Link
              to="/challenges"
              className="text-xs font-mono text-cyber-primary hover:underline flex items-center justify-between transition-colors"
            >
              <span>Explore Unsolved Vulnerabilities</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>

      {/* ==================================================================== */}
      {/* 4. RECOMMENDED NEXT CHALLENGES & ACTIVITY FEED                       */}
      {/* ==================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Recommended Challenges */}
        <div className="lg:col-span-2 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Sparkles className="w-4 h-4 text-cyber-primary" />
              <h3 className="text-xl font-bold text-cyber-text">
                Recommended starter labs
              </h3>
            </div>
            <Link
              to="/challenges"
              className="text-xs text-cyber-muted hover:text-cyber-primary font-mono transition-colors flex items-center"
            >
              View All ({stats.totalChallenges})
              <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {recommendedChallenges.map((challenge) => (
              <div
                key={challenge.id}
                className="group flex min-w-0 flex-col justify-between rounded-[13px] border border-cyber-border/75 bg-cyber-card p-4 shadow-sm transition-colors hover:border-cyber-primary/50"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono text-cyber-primary bg-cyber-elevated border border-cyber-border px-2 py-0.5 rounded line-clamp-1">
                      {getCategoryName(challenge)}
                    </span>
                    <DifficultyBadge difficulty={challenge.difficulty} />
                  </div>

                  <h4 className="line-clamp-2 text-lg font-bold text-cyber-text transition-colors group-hover:text-cyber-primary">
                    {challenge.title}
                  </h4>

                  <p className="text-[11px] text-cyber-muted leading-relaxed line-clamp-2">
                    {challenge.shortDescription || challenge.description}
                  </p>
                </div>

                <div className="pt-3 mt-3 border-t border-cyber-border/80 flex items-center justify-between">
                  <span className="text-xs font-mono font-bold text-cyber-primary">
                    +{challenge.points}{' '}
                    <span className="text-[10px] font-normal text-cyber-muted">
                      PTS
                    </span>
                  </span>
                  <Link to={`/challenges/${challenge.slug}`}>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-[11px] font-mono px-2.5"
                    >
                      Enter Lab →
                    </Button>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Solves & Platform Activity Feed */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <CheckCircle2 className="w-4 h-4 text-success-ink" />
              <h3 className="text-xl font-bold text-cyber-text">
                Recent completions
              </h3>
            </div>
            {stats.challengesCompleted > 0 && (
              <Link
                to="/profile"
                className="text-xs font-mono text-cyber-muted hover:text-emerald-400 transition-colors"
              >
                Timeline →
              </Link>
            )}
          </div>

          {solvedChallenges.length === 0 ? (
            <div className="space-y-3 rounded-[13px] border border-cyber-border/75 bg-cyber-card p-6 text-center text-xs text-cyber-muted shadow-sm">
              <div className="w-10 h-10 rounded-full bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center mx-auto text-emerald-400">
                <Flag className="w-4 h-4" />
              </div>
              <div className="space-y-1">
                <p className="text-cyber-text font-semibold">
                  No challenges solved yet
                </p>
                <p className="text-[11px] text-zinc-500 leading-relaxed">
                  Launch a starter lab to capture your first flag and unlock
                  your solve feed.
                </p>
              </div>
              <Link
                to="/challenges"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/25 transition-colors"
              >
                <span>Start First Lab</span>
                <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
          ) : (
            <div className="rounded-xl border border-cyber-border bg-cyber-card p-4 space-y-3 divide-y divide-cyber-border/60">
              {solvedChallenges.map((c) => (
                <div
                  key={c.id}
                  className="pt-3 first:pt-0 flex items-start justify-between gap-2"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                      <Link
                        to={`/challenges/${c.slug}`}
                        className="text-xs font-semibold text-cyber-text hover:text-emerald-400 transition-colors truncate"
                      >
                        {c.title}
                      </Link>
                    </div>
                    <span className="text-[10px] text-cyber-muted font-mono block truncate">
                      {c.owaspReference || 'OWASP'} · {getCategoryName(c)}
                    </span>
                  </div>
                  <span className="text-xs font-mono font-bold text-emerald-400 whitespace-nowrap">
                    +{c.points} pts
                  </span>
                </div>
              ))}

              <div className="pt-3">
                <Link
                  to="/profile"
                  className="text-xs font-mono text-cyber-muted hover:text-emerald-400 text-center block w-full py-1 transition-colors"
                >
                  View full solve timeline →
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default DashboardPage;
