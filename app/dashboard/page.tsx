'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';

type Profile = {
  id: string;
  role: string | null;
};

export default function DashboardIndexPage() {
  const [msg, setMsg] = useState('');

  useEffect(() => {
    (async () => {
      setMsg('');

      const { data: auth, error: aErr } = await supabase.auth.getUser();
      if (aErr) {
        setMsg(aErr.message);
        return;
      }

      const user = auth.user;
      if (!user) {
        window.location.href = '/';
        return;
      }

      const { data: p, error: pErr } = await supabase
        .from('profiles')
        .select('id, role')
        .eq('id', user.id)
        .single();

      if (pErr) {
        setMsg(pErr.message);
        return;
      }

      const role = (p as Profile).role;

      if (role === 'hq') window.location.href = '/dashboard/hq';
      else if (role === 'franchise_owner') window.location.href = '/dashboard/franchise';
      else if (role === 'instructor') window.location.href = '/dashboard/instructor';
      else if (role === 'student') window.location.href = '/dashboard/student';
      else window.location.href = '/'; // fallback if role missing
    })();
  }, []);

  return (
    <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', fontFamily: 'system-ui' }}>
      <div style={{ padding: 18, borderRadius: 12, border: '1px solid #eee' }}>
        <b>Loading dashboard…</b>
        {msg ? <div style={{ marginTop: 10, color: 'crimson' }}>Error: {msg}</div> : null}
      </div>
    </main>
  );
}