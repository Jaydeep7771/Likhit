import { useQuery } from '@tanstack/react-query';
import { fetchHealth, fetchProducts } from '../api/client';

/** Capability probe. Polled slowly so a backend restart is picked up. */
export function useHealth() {
  return useQuery({
    queryKey: ['health'],
    queryFn: fetchHealth,
    refetchInterval: 30_000,
    staleTime: 10_000,
  });
}

export function useCatalog() {
  return useQuery({
    queryKey: ['products'],
    queryFn: fetchProducts,
    staleTime: 5 * 60_000,
  });
}
