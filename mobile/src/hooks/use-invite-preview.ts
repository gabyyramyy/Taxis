import { useEffect, useState } from 'react';

import { ApiError, api } from '@/lib/api';
import type { InvitePreview } from '@/lib/types';

interface LookupResult {
  code: string;
  preview: InvitePreview | null;
  error: string | null;
}

export function useInvitePreview(rawCode: string, enabled = true) {
  const trimmed = enabled ? rawCode.trim() : '';
  const isShort = trimmed.length < 3;

  const [result, setResult] = useState<LookupResult>({
    code: '',
    preview: null,
    error: null,
  });

  useEffect(() => {
    if (isShort) {
      return;
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      api
        .previewInvite(trimmed)
        .then((data) => {
          if (!cancelled) {
            setResult({ code: trimmed, preview: data, error: null });
          }
        })
        .catch((err: unknown) => {
          if (!cancelled) {
            setResult({
              code: trimmed,
              preview: null,
              error: err instanceof ApiError ? err.message : 'Invite code not found.',
            });
          }
        });
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isShort, trimmed]);

  const isCurrent = !isShort && result.code === trimmed;

  return {
    preview: isCurrent ? result.preview : null,
    error: isCurrent ? result.error : null,
    loading: !isShort && !isCurrent,
  };
}
