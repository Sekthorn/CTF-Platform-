import apiClient from './api';

export type LabStatus =
  | 'NOT_STARTED'
  | 'STARTING'
  | 'RUNNING'
  | 'STOPPING'
  | 'STOPPED'
  | 'RESETTING'
  | 'EXPIRED'
  | 'FAILED';

export interface LabStatusResponse {
  status: LabStatus;
  instanceId: string | null;
  challengeId?: string;
  challengeSlug?: string;
  targetUrl: string | null;
  startedAt?: string | null;
  expiresAt?: string | null;
  secondsRemaining: number;
  unavailableReason?: string;
}

export interface CryptographyArchive {
  slug: string;
  title: string;
  description: string;
  archiveNote: string;
  suggestedTools?: string[];
  files: string[];
  checkpoint?: string;
}

export interface CryptographyCatalogEntry {
  slug: string;
  title: string;
  difficulty: string;
  status: string;
  points: number;
  solves: number;
}

export interface CryptographyPreview extends Omit<CryptographyArchive, 'files'>, Omit<CryptographyCatalogEntry, 'solves'> {
  solution: string;
  sampleFlag: string;
  sampleAnswer?: string;
  hints: { title: string; content: string }[];
  files: { name: string; data: string; isText: boolean }[];
}

function cryptographyArchivePath(instanceId: string, run: string) {
  return `/crypto-labs/${encodeURIComponent(instanceId)}/${encodeURIComponent(run)}`;
}

export const labService = {
  async getAdminCryptographyCatalog(signal: AbortSignal) {
    const response = await apiClient.get<{ data: CryptographyCatalogEntry[] }>('/admin/cryptography', { signal });
    return response.data.data;
  },

  async getAdminCryptographyPreview(slug: string, signal: AbortSignal) {
    const response = await apiClient.get<{ data: CryptographyPreview }>(
      `/admin/cryptography/${encodeURIComponent(slug)}/preview`,
      { signal },
    );
    return response.data.data;
  },

  async checkCryptographyAnswer(instanceId: string, run: string, answer: string) {
    const response = await apiClient.post<{ data: { correct: boolean; flag?: string } }>(
      `${cryptographyArchivePath(instanceId, run)}/checkpoint`,
      { answer },
    );
    return response.data.data;
  },

  async getCryptographyArchive(instanceId: string, run: string, signal: AbortSignal) {
    const response = await apiClient.get<{ data: CryptographyArchive }>(
      cryptographyArchivePath(instanceId, run),
      { signal },
    );
    return response.data.data;
  },

  async downloadCryptographyFile(instanceId: string, run: string, filename: string) {
    const response = await apiClient.get<Blob>(
      `${cryptographyArchivePath(instanceId, run)}/files/${encodeURIComponent(filename)}`,
      { responseType: 'blob' },
    );
    return response.data;
  },

  /**
   * Get target URL and environment details for challenge
   */
  async getTarget(challengeId: string): Promise<LabStatusResponse> {
    const response = await apiClient.get<any>(`/labs/${challengeId}/target`);
    return response.data?.data || response.data;
  },

  /**
   * Start or resume a lab instance for a challenge
   */
  async startLab(challengeId: string): Promise<LabStatusResponse> {
    const response = await apiClient.post<any>(`/labs/${challengeId}/start`);
    return response.data?.data || response.data;
  },

  /**
   * Stop an active lab instance
   */
  async stopLab(challengeId: string): Promise<{ success: boolean; status: LabStatus; message: string }> {
    const response = await apiClient.post<any>(`/labs/${encodeURIComponent(challengeId)}/stop`);
    return response.data?.data || response.data;
  },

  /**
   * Reset lab instance with fresh target and new dynamic flag
   */
  async resetLab(challengeId: string): Promise<LabStatusResponse> {
    const response = await apiClient.post<any>(`/labs/${encodeURIComponent(challengeId)}/reset`);
    return response.data?.data || response.data;
  },

  /**
   * Extend an active running lab session by 15 minutes
   */
  async extendLab(challengeId: string): Promise<LabStatusResponse> {
    const response = await apiClient.post<any>(`/labs/${encodeURIComponent(challengeId)}/extend`);
    return response.data?.data || response.data;
  },

  /**
   * Query current lab status and seconds remaining
   */
  async getStatus(challengeId: string, signal?: AbortSignal): Promise<LabStatusResponse> {
    const response = await apiClient.get<{ data: LabStatusResponse } | LabStatusResponse>(
      `/labs/${encodeURIComponent(challengeId)}/status`,
      { signal },
    );
    return 'data' in response.data ? response.data.data : response.data;
  },
};

export default labService;
