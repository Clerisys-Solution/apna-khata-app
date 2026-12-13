import { useState, useEffect, useRef, useCallback } from 'react';
import { PageResult } from '../types';

/**
 * Debounces a rapidly changing value (e.g. search input) by `delayMs` (default 250ms).
 */
export function useDebouncedValue<T>(value: T, delayMs = 250): T {
  const [debounced, setDebounced] = useState<T>(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}

/**
 * Attaches an IntersectionObserver to a bottom sentinel div to trigger infinite scroll
 * loading cleanly as the user approaches the bottom of a list.
 */
export function useInfiniteSentinel(options: {
  hasMore: boolean;
  isLoading: boolean;
  onLoadMore: () => void;
}) {
  const { hasMore, isLoading, onLoadMore } = options;
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore || isLoading || typeof IntersectionObserver === 'undefined') {
      return;
    }

    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(e => e.isIntersecting)) {
          onLoadMore();
        }
      },
      { rootMargin: '240px 0px', threshold: 0.01 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, isLoading, onLoadMore]);

  return sentinelRef;
}

/**
 * Cursor/offset-backed paginated query hook with 50-item chunks & IntersectionObserver auto-append.
 */
export function useScalablePagedList<T>(
  fetcher: (offset: number, limit: number) => Promise<PageResult<T>>,
  deps: unknown[],
  pageSize = 50
) {
  const [items, setItems] = useState<T[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const offsetRef = useRef(0);
  const activeRunIdRef = useRef(0);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const loadInitial = useCallback(async () => {
    const runId = ++activeRunIdRef.current;
    offsetRef.current = 0;
    setIsLoading(true);
    try {
      const res = await fetcherRef.current(0, pageSize);
      if (runId !== activeRunIdRef.current) return;
      setItems(res.items);
      setTotalCount(res.totalMatched ?? res.items.length);
      setHasMore(res.hasMore);
      offsetRef.current = res.items.length;
    } catch (err) {
      console.error('Paged list load failed:', err);
    } finally {
      if (runId === activeRunIdRef.current) setIsLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, pageSize]);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  const loadMore = useCallback(async () => {
    if (isLoading || !hasMore) return;
    const runId = activeRunIdRef.current;
    setIsLoading(true);
    try {
      const res = await fetcherRef.current(offsetRef.current, pageSize);
      if (runId !== activeRunIdRef.current) return;
      setItems(prev => {
        const seen = new Set(prev.map((p: any) => p?.id).filter(Boolean));
        const next = res.items.filter((item: any) => !item?.id || !seen.has(item.id));
        return [...prev, ...next];
      });
      setTotalCount(prev => Math.max(prev, res.totalMatched ?? offsetRef.current + res.items.length));
      setHasMore(res.hasMore);
      offsetRef.current += res.items.length;
    } catch (err) {
      console.error('Paged list append failed:', err);
    } finally {
      if (runId === activeRunIdRef.current) setIsLoading(false);
    }
  }, [hasMore, isLoading, pageSize]);

  const sentinelRef = useInfiniteSentinel({
    hasMore,
    isLoading,
    onLoadMore: () => {
      void loadMore();
    },
  });

  return {
    items,
    totalCount,
    hasMore,
    isLoading,
    loadMore,
    reload: loadInitial,
    sentinelRef,
  };
}
