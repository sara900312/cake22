import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabaseClient';

/**
 * Hook to fetch and manage global reservation status
 * Calculates the number of reservations made today and remaining quota
 */
export const useGlobalReservationStatus = (refreshInterval = 30000) => {
  const [status, setStatus] = useState({
    totalLimit: 0,
    reservedToday: 0,
    remainingToday: 0,
    percentageUsed: 0,
    isLoading: true,
    error: null,
    isDisabled: false,
  });
  const [refetchTrigger, setRefetchTrigger] = useState(0);

  useEffect(() => {
    const fetchStatus = async () => {
      try {
        setStatus(prev => ({ ...prev, isLoading: true, error: null }));

        // Get today's date boundaries
        const now = new Date();
        const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const todayEnd = new Date(todayStart.getTime() + 24 * 60 * 60 * 1000 - 1);
        const todayStartISO = todayStart.toISOString();
        const todayEndISO = todayEnd.toISOString();

        // Fetch store config to get global_max_reservations
        // Use limit(1) without .single() to handle empty table gracefully
        const { data: configDataArray, error: configError } = await supabase
          .from('store_config')
          .select('global_max_reservations')
          .limit(1);

        if (configError) {
          throw configError;
        }

        // Extract the first row if it exists
        const configData = configDataArray && configDataArray.length > 0 ? configDataArray[0] : null;
        const totalLimit = configData?.global_max_reservations || 0;

        // Count reservations for today (Pending or Confirmed)
        const { data: reservationsData, error: reservationsError } = await supabase
          .from('cake_reservations')
          .select('id, quantity')
          .in('status', ['Pending', 'Confirmed'])
          .gte('created_at', todayStartISO)
          .lt('created_at', todayEndISO);

        if (reservationsError) {
          throw reservationsError;
        }

        const reservedToday = reservationsData?.length || 0;
        const remainingToday = Math.max(0, totalLimit - reservedToday);
        const percentageUsed = totalLimit > 0 ? Math.round((reservedToday / totalLimit) * 100) : 0;
        const isDisabled = remainingToday === 0 && totalLimit > 0;

        setStatus({
          totalLimit,
          reservedToday,
          remainingToday,
          percentageUsed,
          isLoading: false,
          error: null,
          isDisabled,
        });
      } catch (error) {
        console.error('Error fetching global reservation status:', error);
        setStatus(prev => ({
          ...prev,
          isLoading: false,
          error: error.message || 'Failed to fetch reservation status',
        }));
      }
    };

    fetchStatus();

    // Set up automatic refresh interval
    if (refreshInterval > 0) {
      const intervalId = setInterval(fetchStatus, refreshInterval);
      return () => clearInterval(intervalId);
    }
  }, [refreshInterval, refetchTrigger]);

  // Function to manually trigger a refresh
  const refetch = () => {
    setRefetchTrigger(prev => prev + 1);
  };

  return {
    ...status,
    refetch,
  };
};
