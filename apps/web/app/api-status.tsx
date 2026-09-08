'use client';

import { useEffect, useState } from 'react';
import { getHealth } from '@/lib/api-client';

export function ApiStatus() {
  const [apiStatus, setApiStatus] = useState<'checking' | 'ok' | 'unreachable'>('checking');

  useEffect(() => {
    getHealth()
      .then((res) => setApiStatus(res.status))
      .catch(() => setApiStatus('unreachable'));
  }, []);

  return (
    <p className="rounded-md border px-4 py-2 text-sm">
      API:{' '}
      <span
        className={
          apiStatus === 'ok'
            ? 'text-green-600'
            : apiStatus === 'unreachable'
              ? 'text-red-600'
              : 'text-neutral-500'
        }
      >
        {apiStatus}
      </span>
    </p>
  );
}
