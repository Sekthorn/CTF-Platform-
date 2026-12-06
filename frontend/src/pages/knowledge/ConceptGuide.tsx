import { ArrowLeft, ArrowRight, BookOpen, CheckCircle2, ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { DifficultyBadge } from '@/components/ui/DifficultyBadge';
import type { KnowledgeLessonDetail } from '@/types';

interface ConceptGuideProps {
  lesson: KnowledgeLessonDetail;
  onComplete: () => void;
  saving: boolean;
  completionError: string | null;
}

export function ConceptGuide({ lesson, onComplete, saving, completionError }: ConceptGuideProps) {
  const sections = [
    { title: 'Overview', content: lesson.overview },
    { title: 'How it works', content: lesson.mechanics },
    { title: 'Practical safeguards', content: lesson.prevention },
    { title: 'Example', content: lesson.realWorldExample },
  ];

  return (
    <article className="mx-auto w-full max-w-5xl space-y-5 pb-12 font-sans">
      <Link
        to="/knowledge?category=cryptography"
        className="inline-flex items-center gap-2 rounded text-sm font-medium text-cyber-primary hover:underline"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to Cryptography
      </Link>

      <header className="rounded-2xl border border-cyber-border/80 bg-gradient-to-br from-cyber-card to-cyber-elevated p-5 sm:p-7">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyber-primary">
            <BookOpen className="h-4 w-4" aria-hidden="true" /> Cryptography
          </span>
          <DifficultyBadge difficulty={lesson.difficulty} />
        </div>
        <h1 className="mt-2 text-3xl font-bold text-cyber-text sm:text-4xl">{lesson.title}</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-cyber-muted">{lesson.description}</p>
      </header>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(14rem,18rem)]">
        <div className="divide-y divide-cyber-border/70 rounded-2xl border border-cyber-border/80 bg-cyber-card">
          {sections.map(({ title, content }) => content && (
            <section key={title} className="p-5 sm:px-7">
              <h2 className="text-xl font-semibold text-cyber-text">{title}</h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-cyber-muted">{content}</p>
            </section>
          ))}
        </div>

        <aside className="space-y-4">
          <section className="rounded-xl border border-cyber-border/80 bg-cyber-card p-4">
            <h2 className="text-xl font-semibold text-cyber-text">Key takeaways</h2>
            <ul className="mt-2 list-disc space-y-2 pl-4 text-sm leading-relaxed text-cyber-muted">
              {lesson.keyTakeaways.split('\n').filter(Boolean).map((takeaway) => (
                <li key={takeaway}>{takeaway}</li>
              ))}
            </ul>
          </section>
          {lesson.references.length > 0 && (
            <section className="rounded-xl border border-cyber-border/80 bg-cyber-card p-4">
              <h2 className="text-xl font-semibold text-cyber-text">References</h2>
              <ul className="mt-2 space-y-2">
                {lesson.references.map((reference) => (
                  <li key={reference.url}>
                    <a
                      className="inline-flex items-start gap-1.5 rounded text-sm text-cyber-primary hover:underline"
                      href={reference.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {reference.title}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>

      <footer className="flex flex-wrap items-center gap-3 rounded-xl border border-cyber-border/80 bg-cyber-card px-4 py-3">
        <Button size="sm" variant="primary" onClick={onComplete} disabled={lesson.isCompleted || saving} className="gap-2">
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          {lesson.isCompleted ? 'Completed' : saving ? 'Saving…' : 'Mark as completed'}
        </Button>
        <Link to={`/challenges/${lesson.challenge.slug}`} className="inline-flex items-center gap-1.5 rounded text-sm font-medium text-cyber-primary hover:underline">
          {lesson.challenge.title} <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
        {completionError && <p role="alert" className="basis-full text-sm text-cyber-danger">{completionError}</p>}
      </footer>
    </article>
  );
}
