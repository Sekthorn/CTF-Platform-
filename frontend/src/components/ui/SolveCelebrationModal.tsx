import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Trophy,
  Sparkles,
  BookOpen,
  ArrowRight,
  X,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { Button } from './button';

interface SolveCelebrationModalProps {
  isOpen: boolean;
  onClose: () => void;
  challengeTitle: string;
  pointsAwarded: number;
  category?: string;
  unlockedLesson?: {
    id: string;
    title: string;
    slug: string;
  } | null;
}

export const SolveCelebrationModal: React.FC<SolveCelebrationModalProps> = ({
  isOpen,
  onClose,
  challengeTitle,
  pointsAwarded,
  category,
  unlockedLesson,
}) => {
  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const categoryLabel =
    typeof category === 'object' && category !== null
      ? (category as any).name
      : category;

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
      {/* Dimmed backdrop with blur */}
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-md transition-opacity animate-in fade-in duration-200"
        onClick={onClose}
      />

      {/* Celebratory Dialog Card */}
      <div className="relative w-full max-w-lg rounded-xl border border-cyber-border bg-cyber-card p-6 sm:p-8 shadow-xl z-10 space-y-6 text-center animate-in zoom-in-95 duration-200 font-mono">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-md border border-transparent text-cyber-muted hover:text-cyber-text hover:bg-cyber-elevated hover:border-cyber-border transition-colors"
          title="Close dialog (Esc)"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Trophy Emblem */}
        <div className="relative mx-auto w-20 h-20 flex items-center justify-center">
          <div className="relative w-20 h-20 rounded-xl bg-cyber-elevated border border-cyber-border flex items-center justify-center shadow-sm">
            <Trophy className="w-9 h-9 text-cyber-primary" />
          </div>
        </div>

        {/* Heading */}
        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded border border-success-border bg-success-pale text-success-ink text-xs tracking-wider uppercase font-bold">
            <Sparkles className="w-3.5 h-3.5 text-success-ink" />
            <span>Challenge Solved</span>
          </div>

          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-cyber-text">
            Flag Verified & Accepted!
          </h2>
          <p className="text-xs sm:text-sm text-cyber-muted font-sans">
            You successfully exploited and captured the flag for{' '}
            <span className="text-cyber-primary font-semibold">{challengeTitle}</span>
            {categoryLabel ? ` (${categoryLabel})` : ''}.
          </p>
        </div>

        {/* Points Reward Badge */}
        <div className="p-4 rounded-lg bg-success-pale border border-success-border flex items-center justify-center gap-3">
          <Zap className="w-6 h-6 text-success-ink" />
          <div className="text-left">
            <div className="text-[10px] text-success-ink uppercase tracking-widest font-bold">Reward Earned</div>
            <div className="text-xl sm:text-2xl font-bold text-success-ink tracking-wider">
              +{pointsAwarded} POINTS
            </div>
          </div>
        </div>

        {/* Unlocked Lesson Card (if linked) */}
        {unlockedLesson && (
          <div className="p-4 rounded-lg bg-cyber-bg border border-cyber-border text-left space-y-2">
            <div className="flex items-center gap-2 text-cyber-primary text-xs font-bold uppercase tracking-wider">
              <BookOpen className="w-4 h-4 text-cyber-primary" />
              <span>Knowledge Lesson Unlocked!</span>
            </div>
            <p className="text-xs text-cyber-muted font-sans leading-relaxed">
              Dive deep into root causes, attack mechanics, and defense code for{' '}
              <strong className="text-cyber-text">{unlockedLesson.title}</strong>.
            </p>
            <div className="pt-1">
              <Link
                to={`/knowledge/${unlockedLesson.slug}`}
                onClick={onClose}
                className="inline-flex items-center gap-1.5 text-xs text-cyber-primary hover:underline font-semibold"
              >
                Read Lesson Analysis <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="pt-2 flex flex-col sm:flex-row gap-2.5 justify-center">
          {unlockedLesson ? (
            <Link to={`/knowledge/${unlockedLesson.slug}`} onClick={onClose} className="w-full sm:w-auto">
              <Button variant="outline" className="w-full font-mono text-xs h-9 px-4 gap-2">
                <BookOpen className="w-4 h-4" /> Study Lesson
              </Button>
            </Link>
          ) : (
            <Link to="/challenges" onClick={onClose} className="w-full sm:w-auto">
              <Button variant="outline" className="w-full font-mono text-xs h-9 px-4 gap-2">
                <ShieldCheck className="w-4 h-4" /> More Challenges
              </Button>
            </Link>
          )}

          <Button
            onClick={onClose}
            variant="outline"
            className="w-full sm:w-auto font-mono text-xs h-9 px-4"
          >
            Continue Workspace
          </Button>
        </div>
      </div>
    </div>
  );
};
