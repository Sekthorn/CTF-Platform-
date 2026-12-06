import React, { useState, useEffect, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  Lock,
  Unlock,
  CheckCircle2,
  ArrowRight,
  TrendingUp,
  ShieldAlert,
  Sparkles,
  Shield,
  Settings,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  CatalogFilters,
  CatalogSearch,
  CatalogSelect,
  catalogPressClass,
  useCatalogTransition,
} from '@/components/ui/CatalogFilters';
import { DifficultyBadge } from '@/components/ui/DifficultyBadge';
import { useAuth } from '@/context/AuthContext';
import { knowledgeService } from '@/services/knowledge.service';
import type { KnowledgeLessonListItem, KnowledgeProgress } from '@/types';

const CATEGORIES = [
  { label: 'All Categories', slug: 'all' },
  { label: 'Web Security Fundamentals', slug: 'Foundations' },
  { label: 'Authentication & Access Control', slug: 'auth-access-control' },
  { label: 'SQL Injection', slug: 'sql-injection' },
  { label: 'Cross-Site Scripting (XSS)', slug: 'cross-site-scripting' },
  { label: 'File Handling & Path Traversal', slug: 'file-handling-path-traversal' },
  { label: 'API Security & Server-Side', slug: 'api-security-server-side' },
  { label: 'Insecure Direct Object Reference (IDOR)', slug: 'idor' },
  { label: 'Server-Side Request Forgery (SSRF)', slug: 'ssrf' },
  { label: 'Command Injection', slug: 'command-injection' },
  { label: 'JSON Web Token (JWT)', slug: 'jwt' },
  { label: 'Business Logic Vulnerabilities', slug: 'business-logic' },
  { label: 'Insecure Deserialization', slug: 'insecure-deserialization' },
];

const DIFFICULTIES = ['Beginner', 'Easy', 'Medium', 'Hard'];
const CATEGORY_HINTS: Record<string, string> = {
  idor: 'idor',
  ssrf: 'ssrf',
  'command-injection': 'command',
  jwt: 'jwt',
  'business-logic': 'business',
  'insecure-deserialization': 'deserialization',
};

function matchesLessonCategory(category: string, selected: string) {
  if (selected === 'all' || category === selected) return true;
  const normalized = category.toLowerCase();
  const hint = CATEGORY_HINTS[selected];
  return normalized.replace(/[^a-z0-9]/g, '') === selected.toLowerCase().replace(/[^a-z0-9]/g, '') ||
    Boolean(hint && normalized.includes(hint));
}

export const KnowledgeLibraryPage: React.FC = () => {
  const { isAdmin } = useAuth();
  const [searchParams] = useSearchParams();
  const [lessons, setLessons] = useState<KnowledgeLessonListItem[]>([]);
  const [catalogTotal, setCatalogTotal] = useState<number | null>(null);
  const [progress, setProgress] = useState<KnowledgeProgress | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState<string>(searchParams.get('q') || '');
  const [selectedCategory, setSelectedCategory] = useState<string>(
    searchParams.get('category') || 'all'
  );
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>(
    searchParams.get('difficulty') || 'ALL'
  );
  const [unlockFilter, setUnlockFilter] = useState<'ALL' | 'UNLOCKED' | 'LOCKED'>(
    (searchParams.get('status') as any) || 'ALL'
  );

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setIsLoading(true);
    setError(null);
    const [catalog, statistics] = await Promise.allSettled([
      knowledgeService.getLessons({ limit: 100 }),
      knowledgeService.getProgress(),
    ]);
    const response = catalog.status === 'fulfilled' ? catalog.value : null;
    const items = Array.isArray(response) ? response : response?.items;
    if (Array.isArray(items)) {
      setLessons(items);
      setCatalogTotal(response?.meta?.total ?? items.length);
    } else {
      setError('Unable to load security lessons. Please check backend connection.');
    }
    if (statistics.status === 'fulfilled') setProgress(statistics.value);
    setIsLoading(false);
  };

  const filteredLessons = useMemo(() => {
    return lessons.filter((l) => {
      // Search
      const q = search.toLowerCase().trim();
      const matchesSearch =
        !q ||
        l.title.toLowerCase().includes(q) ||
        l.description.toLowerCase().includes(q) ||
        (l.owaspReference && l.owaspReference.toLowerCase().includes(q)) ||
        (l.cweReference && l.cweReference.toLowerCase().includes(q)) ||
        l.challenge.title.toLowerCase().includes(q);

      const matchesCategory = matchesLessonCategory(l.category, selectedCategory);

      // Difficulty
      const matchesDifficulty =
        selectedDifficulty === 'ALL' ||
        l.difficulty.toUpperCase() === selectedDifficulty.toUpperCase();

      // Unlock filter
      const lessonUnlocked = isAdmin || l.isUnlocked;
      const matchesUnlock =
        unlockFilter === 'ALL'
          ? true
          : unlockFilter === 'UNLOCKED'
          ? lessonUnlocked
          : !lessonUnlocked;

      return matchesSearch && matchesCategory && matchesDifficulty && matchesUnlock;
    });
  }, [lessons, search, selectedCategory, selectedDifficulty, unlockFilter, isAdmin]);
  const resultsRef = useCatalogTransition(
    JSON.stringify([
      isLoading, error, selectedCategory, selectedDifficulty, unlockFilter,
      filteredLessons.map(({ id }) => id),
    ])
  );

  const publishedLessons = lessons.filter((lesson) => lesson.status === 'PUBLISHED');
  const completeCatalog = catalogTotal !== null && catalogTotal === lessons.length;
  const totalLessons = progress?.totalLessons ?? (completeCatalog ? publishedLessons.length : null);
  const unlockedCount = progress?.unlockedCount ?? (
    completeCatalog ? publishedLessons.filter((lesson) => isAdmin || lesson.isUnlocked).length : null
  );
  const completedCount = progress?.completedCount ?? (
    completeCatalog ? publishedLessons.filter((lesson) => lesson.isCompleted).length : null
  );
  const availableCategories = CATEGORIES.some((category) => category.slug === selectedCategory)
    ? CATEGORIES
    : [...CATEGORIES, { label: selectedCategory, slug: selectedCategory }];
  const hasActiveFilters = Boolean(
    search || selectedCategory !== 'all' || selectedDifficulty !== 'ALL' || unlockFilter !== 'ALL'
  );

  function clearFilters() {
    setSearch('');
    setSelectedCategory('all');
    setSelectedDifficulty('ALL');
    setUnlockFilter('ALL');
  }

  return (
    <div className="w-full max-w-[1720px] mx-auto space-y-5 motion-safe:animate-fade-in pb-10 font-sans">
      {/* Header Banner */}
      <div className="relative rounded-2xl bg-gradient-to-r from-emerald-950/40 via-zinc-900/60 to-cyan-950/40 border border-emerald-500/20 p-5 md:p-6 overflow-hidden backdrop-blur-sm">
        <div className="absolute -right-8 -bottom-8 opacity-10 pointer-events-none">
          <BookOpen className="w-64 h-64 text-emerald-400" />
        </div>

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-2 max-w-3xl xl:max-w-4xl flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-mono font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                <Sparkles className="w-3.5 h-3.5" />
                <span>{lessons.length} Structured Penetration Testing Guides</span>
              </div>
              {isAdmin && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-medium bg-purple-500/10 text-purple-400 border border-purple-500/30">
                  <Shield className="w-3.5 h-3.5" />
                  <span>Admin Master Access ({lessons.length}/{lessons.length} Unlocked)</span>
                </div>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl xl:text-4xl font-bold tracking-tight text-zinc-100">
              Security Knowledge & Defense Library
            </h1>
            <p className="text-sm md:text-base text-zinc-400 leading-relaxed">
              Every challenge has an individual, verified security lesson. Solve CTF challenges to unlock
              in-depth root cause analysis, real-world exploitation mechanisms, prevention strategies, and
              side-by-side code remediations.
            </p>
          </div>

          {/* Quick Analytics Pill Box */}
          <div className="flex flex-wrap items-center gap-3 bg-zinc-950/70 p-4 rounded-xl border border-zinc-800 shrink-0">
            <div className="text-center px-4 border-r border-zinc-800">
              <div className="text-2xl font-bold font-mono text-emerald-400">
                {unlockedCount ?? '\u2014'} / {totalLessons ?? '\u2014'}
              </div>
              <div className="text-xs text-zinc-400 uppercase tracking-wider font-mono">Unlocked</div>
            </div>
            <div className="text-center px-4 border-r border-zinc-800">
              <div className="text-2xl font-bold font-mono text-cyan-400">
                {completedCount ?? '\u2014'}
              </div>
              <div className="text-xs text-zinc-400 uppercase tracking-wider font-mono">Completed</div>
            </div>
            <div className="flex items-center gap-2 pl-2">
              <Link to="/learning-progress">
                <Button variant="outline" size="sm" className={`font-mono text-xs gap-1.5 ${catalogPressClass}`}>
                  <TrendingUp className="w-3.5 h-3.5 text-cyber-primary" />
                  My Progress
                </Button>
              </Link>
              {isAdmin && (
                <Link to="/admin/knowledge">
                  <Button variant="outline" size="sm" className={`font-mono text-xs gap-1.5 ${catalogPressClass}`}>
                    <Settings className="w-3.5 h-3.5 text-cyber-primary" />
                    Knowledge Admin
                  </Button>
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>

      <CatalogFilters
        label="Knowledge filters"
        gridClassName="sm:grid-cols-4 lg:grid-cols-[minmax(11rem,1.2fr)_minmax(12rem,1.15fr)_minmax(7rem,.65fr)_minmax(7rem,.65fr)]"
        summary={isLoading
          ? 'Loading lessons...'
          : error
            ? 'Lesson results unavailable'
            : <><strong className="font-semibold text-cyber-text">{filteredLessons.length}</strong> of {lessons.length} lessons</>}
        onClear={hasActiveFilters ? clearFilters : undefined}
      >
        <CatalogSearch
          className="col-span-2 lg:col-span-1"
          placeholder="Search lessons, OWASP, or CWE"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <CatalogSelect
          label="Category"
          className="col-span-2 lg:col-span-1"
          value={selectedCategory}
          onChange={(event) => setSelectedCategory(event.target.value)}
        >
          {availableCategories.map(({ slug, label }) => (
            <option key={slug} value={slug}>
              {label} ({lessons.filter((lesson) => matchesLessonCategory(lesson.category, slug)).length})
            </option>
          ))}
        </CatalogSelect>
        <CatalogSelect
          label="Difficulty"
          className="sm:col-span-2 lg:col-span-1"
          value={selectedDifficulty.toUpperCase()}
          onChange={(event) => setSelectedDifficulty(event.target.value)}
        >
          <option value="ALL">Any difficulty</option>
          {DIFFICULTIES.map((difficulty) => (
            <option key={difficulty} value={difficulty.toUpperCase()}>{difficulty}</option>
          ))}
        </CatalogSelect>
        <CatalogSelect
          label="Access"
          className="sm:col-span-2 lg:col-span-1"
          value={unlockFilter}
          onChange={(event) => setUnlockFilter(event.target.value as typeof unlockFilter)}
        >
          <option value="ALL">Any access</option>
          <option value="UNLOCKED">Unlocked</option>
          <option value="LOCKED">Locked</option>
        </CatalogSelect>
      </CatalogFilters>

      {/* Loading & Error States */}
      {isLoading && (
        <div className="flex flex-col items-center justify-center py-20 space-y-3">
          <div className="w-10 h-10 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-zinc-400 font-mono text-sm">Loading security lessons catalog...</p>
        </div>
      )}

      {error && !isLoading && (
        <div className="p-6 rounded-xl bg-red-950/20 border border-red-500/30 text-center space-y-3">
          <ShieldAlert className="w-8 h-8 text-red-400 mx-auto" />
          <p className="text-red-300 font-mono text-sm">{error}</p>
          <Button variant="outline" size="sm" onClick={loadData}>
            Retry
          </Button>
        </div>
      )}

      {/* Empty State */}
      {!isLoading && !error && filteredLessons.length === 0 && (
        <div ref={resultsRef} className="p-12 text-center rounded-2xl bg-zinc-900/30 border border-zinc-800/80 space-y-3">
          <BookOpen className="w-12 h-12 text-zinc-500 mx-auto" />
          <h3 className="text-lg font-bold text-zinc-200">No matching security lessons found</h3>
          <p className="text-zinc-400 text-sm max-w-md mx-auto">
            Try adjusting your search criteria or filter to see more guides.
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={clearFilters}
            className={catalogPressClass}
          >
            Clear Filters
          </Button>
        </div>
      )}

      {/* Lessons Grid */}
      {!isLoading && !error && filteredLessons.length > 0 && (
        <div ref={resultsRef} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4">
          {filteredLessons.map((lesson) => {
            const isUnlocked = isAdmin || lesson.isUnlocked;
            const isCompleted = lesson.isCompleted;

            return (
              <div
                key={lesson.id}
                className={`card-render-optimized group relative rounded-xl border p-5 flex flex-col justify-between transition-all duration-200 ${
                  isUnlocked
                    ? 'bg-zinc-900/60 hover:bg-zinc-900/90 border-zinc-800 hover:border-emerald-500/50 hover:shadow-lg hover:shadow-emerald-500/5'
                    : 'bg-zinc-950/60 border-zinc-800/60 opacity-80 hover:opacity-100 hover:border-amber-500/30'
                }`}
              >
                <div className="space-y-3.5">
                  {/* Card Header Badges */}
                  <div className="flex items-center justify-between gap-2">
                    <DifficultyBadge difficulty={lesson.difficulty as any} />

                    <div className="flex items-center gap-1.5">
                      {isCompleted && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono bg-success-pale text-success-ink border border-success-border">
                          <CheckCircle2 className="w-3 h-3" />
                          Done
                        </span>
                      )}

                      {isUnlocked ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono bg-cyber-elevated text-cyber-primary border border-cyber-border">
                          <Unlock className="w-3 h-3" />
                          Unlocked
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono bg-amber-950 text-cyber-warning border border-amber-700/30">
                          <Lock className="w-3 h-3" />
                          Locked
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Title & Description (Full, clear text display without truncation) */}
                  <div className="space-y-1.5">
                    <h3 className="font-bold text-base text-zinc-100 group-hover:text-emerald-400 transition-colors leading-snug">
                      {lesson.title}
                    </h3>
                    <p className="text-xs text-zinc-400 leading-relaxed">
                      {lesson.description}
                    </p>
                  </div>

                  {/* Security Standards Tags */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {lesson.owaspReference && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-zinc-800 text-zinc-300 border border-zinc-700">
                        {lesson.owaspReference.split('–')[0].trim()}
                      </span>
                    )}
                    {lesson.cweReference && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-zinc-800 text-zinc-300 border border-zinc-700">
                        {lesson.cweReference.split(':')[0]}
                      </span>
                    )}
                    {lesson.cvssScore && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-rose-500/10 text-rose-400 border border-rose-500/30">
                        CVSS {lesson.cvssScore}
                      </span>
                    )}
                  </div>
                </div>

                {/* Footer Actions */}
                <div className="pt-5 mt-5 border-t border-zinc-800/80 flex items-center justify-between gap-3">
                  <div className="text-[11px] font-mono text-zinc-500">
                    Challenge:{' '}
                    <Link
                      to={`/challenges/${lesson.challenge.slug}`}
                      className="text-zinc-400 hover:text-emerald-400 underline decoration-zinc-700 underline-offset-2"
                    >
                      {lesson.challenge.points} pts
                    </Link>
                  </div>

                  <Link to={`/knowledge/${lesson.slug}`}>
                    <Button
                      size="sm"
                      variant="outline"
                      className={`font-mono text-xs gap-1.5 ${catalogPressClass} ${
                        isUnlocked
                          ? 'font-semibold'
                          : 'text-cyber-muted hover:text-cyber-text'
                      }`}
                    >
                      {isUnlocked ? (
                        <>
                          Study Guide
                          <ArrowRight className="w-3.5 h-3.5" />
                        </>
                      ) : (
                        <>
                          Preview Info
                          <Lock className="w-3 h-3" />
                        </>
                      )}
                    </Button>
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default KnowledgeLibraryPage;
