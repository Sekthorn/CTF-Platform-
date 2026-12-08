import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Download, FileText, KeyRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SuggestedTools } from '@/components/ui/SuggestedTools';
import { labService, type CryptographyArchive } from '@/services/lab.service';

export default function CryptographyArchivePage({ webPractice = false }: { webPractice?: boolean }) {
  const { instanceId = '', run = '' } = useParams();
  const [archive, setArchive] = useState<CryptographyArchive | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [downloading, setDownloading] = useState('');
  const [answer, setAnswer] = useState('');
  const [flag, setFlag] = useState('');
  const [checkpointError, setCheckpointError] = useState('');
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setArchive(null);
    setError('');
    setAnswer('');
    setFlag('');
    setCheckpointError('');
    labService.getCryptographyArchive(instanceId, run, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setArchive(result);
      })
      .catch((err: Error) => {
        if (!controller.signal.aborted) setError(err.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [instanceId, run]);

  async function download(filename: string) {
    setDownloading(filename);
    setError('');
    try {
      const file = await labService.downloadCryptographyFile(instanceId, run, filename);
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setError('Download unavailable. Check that this instance is still running.');
    } finally {
      setDownloading('');
    }
  }

  async function verifyCheckpoint(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (checking || !answer.trim()) return;
    setChecking(true);
    setCheckpointError('');
    try {
      const result = await labService.checkCryptographyAnswer(instanceId, run, answer);
      if (result.correct && result.flag) setFlag(result.flag);
      else setCheckpointError('The evidence did not match. Check the archive instructions and try again.');
    } catch (err) {
      setCheckpointError(err instanceof Error ? err.message : 'The checkpoint is unavailable.');
    } finally {
      setChecking(false);
    }
  }

  return (
    <section className="mx-auto w-full max-w-3xl space-y-4 pb-12">
      <Link
        className="inline-flex items-center gap-2 rounded text-sm font-medium text-cyber-primary hover:underline"
        to={archive ? `/challenges/${encodeURIComponent(archive.slug)}` : webPractice ? '/challenges' : '/challenges?category=Cryptography'}
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {archive ? 'Back to challenge' : webPractice ? 'Back to challenges' : 'Back to Cryptography'}
      </Link>
      <div className="rounded-2xl border border-cyber-border bg-cyber-card p-5 shadow-sm sm:p-8">
        <div className="flex items-center gap-2 text-sm font-semibold text-cyber-primary">
          <KeyRound className="h-4 w-4" aria-hidden="true" /> {webPractice ? 'Web practice' : 'Relay Archive'}
        </div>
        {archive && (
          <>
            <h1 className="mt-2 text-3xl font-bold text-cyber-text">{archive.title}</h1>
            <p className="mt-2 text-sm leading-relaxed text-cyber-muted">{archive.description}</p>
            <div className="mt-5 rounded-lg border border-cyber-border/75 bg-cyber-bg p-3">
              <h2 className="font-semibold text-cyber-text">{webPractice ? 'Audit requirements' : 'Archive log'}</h2>
              <p className="mt-1 text-sm text-cyber-muted">{archive.archiveNote}</p>
            </div>
            <SuggestedTools tools={archive.suggestedTools} className="mt-4" />
            <ul aria-label="Archive files" className="mt-5 grid gap-3 sm:grid-cols-2">
              {archive.files.map((filename) => (
                <li key={filename}>
                  <Button
                    variant="outline"
                    className="h-auto w-full justify-between gap-3 px-3 py-3"
                    disabled={Boolean(downloading)}
                    onClick={() => download(filename)}
                    aria-label={`Download ${filename}`}
                  >
                    <span className="inline-flex min-w-0 items-center gap-2 font-mono text-xs">
                      <FileText className="h-4 w-4 shrink-0 text-cyber-primary" aria-hidden="true" />
                      {filename}
                    </span>
                    {downloading === filename ? 'Downloading…' : <Download className="h-4 w-4 shrink-0 text-cyber-primary" aria-hidden="true" />}
                  </Button>
                </li>
              ))}
            </ul>
            {archive.checkpoint && (
              <form onSubmit={verifyCheckpoint} className="mt-6 space-y-3 border-t border-cyber-border/70 pt-5">
                <h2 className="text-xl font-semibold text-cyber-text">Evidence checkpoint</h2>
                {flag ? (
                  <div role="status" className="rounded-lg border border-success-border bg-success-pale p-3 text-sm text-success-ink">
                    <p>Evidence accepted. Submit this flag in the challenge workspace.</p>
                    <code className="mt-2 block break-all">{flag}</code>
                  </div>
                ) : (
                  <>
                    <label htmlFor="crypto-answer" className="block text-sm text-cyber-muted">{archive.checkpoint}</label>
                    <textarea
                      id="crypto-answer"
                      value={answer}
                      onChange={(event) => setAnswer(event.target.value)}
                      maxLength={4096}
                      rows={3}
                      spellCheck={false}
                      className="w-full rounded-lg border border-cyber-border bg-cyber-bg p-3 font-mono text-sm text-cyber-text"
                    />
                    <Button type="submit" variant="primary" disabled={checking || !answer.trim()}>
                      {checking ? 'Checking…' : 'Check evidence'}
                    </Button>
                    {checkpointError && <p role="alert" className="text-sm text-cyber-danger">{checkpointError}</p>}
                  </>
                )}
              </form>
            )}
          </>
        )}
        {loading && <p role="status" className="mt-4 text-sm text-cyber-muted">Loading archive…</p>}
        {error && <p role="alert" className="mt-4 text-sm text-cyber-danger">{error}</p>}
      </div>
    </section>
  );
}
