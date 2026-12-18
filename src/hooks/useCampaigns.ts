import { useCallback, useEffect } from 'react';
import { campaignService } from '../services/campaign.service';
import type { Campaign, CampaignCategory } from '../types/database';
import { useAsyncState } from './useAsyncState';

export function useCampaigns(filters?: { category?: CampaignCategory; search?: string; ngoId?: string }) {
  const { data, loading, error, isEmpty, execute } = useAsyncState<Campaign[]>([]);

  const reload = useCallback(() => {
    return execute(() => campaignService.listPublicCampaigns(filters));
  }, [execute, filters?.category, filters?.search, filters?.ngoId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return {
    campaigns: data ?? [],
    loading,
    error,
    isEmpty,
    reload,
  };
}
