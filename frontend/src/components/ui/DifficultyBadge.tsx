import React from 'react';
import { cn } from '@/lib/utils';
import { Difficulty } from '@/types';

interface DifficultyBadgeProps {
  difficulty: Difficulty | string;
  className?: string;
  size?: 'sm' | 'md';
}

export const DifficultyBadge: React.FC<DifficultyBadgeProps> = ({
  difficulty,
  className,
  size = 'sm',
}) => {
  const norm = difficulty.toLowerCase();

  let style = 'bg-cyber-bg text-cyber-muted border-cyber-border';

  if (norm === 'beginner') {
    style = 'bg-cyber-elevated text-cyber-primary border-cyber-border';
  } else if (norm === 'easy') {
    style = 'bg-success-pale text-success-ink border-success-border';
  } else if (norm === 'medium') {
    style = 'bg-amber-950 text-cyber-warning border-amber-700/30';
  } else if (norm === 'hard') {
    style = 'bg-rose-950 text-cyber-danger border-rose-500/30';
  } else if (norm === 'insane' || norm === 'expert') {
    style = 'bg-purple-950 text-purple-700 border-purple-700/30';
  }

  return (
    <span
      className={cn(
        'inline-flex items-center font-mono font-medium rounded border tracking-wide uppercase',
        size === 'sm' ? 'text-[10px] px-2 py-0.5' : 'text-xs px-2.5 py-1',
        style,
        className
      )}
    >
      {difficulty}
    </span>
  );
};

export default DifficultyBadge;
