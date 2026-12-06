import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Download, FileText, FlaskConical } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DifficultyBadge } from '@/components/ui/DifficultyBadge';
import { SuggestedTools } from '@/components/ui/SuggestedTools';
import { labService, type CryptographyCatalogEntry, type CryptographyPreview } from '@/services/lab.service';

function downloadSample(file: CryptographyPreview['files'][number]) {
  const bytes = Uint8Array.from(atob(file.data), (character) => character.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: file.isText ? 'text/plain' : 'application/octet-stream' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = file.name;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function AdminCryptographyPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedSlug = searchParams.get('challenge');
  const [catalog, setCatalog] = useState<CryptographyCatalogEntry[] | null>(null);
  const [preview, setPreview] = useState<CryptographyPreview | null>(null);
  const [catalogError, setCatalogError] = useState('');
  const [previewError, setPreviewError] = useState('');
  const selected = catalog?.find((challenge) => challenge.slug === requestedSlug) ?? catalog?.[0];
  const slug = selected?.slug;

  useEffect(() => {
    const controller = new AbortController();
    labService.getAdminCryptographyCatalog(controller.signal)
      .then((result) => { if (!controller.signal.aborted) setCatalog(result); })
      .catch((err: Error) => { if (!controller.signal.aborted) setCatalogError(err.message); });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!slug) return;
    const controller = new AbortController();
    setPreview(null);
    setPreviewError('');
    labService.getAdminCryptographyPreview(slug, controller.signal)
      .then((result) => { if (!controller.signal.aborted) setPreview(result); })
      .catch((err: Error) => { if (!controller.signal.aborted) setPreviewError(err.message); });
    return () => controller.abort();
  }, [slug]);

  const activePreview = preview?.slug === slug ? preview : null;

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 pb-12">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold text-cyber-text">Cryptography Admin</h1>
          <p className="mt-1 text-sm text-cyber-muted">Review challenge briefs, sample files, checkpoints, and solutions.</p>
        </div>
        <Link to="/challenges?category=Cryptography" className="rounded-md border border-cyber-border px-3 py-2 text-sm font-medium text-cyber-primary hover:bg-cyber-elevated">
          Open player catalog
        </Link>
      </header>
      {catalogError && <p role="alert" className="text-sm text-cyber-danger">{catalogError}</p>}
      {!catalog && !catalogError && <p role="status" className="text-sm text-cyber-muted">Loading challenges…</p>}
      {catalog?.length === 0 && <p className="text-sm text-cyber-muted">No cryptography challenges are in the catalog.</p>}

      {selected && (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(16rem,22rem)_minmax(0,1fr)]">
          <section aria-label="Cryptography challenges" className="overflow-hidden rounded-xl border border-cyber-border bg-cyber-card">
            <div className="border-b border-cyber-border/70 px-4 py-3 text-sm font-semibold text-cyber-text">
              Challenges <span className="ml-1 font-mono text-xs text-cyber-muted">{catalog?.length}</span>
            </div>
            <ul className="max-h-[65vh] divide-y divide-cyber-border/70 overflow-y-auto">
              {catalog?.map((item) => (
                <li key={item.slug}>
                  <button
                    type="button"
                    aria-pressed={item.slug === slug}
                    onClick={() => setSearchParams({ challenge: item.slug }, { replace: true })}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-cyber-text hover:bg-cyber-bg aria-pressed:bg-cyber-elevated"
                  >
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold">{item.title}</span>
                      <span className="mt-0.5 block text-xs text-cyber-muted">{item.status} · {item.solves} solves · {item.points} pts</span>
                    </span>
                    <DifficultyBadge difficulty={item.difficulty} className="shrink-0" />
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section aria-label="Organizer preview" className="min-w-0 rounded-xl border border-cyber-border bg-cyber-card p-4 sm:p-6">
            {previewError && <p role="alert" className="text-sm text-cyber-danger">{previewError}</p>}
            {!activePreview && !previewError && <p role="status" className="text-sm text-cyber-muted">Generating sample archive…</p>}
            {activePreview && (
              <div className="space-y-5">
                <div>
                  <p className="inline-flex items-center gap-2 text-xs font-semibold text-cyber-primary">
                    <FlaskConical className="h-4 w-4" aria-hidden="true" /> Organizer preview
                  </p>
                  <h2 className="mt-1 text-3xl font-bold text-cyber-text">{activePreview.title}</h2>
                  <p className="mt-2 text-sm leading-relaxed text-cyber-muted">{activePreview.description}</p>
                </div>
                <section className="space-y-2 border-t border-cyber-border/70 pt-4">
                  <h3 className="text-xl font-semibold text-cyber-text">Player materials</h3>
                  <p className="text-sm text-cyber-muted">{activePreview.archiveNote}</p>
                  <SuggestedTools tools={activePreview.suggestedTools} />
                  <ul className="grid gap-2 sm:grid-cols-2">
                    {activePreview.files.map((file) => (
                      <li key={file.name}>
                        <Button variant="outline" onClick={() => downloadSample(file)} className="h-auto min-h-9 w-full justify-between gap-2 px-3 py-2" aria-label={`Download sample ${file.name}`}>
                          <span className="inline-flex min-w-0 items-center gap-2">
                            <FileText className="h-4 w-4 shrink-0 text-cyber-primary" aria-hidden="true" />
                            <span className="truncate font-mono text-xs">{file.name}</span>
                          </span>
                          <Download className="h-4 w-4 shrink-0 text-cyber-primary" aria-hidden="true" />
                        </Button>
                      </li>
                    ))}
                  </ul>
                </section>
                <section className="space-y-2 border-t border-cyber-border/70 pt-4">
                  <h3 className="text-xl font-semibold text-cyber-text">Hints</h3>
                  <ol className="list-decimal space-y-2 pl-5 text-sm text-cyber-muted">
                    {activePreview.hints.map(({ title, content }) => <li key={title}><strong className="text-cyber-text">{title}.</strong> {content}</li>)}
                  </ol>
                </section>
                <section className="space-y-2 rounded-lg border border-cyber-border bg-cyber-bg p-4">
                  <h3 className="text-xl font-semibold text-cyber-text">Solution and sample result</h3>
                  <p className="text-sm text-cyber-muted">{activePreview.solution}</p>
                  <p className="break-all text-sm text-cyber-text">Sample flag <code>{activePreview.sampleFlag}</code></p>
                  {activePreview.sampleAnswer && (
                    <div className="space-y-1 text-sm text-cyber-text">
                      <p>Sample checkpoint answer</p>
                      <code className="block max-h-36 overflow-auto break-all">{activePreview.sampleAnswer}</code>
                    </div>
                  )}
                </section>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
