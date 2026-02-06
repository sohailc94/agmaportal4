'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '../../lib/supabaseClient';

type ProfileRow = {
  id: string;
  email: string | null;
  full_name: string | null;
  role: string | null;
};

type ClassRow = {
  id: string;
  name: string | null;
};

type StudentRow = {
  id: string;
  first_name: string | null;
  last_name: string | null;
  dob: string | null;
  phone: string | null;
  address: string | null;
  status: string | null;
};

export default function InstructorDashboardPage() {
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');

  const [profile, setProfile] = useState<ProfileRow | null>(null);

  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({}); // classId -> active count

  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [selectedStudent, setSelectedStudent] = useState<StudentRow | null>(null);

  useEffect(() => {
    (async () => {
      setMsg('');
      setLoading(true);

      const { data: auth } = await supabase.auth.getUser();
      const user = auth.user;
      if (!user) {
        window.location.href = '/';
        return;
      }

      // Load profile, ensure instructor
      const { data: p, error: pErr } = await supabase
        .from('profiles')
        .select('id, email, full_name, role')
        .eq('id', user.id)
        .single();

      if (pErr) {
        setMsg(`Profile load error: ${pErr.message}`);
        setLoading(false);
        return;
      }

      if ((p as any).role !== 'instructor') {
        // If someone hits this route directly, bounce to /dashboard
        window.location.href = '/dashboard';
        return;
      }

      setProfile(p as ProfileRow);

      // Load assigned classes (join on classes table)
      const { data: aRows, error: aErr } = await supabase
        .from('instructor_class_assignments')
        .select('class_id, classes:classes(id, name)')
        .eq('instructor_id', user.id);

      if (aErr) {
        setMsg(`Assignments load error: ${aErr.message}`);
        setLoading(false);
        return;
      }

      const mapped: ClassRow[] = (aRows || [])
        .map((r: any) => r.classes)
        .filter(Boolean);

      setClasses(mapped);

      // Preload counts for each class (active students)
      const nextCounts: Record<string, number> = {};
      for (const c of mapped) {
        if (!c?.id) continue;

        // Count active students in this class
        const { count, error: cErr } = await supabase
          .from('students')
          .select('id', { count: 'exact', head: true })
          .eq('home_class_id', c.id)
          .eq('status', 'active');

        if (!cErr) nextCounts[c.id] = count || 0;
        else nextCounts[c.id] = 0;
      }
      setCounts(nextCounts);

      setLoading(false);
    })();
  }, []);

  // Load students when class selected
  useEffect(() => {
    (async () => {
      setMsg('');
      setSelectedStudent(null);

      if (!selectedClassId) {
        setStudents([]);
        return;
      }

      const { data, error } = await supabase
        .from('students')
        .select('id, first_name, last_name, dob, phone, address, status')
        .eq('home_class_id', selectedClassId)
        .order('first_name');

      if (error) {
        setMsg(`Students load error: ${error.message}`);
        return;
      }

      setStudents((data || []) as StudentRow[]);
    })();
  }, [selectedClassId]);

  async function signOut() {
    await supabase.auth.signOut();
    window.location.href = '/';
  }

  const selectedClassName = useMemo(() => {
    const c = classes.find(x => x.id === selectedClassId);
    return c?.name ?? '—';
  }, [classes, selectedClassId]);

  if (loading) {
    return (
      <main style={styles.loadingWrap}>
        <div style={styles.loadingCard}>Loading…</div>
      </main>
    );
  }

  return (
    <main style={styles.page}>
      <div style={styles.bg} />
      <div style={styles.overlay} />

      <div style={styles.container}>
        {/* Header */}
        <div style={styles.headerRow}>
          <a href="https://agmartialarts.co.uk" style={styles.backAnchor}>
            ← Return to main site
          </a>

          <button onClick={signOut} style={styles.ghostBtn}>
            Sign out
          </button>
        </div>

        {/* Brand */}
        <div style={styles.brandRow}>
          <div>
            <div style={styles.brandTitle}>AG Martial Arts</div>
            <div style={styles.brandSub}>Instructor Portal</div>
          </div>
        </div>

        {/* Card */}
        <section style={styles.card}>
          <div style={styles.cardTopRow}>
            <div>
              <h1 style={styles.h1}>Instructor Dashboard</h1>
              <p style={styles.p}>
                Signed in as <b>{profile?.email ?? '—'}</b>
              </p>
            </div>

            <div style={styles.badge}>Instructor</div>
          </div>

          {msg && <div style={msg.includes('✅') ? styles.alertOk : styles.alertError}>{msg}</div>}

          <div style={styles.divider} />

          {/* Assigned classes with counts */}
          <div style={styles.innerCard}>
            <div style={styles.sectionTitle}>My Classes</div>

            {classes.length === 0 ? (
              <div style={styles.muted}>No classes assigned yet.</div>
            ) : (
              <div style={{ display: 'grid', gap: 10 }}>
                {/* Dropdown */}
                <label style={styles.label}>
                  Choose a class
                  <select
                    value={selectedClassId}
                    onChange={e => setSelectedClassId(e.target.value)}
                    style={styles.select}
                  >
                    <option value="">Select…</option>
                    {classes.map(c => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({counts[c.id] ?? 0} active)
                      </option>
                    ))}
                  </select>
                </label>

                {/* Quick list view */}
                <div style={{ display: 'grid' }}>
                  {classes.map(c => (
                    <button
                      key={c.id}
                      onClick={() => setSelectedClassId(c.id)}
                      style={{
                        ...styles.listRowBtn,
                        borderColor: selectedClassId === c.id ? 'rgba(185, 28, 28, 0.35)' : '#e5e7eb',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                        <div style={{ fontWeight: 900 }}>{c.name ?? '—'}</div>
                        <div style={styles.pill}>{(counts[c.id] ?? 0) + ' active'}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Students */}
          <div style={styles.divider} />

          <div style={styles.innerCard}>
            <div style={styles.sectionTitle}>Students</div>

            {!selectedClassId ? (
              <div style={styles.muted}>Select a class to view students.</div>
            ) : students.length === 0 ? (
              <div style={styles.muted}>No students in this class yet.</div>
            ) : (
              <div style={{ display: 'grid', gap: 10 }}>
                <div style={styles.muted}>
                  Class: <b style={{ color: '#111827' }}>{selectedClassName}</b>
                </div>

                <div style={{ display: 'grid' }}>
                  {students.map(s => (
                    <button
                      key={s.id}
                      onClick={() => setSelectedStudent(s)}
                      style={styles.listRowBtn}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                        <div style={{ fontWeight: 900 }}>
                          {(s.first_name ?? '') + ' ' + (s.last_name ?? '')}
                        </div>
                        <div style={styles.pill}>{s.status ?? '—'}</div>
                      </div>
                      <div style={{ ...styles.muted, marginTop: 6 }}>
                        DOB: {s.dob ? String(s.dob).slice(0, 10) : '—'}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Student details (read-only) */}
          {selectedStudent && (
            <>
              <div style={styles.divider} />

              <div style={styles.innerCard}>
                <div style={styles.cardTopRow}>
                  <div>
                    <div style={styles.sectionTitle}>Student Details</div>
                    <div style={styles.subTitle}>
                      {(selectedStudent.first_name ?? '') + ' ' + (selectedStudent.last_name ?? '')}
                    </div>
                    <div style={styles.muted}>Read-only (instructors can’t edit details).</div>
                  </div>

                  <button onClick={() => setSelectedStudent(null)} style={styles.secondaryBtn}>
                    Close
                  </button>
                </div>

                <div style={styles.divider} />

                <div style={styles.grid2}>
                  <div style={styles.readonlyField}>
                    <div style={styles.readonlyLabel}>Status</div>
                    <div style={styles.readonlyValue}>{selectedStudent.status ?? '—'}</div>
                  </div>

                  <div style={styles.readonlyField}>
                    <div style={styles.readonlyLabel}>Date of birth</div>
                    <div style={styles.readonlyValue}>
                      {selectedStudent.dob ? String(selectedStudent.dob).slice(0, 10) : '—'}
                    </div>
                  </div>
                </div>

                <div style={styles.grid2}>
                  <div style={styles.readonlyField}>
                    <div style={styles.readonlyLabel}>Phone</div>
                    <div style={styles.readonlyValue}>{selectedStudent.phone ?? '—'}</div>
                  </div>

                  <div style={styles.readonlyField}>
                    <div style={styles.readonlyLabel}>Address</div>
                    <div style={styles.readonlyValue}>{selectedStudent.address ?? '—'}</div>
                  </div>
                </div>

                <div style={{ marginTop: 10, textAlign: 'center' }}>
                  <Link href="/dashboard" style={{ ...styles.muted, textDecoration: 'none' }}>
                    Back to main dashboard
                  </Link>
                </div>
              </div>
            </>
          )}
        </section>

        <footer style={styles.footer}>© {new Date().getFullYear()} AG Martial Arts</footer>
      </div>
    </main>
  );
}

/* =========================
   STYLES (same family as your login/dashboard)
========================= */

const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: '100vh',
    position: 'relative',
    overflow: 'hidden',
    fontFamily:
      'ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, "Apple Color Emoji", "Segoe UI Emoji"',
    color: '#111827',
  },
  bg: {
    position: 'absolute',
    inset: 0,
    backgroundImage: 'linear-gradient(135deg, #0b0f19 0%, #111827 40%, #1f2937 100%)',
    backgroundSize: 'cover',
    backgroundPosition: 'center',
    transform: 'scale(1.02)',
  },
  overlay: {
    position: 'absolute',
    inset: 0,
    background:
      'radial-gradient(1200px circle at 20% 10%, rgba(220, 38, 38, 0.25), transparent 50%), rgba(0,0,0,0.45)',
  },
  container: {
    position: 'relative',
    zIndex: 1,
    minHeight: '100vh',
    display: 'grid',
    alignContent: 'start',
    justifyItems: 'center',
    padding: '28px 18px 40px',
    gap: 14,
  },
  headerRow: {
    width: '100%',
    maxWidth: 860,
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  backAnchor: {
    textDecoration: 'none',
    color: 'rgba(255,255,255,0.9)',
    fontWeight: 700,
    fontSize: 13,
    opacity: 0.9,
  },
  brandRow: {
    width: '100%',
    maxWidth: 860,
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    color: 'white',
    marginTop: 6,
  },
  brandTitle: {
    fontSize: 18,
    fontWeight: 800,
    lineHeight: 1.1,
  },
  brandSub: {
    fontSize: 13,
    opacity: 0.85,
    marginTop: 2,
  },
  card: {
    width: '100%',
    maxWidth: 860,
    background: 'rgba(255,255,255,0.92)',
    borderRadius: 18,
    padding: 22,
    border: '1px solid rgba(255,255,255,0.55)',
    boxShadow: '0 25px 70px rgba(0,0,0,0.35)',
    backdropFilter: 'blur(8px)',
  },
  cardTopRow: {
    display: 'flex',
    justifyContent: 'space-between',
    gap: 12,
    alignItems: 'flex-start',
  },
  h1: {
    margin: 0,
    fontSize: 24,
    fontWeight: 900,
    color: '#111827',
  },
  p: {
    margin: '8px 0 0 0',
    fontSize: 14,
    color: '#374151',
  },
  badge: {
    padding: '8px 12px',
    borderRadius: 999,
    background: 'rgba(17,24,39,0.08)',
    border: '1px solid rgba(17,24,39,0.1)',
    fontSize: 12,
    fontWeight: 900,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  divider: {
    height: 1,
    background: '#e5e7eb',
    margin: '16px 0',
  },
  innerCard: {
    border: '1px solid #e5e7eb',
    borderRadius: 16,
    padding: 16,
    background: 'white',
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: 900,
    letterSpacing: 0.3,
    marginBottom: 10,
  },
  subTitle: {
    fontSize: 13,
    fontWeight: 900,
    marginTop: 2,
  },
  muted: {
    fontSize: 13,
    color: '#6b7280',
  },
  label: {
    display: 'grid',
    gap: 6,
    fontSize: 13,
    fontWeight: 800,
    color: '#111827',
  },
  select: {
    width: '100%',
    padding: '11px 12px',
    borderRadius: 12,
    border: '1px solid #d1d5db',
    outline: 'none',
    fontSize: 14,
    background: 'white',
  },
  primaryBtn: {
    border: 'none',
    borderRadius: 999,
    padding: '12px 14px',
    fontSize: 14,
    fontWeight: 900,
    cursor: 'pointer',
    color: 'white',
    background: 'linear-gradient(135deg, #ef4444 0%, #b91c1c 100%)',
    boxShadow: '0 12px 30px rgba(185, 28, 28, 0.25)',
    justifySelf: 'start',
  },
  secondaryBtn: {
    borderRadius: 999,
    padding: '12px 14px',
    fontSize: 14,
    fontWeight: 900,
    cursor: 'pointer',
    color: '#111827',
    background: 'white',
    border: '1px solid #d1d5db',
  },
  ghostBtn: {
    borderRadius: 999,
    padding: '10px 12px',
    fontSize: 13,
    fontWeight: 900,
    cursor: 'pointer',
    color: 'rgba(255,255,255,0.9)',
    background: 'rgba(255,255,255,0.08)',
    border: '1px solid rgba(255,255,255,0.18)',
  },
  listRowBtn: {
    width: '100%',
    textAlign: 'left',
    borderRadius: 12,
    border: '1px solid #e5e7eb',
    background: 'white',
    padding: 12,
    cursor: 'pointer',
  },
  pill: {
    fontSize: 12,
    fontWeight: 900,
    padding: '6px 10px',
    borderRadius: 999,
    background: 'rgba(17,24,39,0.06)',
    border: '1px solid rgba(17,24,39,0.12)',
    color: '#111827',
    height: 28,
    display: 'inline-flex',
    alignItems: 'center',
  },
  alertError: {
    marginTop: 12,
    padding: 12,
    borderRadius: 14,
    border: '1px solid rgba(185, 28, 28, 0.25)',
    background: 'rgba(185, 28, 28, 0.08)',
    color: '#7f1d1d',
    fontSize: 13,
    fontWeight: 800,
  },
  alertOk: {
    marginTop: 12,
    padding: 12,
    borderRadius: 14,
    border: '1px solid rgba(16, 185, 129, 0.25)',
    background: 'rgba(16, 185, 129, 0.08)',
    color: '#065f46',
    fontSize: 13,
    fontWeight: 800,
  },
  grid2: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: 10,
    marginTop: 10,
  },
  readonlyField: {
    border: '1px solid #e5e7eb',
    borderRadius: 14,
    padding: 12,
    background: 'rgba(17,24,39,0.02)',
  },
  readonlyLabel: {
    fontSize: 12,
    fontWeight: 900,
    color: '#6b7280',
    marginBottom: 6,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  readonlyValue: {
    fontSize: 14,
    fontWeight: 900,
    color: '#111827',
    wordBreak: 'break-word',
  },
  footer: {
    width: '100%',
    maxWidth: 860,
    textAlign: 'center',
    fontSize: 12,
    color: 'rgba(255,255,255,0.8)',
    marginTop: 8,
  },
  loadingWrap: {
    minHeight: '100vh',
    display: 'grid',
    placeItems: 'center',
    fontFamily: 'ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial',
    background: '#0b0f19',
    color: 'white',
  },
  loadingCard: {
    padding: 18,
    borderRadius: 12,
    border: '1px solid rgba(255,255,255,0.15)',
    background: 'rgba(255,255,255,0.06)',
  },
};