import React, { useState, useEffect, useMemo } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Flag,
  LayoutGrid,
  List,
  ChevronRight,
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
import { EmptyState } from '@/components/ui/EmptyState';
import { getChallengeCatalog, type CatalogChallenge } from '@/services/challenges.service';
import { Challenge } from '@/types';
import { findRoadmapNodeForCategory } from '@/constants/learningRoadmap';

const categories = [
  'All',
  'Foundations',
  'Authentication & Access Control',
  'SQL Injection',
  'Cross-Site Scripting (XSS)',
  'File Handling & Path Traversal',
  'API Security & Server-Side Vulnerabilities',
  'Insecure Direct Object Reference (IDOR)',
  'Server-Side Request Forgery (SSRF)',
  'Command Injection',
  'JSON Web Token (JWT)',
  'Business Logic Vulnerabilities',
  'Insecure Deserialization',
  'Cryptography',
];

const difficultyLabels = {
  BEGINNER: 'Beginner',
  EASY: 'Easy',
  MEDIUM: 'Medium',
  HARD: 'Hard',
} as const;

export const ChallengesPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const adminCatalog = useLocation().pathname === '/admin/challenges';
  const catalogPath = adminCatalog ? '/admin/challenges' : '/challenges';
  const initialQuery = searchParams.get('q') || '';

  // State
  const [challenges, setChallenges] = useState<Array<Challenge & { status: CatalogChallenge['status'] }>>([]);
  const [catalogStatus, setCatalogStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [catalogAttempt, setCatalogAttempt] = useState(0);
  const [search, setSearch] = useState<string>(initialQuery);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>('All');
  const [selectedStatus, setSelectedStatus] = useState<'All' | 'Solved' | 'Unsolved' | 'Playable' | 'Preview only'>('All');
  const [sortBy, setSortBy] = useState<'points-desc' | 'points-asc' | 'solves-desc' | 'newest'>('points-desc');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  // Sync search & category state with URL query parameters when navigating from Topbar, Roadmap, or Learning Paths
  useEffect(() => {
    const q = searchParams.get('q');
    if (q !== null) {
      setSearch(q);
    }
    const cat = searchParams.get('category');
    if (cat !== null) {
      const normalized = cat.toLowerCase().trim();
      const matched = categories.find(
        (c) => c.toLowerCase() === normalized
      );
      if (matched) {
        setSelectedCategory(matched);
      } else {
        const node = findRoadmapNodeForCategory(cat);
        if (node) {
          const byNode = categories.find((c) => {
            const lc = c.toLowerCase();
            return (
              lc === node.dbCategory.toLowerCase() ||
              lc === node.name.toLowerCase() ||
              node.matchTerms.some((t) => lc.includes(t))
            );
          });
          setSelectedCategory(byNode || cat);
        } else {
          setSelectedCategory(cat);
        }
      }
    }
  }, [searchParams]);

  useEffect(() => {
    let cancelled = false;
    setCatalogStatus('loading');
    getChallengeCatalog(adminCatalog)
      .then((items) => {
        if (cancelled) return;
        setChallenges(items.map((item) => ({
          id: item.id,
          title: item.title,
          slug: item.slug,
          labTarget: item.labTarget,
          category: item.category.name,
          difficulty: difficultyLabels[item.difficulty],
          points: item.points,
          status: item.status,
          owaspReference: item.references.find((reference) => reference.referenceType.startsWith('OWASP'))?.identifier ?? '',
          cweReference: item.references.find((reference) => reference.referenceType === 'CWE')?.identifier,
          shortDescription: item.description,
          description: item.description,
          solved: item.isSolved,
          solvedCount: item.solvedCount,
          author: 'WebSec Core Team',
          createdAt: item.createdAt,
          tags: item.labTarget === 'preview' ? ['Preview only'] : ['Live Lab', 'Dynamic Flag'],
        })));
        setCatalogStatus('ready');
      })
      .catch(() => {
        if (!cancelled) setCatalogStatus('error');
      });
    return () => { cancelled = true; };
  }, [catalogAttempt, adminCatalog]);

  // Filtering & Sorting
  const deferredSearch = React.useDeferredValue(search);

  const filteredChallenges = useMemo(() => {
    return challenges
      .filter((c) => {
        // Search
        const query = deferredSearch.toLowerCase().trim();
        const categoryStr =
          typeof c.category === 'string'
            ? c.category
            : (c.category as any)?.name || '';
        const matchesSearch =
          !query ||
          c.title.toLowerCase().includes(query) ||
          c.shortDescription.toLowerCase().includes(query) ||
          (c.description && c.description.toLowerCase().includes(query)) ||
          c.owaspReference.toLowerCase().includes(query) ||
          (c.cweReference && c.cweReference.toLowerCase().includes(query)) ||
          categoryStr.toLowerCase().includes(query) ||
          c.tags.some((t) => t.toLowerCase().includes(query));

        // Category
        const matchesCategory =
          selectedCategory === 'All' || c.category === selectedCategory;

        // Difficulty
        const matchesDifficulty =
          selectedDifficulty === 'All' || c.difficulty.toLowerCase() === selectedDifficulty.toLowerCase();

        // Status
        const matchesStatus =
          selectedStatus === 'All'
            ? true
            : selectedStatus === 'Playable' ? c.labTarget !== 'preview'
            : selectedStatus === 'Preview only' ? c.labTarget === 'preview'
            : selectedStatus === 'Solved'
            ? c.solved
            : !c.solved;

        return matchesSearch && matchesCategory && matchesDifficulty && matchesStatus;
      })
      .sort((a, b) => {
        if (sortBy === 'points-desc') return b.points - a.points;
        if (sortBy === 'points-asc') return a.points - b.points;
        if (sortBy === 'solves-desc') return b.solvedCount - a.solvedCount;
        if (sortBy === 'newest') return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        return 0;
      });
  }, [challenges, deferredSearch, selectedCategory, selectedDifficulty, selectedStatus, sortBy]);
  const resultsRef = useCatalogTransition(
    JSON.stringify([
      viewMode, selectedCategory, selectedDifficulty, selectedStatus, sortBy,
      filteredChallenges.map(({ id }) => id),
    ])
  );

  const resetFilters = () => {
    setSearch('');
    setSelectedCategory('All');
    setSelectedDifficulty('All');
    setSelectedStatus('All');
    setSortBy('points-desc');
  };

  const solvedCount = challenges.filter((c) => c.solved).length;
  const categoryOptions = categories.includes(selectedCategory)
    ? categories
    : [...categories, selectedCategory];
  const hasActiveFilters = Boolean(
    search || selectedCategory !== 'All' || selectedDifficulty !== 'All' ||
    selectedStatus !== 'All' || sortBy !== 'points-desc'
  );

  return (
    <div className="space-y-4 font-sans">
      {/* 1. Header & Quick Solved Ratio */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-0.5">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-cyber-text tracking-tight flex items-center gap-2">
            <Flag className="w-5 h-5 text-cyber-primary" />
            Vulnerability Challenges
          </h1>
          <p className="text-xs md:text-sm text-cyber-muted">
            Practice real offensive security scenarios aligned with OWASP Top 10, ASVS, and CWE.
          </p>
        </div>

        <div className="flex items-center space-x-2 text-xs font-mono text-cyber-muted">
          <div className="px-3 py-1.5 rounded-md bg-cyber-card border border-cyber-border flex items-center gap-2">
            <span>Solved:</span>
            <strong className="text-cyber-primary">{solvedCount}</strong>
            <span className="text-cyber-muted">/</span>
            <span>{challenges.length}</span>
          </div>

          <div className="relative grid grid-cols-2 rounded-md border border-cyber-border bg-cyber-card p-1">
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute bottom-1 left-1 top-1 w-[calc(50%-0.25rem)] rounded bg-cyber-elevated motion-safe:transition-transform motion-safe:duration-200 ${viewMode === 'list' ? 'translate-x-full' : ''}`}
            />
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`relative rounded p-1 ${catalogPressClass} ${viewMode === 'grid' ? 'text-cyber-primary' : 'text-cyber-muted hover:text-cyber-text'}`}
              title="Grid View"
              aria-pressed={viewMode === 'grid'}
              aria-label="Grid View"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`relative rounded p-1 ${catalogPressClass} ${viewMode === 'list' ? 'text-cyber-primary' : 'text-cyber-muted hover:text-cyber-text'}`}
              title="List View"
              aria-pressed={viewMode === 'list'}
              aria-label="List View"
            >
              <List className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      <CatalogFilters
        label="Challenge filters"
        gridClassName="sm:grid-cols-3 xl:grid-cols-[minmax(14rem,1.35fr)_minmax(13rem,1.2fr)_minmax(7rem,.65fr)_minmax(7rem,.65fr)_minmax(8rem,.8fr)]"
        summary={catalogStatus === 'ready'
          ? <><strong className="font-semibold text-cyber-text">{filteredChallenges.length}</strong> of {challenges.length} challenges</>
          : catalogStatus === 'loading' ? 'Loading challenges…' : 'Challenges unavailable'}
        onClear={hasActiveFilters ? resetFilters : undefined}
      >
        <CatalogSearch
          className="col-span-2 sm:col-span-3 xl:col-span-1"
          placeholder="Search challenges, OWASP, or CWE"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <CatalogSelect
          label="Category"
          className="col-span-2 sm:col-span-2 xl:col-span-1"
          value={selectedCategory}
          onChange={(event) => setSelectedCategory(event.target.value)}
        >
          {categoryOptions.map((category) => {
            const count = category === 'All'
              ? challenges.length
              : challenges.filter((challenge) => challenge.category === category).length;
            return (
              <option key={category} value={category}>
                {category === 'All' ? 'All categories' : category} ({count})
              </option>
            );
          })}
        </CatalogSelect>
        <CatalogSelect label="Difficulty" value={selectedDifficulty} onChange={(event) => setSelectedDifficulty(event.target.value)}>
          <option value="All">Any difficulty</option>
          {['Beginner', 'Easy', 'Medium', 'Hard'].map((difficulty) => (
            <option key={difficulty} value={difficulty}>{difficulty}</option>
          ))}
        </CatalogSelect>
        <CatalogSelect label="Status" value={selectedStatus} onChange={(event) => setSelectedStatus(event.target.value as typeof selectedStatus)}>
          <option value="All">Any status</option>
          <option value="Playable">Playable</option>
          {challenges.some(c => c.labTarget === 'preview') && <option value="Preview only">Preview only</option>}
          <option value="Solved">Solved</option>
          <option value="Unsolved">Unsolved</option>
        </CatalogSelect>
        <CatalogSelect className="col-span-2 sm:col-span-1" label="Sort by" value={sortBy} onChange={(event) => setSortBy(event.target.value as typeof sortBy)}>
          <option value="points-desc">Highest points</option>
          <option value="points-asc">Lowest points</option>
          <option value="solves-desc">Most solves</option>
          <option value="newest">Newest first</option>
        </CatalogSelect>
      </CatalogFilters>

      {/* 3. Challenge Results */}
      {catalogStatus === 'loading' ? (
        <p role="status" className="py-10 text-center text-sm text-cyber-muted">Loading challenges…</p>
      ) : catalogStatus === 'error' ? (
        <EmptyState
          title="Could not load challenges"
          description="The challenge catalog is unavailable. Try loading it again."
          actionLabel="Retry"
          onAction={() => setCatalogAttempt((attempt) => attempt + 1)}
        />
      ) : filteredChallenges.length > 0 ? (
        viewMode === 'grid' ? (
          /* Grid View - Clean, compact spacing with rendering optimization */
          <div ref={resultsRef} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3.5">
            {filteredChallenges.map((challenge) => (
              <div
                key={challenge.id}
                className={`card-render-optimized rounded-xl border transition-all flex flex-col justify-between p-4 sm:p-4.5 ${
                  challenge.solved
                    ? 'bg-cyber-card/70 border-cyber-border hover:border-emerald-800/60'
                    : 'bg-cyber-card border-cyber-border hover:border-slate-700 shadow-md'
                }`}
              >
                <div className="space-y-2.5">
                  {/* Category & Status Bar */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-cyber-muted truncate">
                      {typeof challenge.category === 'object' && challenge.category !== null ? (challenge.category as any).name : challenge.category}
                    </span>
                    <div className="flex items-center space-x-1.5 shrink-0">
                      {adminCatalog && challenge.status !== 'PUBLISHED' && (
                        <span className="text-[10px] font-mono text-cyber-muted">{challenge.status}</span>
                      )}
                      {challenge.solved && (
                        <span className="inline-flex items-center text-[10px] font-mono text-success-ink bg-success-pale px-1.5 py-0.5 rounded border border-success-border">
                          <CheckCircle2 className="w-3 h-3 mr-1 text-success-ink" /> Solved
                        </span>
                      )}
                      <DifficultyBadge difficulty={challenge.difficulty} />
                    </div>
                  </div>

                  {/* Title & Description */}
                  <div className="space-y-1">
                    <Link
                      to={`${catalogPath}/${challenge.slug}`}
                      className="text-sm font-bold text-cyber-text hover:text-cyber-primary transition-colors leading-snug line-clamp-1 block"
                      title={challenge.title}
                    >
                      {challenge.title}
                    </Link>
                    <p className="text-xs text-cyber-muted leading-relaxed line-clamp-2 min-h-[2.5rem]">
                      {challenge.shortDescription}
                    </p>
                  </div>

                  {/* References & Tags */}
                  {(challenge.owaspReference || challenge.cweReference) && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {challenge.owaspReference && (
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyber-elevated/80 border border-cyber-border/70 text-cyber-muted">
                          {challenge.owaspReference}
                        </span>
                      )}
                      {challenge.cweReference && (
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyber-elevated/80 border border-cyber-border/70 text-cyber-muted">
                          {challenge.cweReference}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Footer with points & action button */}
                <div className="pt-3 mt-3 border-t border-cyber-border/60 flex items-center justify-between text-xs font-mono">
                  <div>
                    <span className="text-cyber-primary font-bold text-sm">{challenge.points}</span>
                    <span className="text-cyber-muted ml-1 text-xs">PTS</span>
                    <span className="text-cyber-muted/70 text-[10px] ml-1.5">({challenge.solvedCount} solves)</span>
                  </div>

                  <Link to={`${catalogPath}/${challenge.slug}`}>
                    <Button
                      size="sm"
                      variant="outline"
                      className={`h-7.5 text-xs font-medium px-3 ${catalogPressClass} ${
                        challenge.solved
                          ? 'border-success-border bg-success-pale text-success-ink hover:bg-success-pale/80'
                          : ''
                      }`}
                    >
                      {challenge.labTarget === 'preview' ? 'Preview only' : adminCatalog && challenge.status !== 'PUBLISHED' ? 'Preview' : challenge.solved ? 'Review Workspace' : 'Start Challenge'}
                      <ChevronRight className="w-3.5 h-3.5 ml-1" />
                    </Button>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        ) : (
          /* List View */
          <div ref={resultsRef} className="rounded-xl border border-cyber-border bg-cyber-card divide-y divide-cyber-border overflow-hidden">
            {filteredChallenges.map((challenge) => (
              <div
                key={challenge.id}
                className="card-render-optimized p-3.5 sm:p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-cyber-elevated/40 transition-colors"
              >
                <div className="space-y-1 md:max-w-xl">
                  <div className="flex items-center gap-2">
                    <Link
                      to={`${catalogPath}/${challenge.slug}`}
                      className="text-sm font-bold text-cyber-text hover:text-cyber-primary transition-colors"
                    >
                      {challenge.title}
                    </Link>
                    <DifficultyBadge difficulty={challenge.difficulty} />
                    {adminCatalog && challenge.status !== 'PUBLISHED' && (
                      <span className="text-[10px] font-mono text-cyber-muted">{challenge.status}</span>
                    )}
                    {challenge.solved && (
                      <span className="text-[10px] font-mono text-success-ink flex items-center">
                        <CheckCircle2 className="w-3 h-3 mr-0.5" /> Solved
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-cyber-muted line-clamp-1">
                    {challenge.shortDescription}
                  </p>
                  <div className="flex items-center gap-2 text-[10px] font-mono text-cyber-muted pt-0.5">
                    <span>{typeof challenge.category === 'object' && challenge.category !== null ? (challenge.category as any).name : challenge.category}</span>
                    {challenge.owaspReference && (
                      <>
                        <span>•</span>
                        <span>{challenge.owaspReference}</span>
                      </>
                    )}
                    {challenge.cweReference && (
                      <>
                        <span>•</span>
                        <span>{challenge.cweReference}</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between md:justify-end gap-6">
                  <div className="text-left md:text-right font-mono text-xs">
                    <div className="text-cyber-primary font-bold text-sm">+{challenge.points} PTS</div>
                    <div className="text-[10px] text-cyber-muted">{challenge.solvedCount} solves</div>
                  </div>

                  <Link to={`${catalogPath}/${challenge.slug}`}>
                    <Button
                      size="sm"
                      variant="outline"
                      className={`h-7.5 text-xs ${catalogPressClass} ${
                        challenge.solved
                          ? 'border-success-border bg-success-pale text-success-ink hover:bg-success-pale/80'
                          : ''
                      }`}
                    >
                      {challenge.labTarget === 'preview' ? 'Preview only' : adminCatalog && challenge.status !== 'PUBLISHED' ? 'Preview' : challenge.solved ? 'Review' : 'Start'}
                    </Button>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        <div ref={resultsRef}>
          <EmptyState
            title="No challenges found"
            description="No challenges match your search query and active filters. Try resetting the filters to view all scenarios."
            actionLabel="Reset All Filters"
            onAction={resetFilters}
          />
        </div>
      )}
    </div>
  );
};

export default ChallengesPage;
