import { useCallback, useEffect } from 'react';
import { donationService } from '../services/donation.service';
import { itemDonationService } from '../services/itemDonation.service';
import type { Donation, ItemDonation } from '../types/database';
import { useAsyncState } from './useAsyncState';

export function useDonations() {
  const monetary = useAsyncState<Donation[]>([]);
  const items = useAsyncState<ItemDonation[]>([]);

  const reload = useCallback(async () => {
    await Promise.all([
      monetary.execute(() => donationService.getMyDonations()),
      items.execute(() => itemDonationService.getMyItemDonations()),
    ]);
  }, [monetary.execute, items.execute]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return {
    monetaryDonations: monetary.data ?? [],
    itemDonations: items.data ?? [],
    loading: monetary.loading || items.loading,
    error: monetary.error || items.error,
    isEmpty: monetary.isEmpty && items.isEmpty,
    reload,
  };
}
