'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

export function LogoutButton({ label }: { label: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function logout() {
    setBusy(true);
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/');
    router.refresh();
  }

  return (
    <button type="button" className="btn btn-ghost btn-sm" onClick={logout} disabled={busy}>
      {busy ? '…' : label}
    </button>
  );
}
