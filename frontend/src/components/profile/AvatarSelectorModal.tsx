import React, { useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { X, Check, Search, Sparkles } from 'lucide-react';
import { ANIME_AVATARS, AnimeAvatar, getAvatarUrl } from '@/data/avatars';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface AvatarSelectorModalProps {
  isOpen: boolean;
  currentAvatar?: string | null;
  onSelect: (avatarUrl: string) => void;
  onClose: () => void;
  isSaving?: boolean;
}

type CategoryTab = 'all' | 'featured' | 'male' | 'female' | 'specialist';

export const AvatarSelectorModal: React.FC<AvatarSelectorModalProps> = ({
  isOpen,
  currentAvatar,
  onSelect,
  onClose,
  isSaving = false,
}) => {
  const [selectedUrl, setSelectedUrl] = useState<string>(
    getAvatarUrl(currentAvatar)
  );
  const [activeTab, setActiveTab] = useState<CategoryTab>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!isOpen || !dialog) return;

    const trigger = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) {
        trigger.focus({ preventScroll: true });
      }
    };
  }, [isOpen]);

  // Selected avatar object for rich live preview
  const previewAvatar = useMemo<AnimeAvatar>(() => {
    return (
      ANIME_AVATARS.find((a) => a.url === selectedUrl) ||
      ANIME_AVATARS[0]
    );
  }, [selectedUrl]);

  // Filtered avatars
  const filteredAvatars = useMemo(() => {
    return ANIME_AVATARS.filter((avatar) => {
      // Category filter
      if (activeTab !== 'all' && avatar.category !== activeTab) {
        return false;
      }
      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesName = avatar.name.toLowerCase().includes(q);
        const matchesRole = avatar.role.toLowerCase().includes(q);
        const matchesTags = avatar.tags.some((t) => t.toLowerCase().includes(q));
        return matchesName || matchesRole || matchesTags;
      }
      return true;
    });
  }, [activeTab, searchQuery]);

  if (!isOpen) return null;

  const handleConfirm = () => {
    onSelect(selectedUrl);
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={`${titleId}-description`}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="fixed inset-0 m-auto w-[calc(100%_-_1.5rem)] max-w-4xl max-h-none overflow-hidden rounded-2xl border border-cyber-border bg-cyber-card p-0 text-cyber-text shadow-2xl backdrop:bg-black/80 backdrop:backdrop-blur-md sm:w-[calc(100%_-_2rem)]"
    >
      <div className="flex max-h-[calc(100dvh_-_1.5rem)] flex-col sm:max-h-[calc(100dvh_-_2rem)]">
        {/* Header */}
        <div className="shrink-0 px-4 py-3 sm:px-5 sm:py-4 border-b border-cyber-border/70 flex items-center justify-between gap-2 bg-cyber-elevated/40">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 shrink-0 rounded-md bg-cyber-elevated border border-cyber-border flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-cyber-primary" />
            </div>
            <div>
              <h2 id={titleId} className="text-base font-bold text-cyber-text tracking-tight">
                Select Anime Profile Avatar
              </h2>
              <p id={`${titleId}-description`} className="text-xs text-cyber-muted">
                Choose an original cyber persona to represent your CTF researcher identity.
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close avatar picker"
            onClick={onClose}
            className="shrink-0 p-1.5 rounded-lg text-cyber-muted hover:text-cyber-text hover:bg-cyber-elevated transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Top Controls: Search & Category Tabs */}
        <div className="shrink-0 px-4 sm:px-5 py-3 border-b border-cyber-border/60 bg-cyber-bg/50 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          {/* Category Tabs */}
          <div className="flex items-center space-x-1 overflow-x-auto pb-1 sm:pb-0 scrollbar-none font-mono text-xs">
            {[
              { id: 'all', label: `All (${ANIME_AVATARS.length})` },
              { id: 'featured', label: '⭐ Featured' },
              { id: 'male', label: 'Male' },
              { id: 'female', label: 'Female' },
              { id: 'specialist', label: 'Specialists' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as CategoryTab)}
                className={`px-3 py-1.5 rounded-md border transition-colors whitespace-nowrap font-medium ${
                  activeTab === tab.id
                    ? 'border-cyber-primary bg-cyber-primary text-white font-semibold shadow-sm'
                    : 'border-cyber-border bg-cyber-card text-cyber-muted hover:text-cyber-text hover:bg-cyber-elevated'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Search */}
          <div className="relative w-full sm:w-60 sm:shrink-0">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-cyber-muted" />
            <Input
              type="text"
              placeholder="Search by role, name, tag..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8 h-8 text-xs bg-cyber-elevated/80 border-cyber-border font-mono"
            />
          </div>
        </div>

        {/* Content Body: Grid & Live Preview Sidebar */}
        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto overscroll-contain md:grid-cols-3 md:grid-rows-[minmax(0,1fr)] md:overflow-hidden">
          {/* Left / Center: Avatar Grid */}
          <div className="min-w-0 p-4 border-b md:col-span-2 md:overflow-y-auto md:overscroll-contain md:border-b-0 md:border-r border-cyber-border/70">
            <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-4 gap-3.5">
              {filteredAvatars.map((avatar) => {
                const isSelected = selectedUrl === avatar.url;
                return (
                  <button
                    key={avatar.id}
                    type="button"
                    onClick={() => setSelectedUrl(avatar.url)}
                    className={`group relative p-2 rounded-xl transition-all duration-200 flex flex-col items-center gap-1.5 border text-center ${
                      isSelected
                        ? 'border-emerald-400 bg-emerald-950/30 ring-2 ring-emerald-500/50 shadow-sm'
                        : 'border-cyber-border/80 bg-cyber-elevated/30 hover:border-emerald-500/50 hover:bg-cyber-elevated/70'
                    }`}
                  >
                    {/* Selected Checkmark Badge */}
                    {isSelected && (
                      <div className="absolute top-1 right-1 w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-md z-10">
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </div>
                    )}

                    {/* Avatar Image */}
                    <div className="relative w-14 h-14 sm:w-20 sm:h-20 rounded-full overflow-hidden border-2 border-transparent group-hover:scale-105 transition-transform duration-200">
                      <img
                        src={avatar.url}
                        alt={avatar.name}
                        className="w-full h-full object-cover"
                        loading="lazy"
                      />
                    </div>

                    {/* Name */}
                    <span className="text-[11px] font-mono font-semibold text-cyber-text truncate w-full">
                      {avatar.name.split(' ')[0]}
                    </span>
                  </button>
                );
              })}
            </div>

            {filteredAvatars.length === 0 && (
              <div className="text-center py-12 text-cyber-muted font-mono text-xs">
                No avatars match your search criteria.
              </div>
            )}
          </div>

          {/* Right: Selected Avatar Rich Preview */}
          <div className="min-w-0 p-5 bg-cyber-elevated/20 md:overflow-y-auto md:overscroll-contain">
            <div className="space-y-4">
              <span className="text-[10px] font-mono uppercase tracking-wider text-cyber-muted font-bold block">
                Selected Persona Preview
              </span>

              {/* Large Avatar Display */}
              <div className="flex flex-col items-center text-center space-y-3">
                <div className="relative w-28 h-28 rounded-full border-4 border-emerald-400 shadow-sm overflow-hidden bg-cyber-bg">
                  <img
                    src={previewAvatar.url}
                    alt={previewAvatar.name}
                    className="w-full h-full object-cover"
                  />
                </div>

                <div>
                  <h3 className="text-base font-bold text-cyber-text">
                    {previewAvatar.name}
                  </h3>
                  <p className="text-xs text-cyber-primary font-mono mt-0.5">
                    {previewAvatar.role}
                  </p>
                </div>
              </div>

              {/* Tags */}
              <div className="space-y-1.5 pt-2 border-t border-cyber-border/60">
                <span className="text-[10px] font-mono text-cyber-muted uppercase block">
                  Character Attributes
                </span>
                <div className="flex flex-wrap gap-1">
                  {previewAvatar.tags.map((tag) => (
                    <span
                      key={tag}
                      className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyber-elevated border border-cyber-border text-slate-300"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-cyber-border/70 bg-cyber-card px-4 py-3 sm:flex-row sm:justify-end sm:px-5">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isSaving}
            className="text-cyber-muted hover:text-cyber-text text-xs font-mono"
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={handleConfirm}
            disabled={isSaving}
            className="font-mono text-xs font-semibold h-9"
          >
            {isSaving ? 'Saving Profile...' : 'Confirm & Apply Avatar'}
          </Button>
        </div>
      </div>
    </dialog>
  );
};

export default AvatarSelectorModal;
