import type { LabTarget } from '@/types';
import { apiClient } from './api';
import { collectPages } from './pagination';

export interface CatalogChallenge {
  labTarget: LabTarget;
  id: string;
  title: string;
  slug: string;
  description: string;
  difficulty: 'BEGINNER' | 'EASY' | 'MEDIUM' | 'HARD';
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  points: number;
  category: { id: string; name: string; slug: string };
  references: { identifier: string; referenceType: string }[];
  solvedCount: number;
  isSolved: boolean;
  createdAt: string;
}

interface ChallengePage {
  items: CatalogChallenge[];
  pagination: { totalPages: number };
}

export function getChallengeCatalog(adminCatalog = false) {
  const endpoint = adminCatalog ? '/admin/challenges' : '/challenges';
  return collectPages(async (page) => {
    const { data } = await apiClient.get<ChallengePage | { data: ChallengePage }>(endpoint, {
      params: { page, limit: 100 },
    });
    const result = 'data' in data ? data.data : data;
    return { items: result.items, totalPages: result.pagination.totalPages };
  });
}
