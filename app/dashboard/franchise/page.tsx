'use client';

import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';

type Profile = {
  id: string;
  role: string | null;
  franchise_id: string | null;
  email: string | null;
  full_name: string | null;
};

type Franchise = { id: string; name: string };

type ClassRow = {
  id: string;
  name: string | null;
  day_of_week: number | null;
  start_time: string | null;
  end_time: string | null;
  location: string | null;
  is_active: boolean | null;
  primary_instructor_id: string | null;
};

type InstructorRow = {
  id: string;
  full_name: string | null;
  email: string | null;
};

type StudentRow = {
  id: string;
  user_id: string | null;
  franchise_id: string | null;
  home_class_id: string | null;
  first_name: string | null;
  last_name: string | null;
};

type StudentDisplay = {
  id: string; // students.id
  user_id: string; // profiles.id
  name: string;
  email: string;
  home_class_id: string | null;
};

export default function FranchiseOwnerPage() {
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      setError('');
      setLoading(true);

      const { data: auth, error: aErr } = await supabase.auth.getUser();
      if (aErr) {
        setError(aErr.message);
        setLoading(false);
        return;
      }

      const user = auth.user;
      if (!user) {
        window.location.href = '/';
        return;
      }

      const { data, error: pErr } = await supabase
        .from('profiles')
        .select('id, role, franchise_id, email, full_name')
        .eq('id', user.id)
        .single();

      if (pErr) {
        setError(pErr.message);
        setLoading(false);
        return;
      }

      const p = data as Profile;

      if (p.role !== 'franchise_owner') {
        window.location.href = '/dashboard';
        return;
      }

      setProfile(p);
      setLoading(false);
    })();
  }, []);

  async function signOut() {
    await supabase.auth.signOut();
    window.location.href = '/';
  }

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
        <div style={styles.headerRow}>
          <a href="https://agmartialarts.co.uk" style={styles.backAnchor}>
            ← Return to main site
          </a>

          <button onClick={signOut} style={styles.ghostBtn}>
            Sign out
          </button>
        </div>

        <div style={styles.brandRow}>
          <div>
            <div style={styles.brandTitle}>AG Martial Arts</div>
            <div style={styles.brandSub}>Franchise Owner Portal</div>
          </div>
        </div>

        <section style={styles.card}>
          <div style={styles.cardTopRow}>
            <div>
              <h1 style={styles.h1}>Franchise Owner Dashboard</h1>
              <p style={styles.p}>
                Signed in as <b>{profile?.email ?? '—'}</b>
              </p>
            </div>

            <div style={styles.badge}>{profile?.role ?? '—'}</div>
          </div>

          {error ? (
            <div style={styles.alertError}>
              <b>Something went wrong:</b> {error}
            </div>
          ) : (
            <>
              <div style={styles.divider} />
              {profile ? <FranchiseOwnerView profile={profile} /> : null}
            </>
          )}
        </section>

        <footer style={styles.footer}>© {new Date().getFullYear()} AG Martial Arts</footer>
      </div>
    </main>
  );
}

/* =========================
   VIEW
========================= */

function FranchiseOwnerView({ profile }: { profile: Profile }) {
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const [franchise, setFranchise] = useState<Franchise | null>(null);
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [instructors, setInstructors] = useState<InstructorRow[]>([]);
  const [students, setStudents] = useState<StudentDisplay[]>([]);

  // Search students (top 5)
  const [studentQuery, setStudentQuery] = useState('');

  // Modal: create class
  const [showCreateModal, setShowCreateModal] = useState(false);

  // Modal: add instructor
  const [showAddInstructorModal, setShowAddInstructorModal] = useState(false);
  const [instructorSearch, setInstructorSearch] = useState('');
  const [savingInstructorId, setSavingInstructorId] = useState<string>('');

  // Create class form
  const [name, setName] = useState('');
  const [dayOfWeek, setDayOfWeek] = useState<number>(1);
  const [startTime, setStartTime] = useState('17:00');
  const [endTime, setEndTime] = useState('17:30');
  const [location, setLocation] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [primaryInstructorId, setPrimaryInstructorId] = useState<string>('');

  // Inline edit class
  const [editingId, setEditingId] = useState<string>('');
  const [edit, setEdit] = useState<{
    name: string;
    day_of_week: number;
    start_time: string;
    end_time: string;
    location: string;
    is_active: boolean;
    primary_instructor_id: string;
  } | null>(null);

  const franchiseId = profile.franchise_id;

  const instructorMap = useMemo(() => {
    const m = new Map<string, InstructorRow>();
    for (const i of instructors) m.set(i.id, i);
    return m;
  }, [instructors]);

  function instructorLabel(id: string | null) {
    if (!id) return '—';
    const i = instructorMap.get(id);
    return i ? (i.full_name || i.email || i.id) : 'Unknown';
  }

  function dayLabel(d: number | null) {
    const map: Record<number, string> = { 1: 'Mon', 2: 'Tue', 3: 'Wed', 4: 'Thu', 5: 'Fri', 6: 'Sat', 7: 'Sun' };
    return d ? map[d] ?? String(d) : '—';
  }

  const classCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of students) {
      if (!s.home_class_id) continue;
      m.set(s.home_class_id, (m.get(s.home_class_id) || 0) + 1);
    }
    return m;
  }, [students]);

  const totalStudents = students.length;

  const top5SearchResults = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    if (!q) return [];

    const matches = students.filter(s => {
      const hay = `${s.name} ${s.email}`.toLowerCase();
      return hay.includes(q);
    });

    matches.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'en', { sensitivity: 'base' }));
    return matches.slice(0, 5);
  }, [students, studentQuery]);

  const activeInstructors = useMemo(() => {
    const list = [...instructors];
    list.sort((a, b) => (a.full_name || a.email || '').localeCompare(b.full_name || b.email || '', 'en', { sensitivity: 'base' }));
    return list;
  }, [instructors]);

  // Candidates to add as instructor = anyone in this franchise NOT already instructor (by profile.id)
  const instructorCandidates = useMemo(() => {
    const q = instructorSearch.trim().toLowerCase();
    const existing = new Set(instructors.map(i => i.id));

    const pool = students
      .filter(s => !existing.has(s.user_id))
      .map(s => ({
        user_id: s.user_id,
        name: s.name,
        email: s.email,
      }));

    const filtered = q
      ? pool.filter(p => `${p.name} ${p.email}`.toLowerCase().includes(q))
      : pool;

    filtered.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'en', { sensitivity: 'base' }));
    return filtered.slice(0, 5);
  }, [students, instructors, instructorSearch]);

  async function load() {
    setError('');
    setMsg('');
    setLoading(true);

    if (!franchiseId) {
      setError('Your profile has no franchise_id set.');
      setLoading(false);
      return;
    }

    // Franchise
    const { data: fr, error: frErr } = await supabase
      .from('franchises')
      .select('id, name')
      .eq('id', franchiseId)
      .single();

    if (frErr) {
      setError(frErr.message);
      setLoading(false);
      return;
    }

    // Instructors (role-based)
    const { data: ins, error: insErr } = await supabase
      .from('profiles')
      .select('id, full_name, email')
      .eq('role', 'instructor')
      .eq('franchise_id', franchiseId)
      .order('full_name');

    if (insErr) {
      setError(insErr.message);
      setLoading(false);
      return;
    }

    // Classes
    const { data: cl, error: clErr } = await supabase
      .from('classes')
      .select('id, name, day_of_week, start_time, end_time, location, is_active, primary_instructor_id')
      .eq('franchise_id', franchiseId)
      .order('day_of_week', { ascending: true })
      .order('start_time', { ascending: true });

    if (clErr) {
      setError(clErr.message);
      setLoading(false);
      return;
    }

    // Students
    const { data: st, error: stErr } = await supabase
      .from('students')
      .select('id, user_id, franchise_id, home_class_id, first_name, last_name')
      .eq('franchise_id', franchiseId)
      .order('last_name', { ascending: true });

    if (stErr) {
      setError(stErr.message);
      setLoading(false);
      return;
    }

    // Profiles for those students (email/full_name)
    const userIds = (st || []).map(x => x.user_id).filter(Boolean) as string[];
    const profilesById = new Map<string, { email: string; full_name: string }>();

    if (userIds.length) {
      const { data: sp, error: spErr } = await supabase
        .from('profiles')
        .select('id, email, full_name')
        .in('id', userIds);

      if (!spErr && sp) {
        for (const p of sp as any[]) {
          profilesById.set(p.id, { email: p.email ?? '', full_name: p.full_name ?? '' });
        }
      }
    }

    const display: StudentDisplay[] = (st || [])
      .filter((s: StudentRow) => Boolean(s.user_id))
      .map((s: StudentRow) => {
        const prof = s.user_id ? profilesById.get(s.user_id) : undefined;
        const fallbackName = `${s.first_name ?? ''} ${s.last_name ?? ''}`.trim();
        const name = (prof?.full_name?.trim() || fallbackName || '—').trim();
        const email = (prof?.email || '').trim();

        return {
          id: s.id,
          user_id: s.user_id as string,
          name,
          email,
          home_class_id: s.home_class_id ?? null,
        };
      });

    setFranchise(fr as Franchise);
    setInstructors((ins || []) as InstructorRow[]);
    setClasses((cl || []) as ClassRow[]);
    setStudents(display);
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.id]);

  async function createClass() {
    setMsg('');
    setError('');

    if (!franchiseId) return;

    const cleanName = name.trim();
    if (!cleanName) return setMsg('Enter a class name.');
    if (!primaryInstructorId) return setMsg('Select a primary instructor.');

    const payload = {
      franchise_id: franchiseId,
      name: cleanName,
      day_of_week: dayOfWeek,
      start_time: startTime,
      end_time: endTime,
      location: location.trim() || null,
      is_active: isActive,
      primary_instructor_id: primaryInstructorId,
    };

    const { error: iErr } = await supabase.from('classes').insert(payload);
    if (iErr) return setError(iErr.message);

    setMsg('Class created ✅');
    setShowCreateModal(false);

    setName('');
    setLocation('');
    setPrimaryInstructorId('');
    setDayOfWeek(1);
    setStartTime('17:00');
    setEndTime('17:30');
    setIsActive(true);

    await load();
  }

  function startEdit(c: ClassRow) {
    setEditingId(c.id);
    setEdit({
      name: c.name ?? '',
      day_of_week: c.day_of_week ?? 1,
      start_time: String(c.start_time ?? '17:00').slice(0, 5),
      end_time: String(c.end_time ?? '17:30').slice(0, 5),
      location: c.location ?? '',
      is_active: Boolean(c.is_active ?? true),
      primary_instructor_id: c.primary_instructor_id ?? '',
    });
  }

  function cancelEdit() {
    setEditingId('');
    setEdit(null);
    setMsg('');
    setError('');
  }

  async function saveEdit() {
    setMsg('');
    setError('');

    if (!editingId || !edit) return;
    if (!edit.name.trim()) return setMsg('Class name required.');
    if (!edit.primary_instructor_id) return setMsg('Primary instructor required.');

    const { error: uErr } = await supabase
      .from('classes')
      .update({
        name: edit.name.trim(),
        day_of_week: edit.day_of_week,
        start_time: edit.start_time,
        end_time: edit.end_time,
        location: edit.location.trim() || null,
        is_active: edit.is_active,
        primary_instructor_id: edit.primary_instructor_id,
      })
      .eq('id', editingId);

    if (uErr) return setError(uErr.message);

    setMsg('Class updated ✅');
    cancelEdit();
    await load();
  }

  async function addInstructor(userId: string) {
    setMsg('');
    setError('');
    if (!franchiseId) return;

    setSavingInstructorId(userId);

    const { error: upErr } = await supabase
      .from('profiles')
      .update({
        role: 'instructor',
        franchise_id: franchiseId,
      })
      .eq('id', userId);

    setSavingInstructorId('');

    if (upErr) return setError(upErr.message);

    setMsg('Instructor added ✅');
    setInstructorSearch('');
    setShowAddInstructorModal(false);
    await load();
  }

  async function removeInstructor(instructorUserId: string) {
    setMsg('');
    setError('');
    if (!franchiseId) return;

    const { error: upErr } = await supabase
      .from('profiles')
      .update({
        role: 'student',
        franchise_id: franchiseId,
      })
      .eq('id', instructorUserId);

    if (upErr) return setError(upErr.message);

    setMsg('Instructor removed ✅');
    await load();
  }

  if (loading) return <div style={styles.innerCard}>Loading franchise dashboard…</div>;
  if (error) return <div style={styles.alertError}>Error: {error}</div>;

  return (
    <div style={styles.innerCard}>
      <div style={styles.sectionTitle}>Your Franchise</div>

      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div style={styles.muted}>
          Area: <b style={{ color: '#111827' }}>{franchise?.name}</b>
        </div>

        <div style={styles.muted}>
          Total students: <b style={{ color: '#111827' }}>{totalStudents}</b>
        </div>
      </div>

      {msg ? <div style={msg.includes('✅') ? styles.alertOk : styles.alertError}>{msg}</div> : null}

      <div style={styles.divider} />

      {/* SEARCH */}
      <div style={styles.subTitle}>Search students</div>
      <div style={{ display: 'grid', gap: 10 }}>
        <input
          value={studentQuery}
          onChange={e => setStudentQuery(e.target.value)}
          placeholder="Search by name or email…"
          style={styles.input}
        />

        {studentQuery.trim() ? (
          top5SearchResults.length ? (
            <div style={styles.studentList}>
              {top5SearchResults.map(s => (
                <div key={s.id} style={styles.studentRow}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 900, overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.name}</div>
                    <div style={styles.muted}>{s.email || '—'}</div>
                  </div>

                  <div style={styles.studentPill}>
                    {s.home_class_id ? classes.find(c => c.id === s.home_class_id)?.name || 'Class' : 'No class'}
                  </div>
                </div>
              ))}
              <div style={styles.muted}>Showing top 5 (alphabetical). Refine your search for more.</div>
            </div>
          ) : (
            <div style={styles.muted}>No students match that search.</div>
          )
        ) : (
          <div style={styles.muted}>Type to search. We’ll show the top 5 results.</div>
        )}
      </div>

      <div style={styles.divider} />

      {/* ACTIVE INSTRUCTORS */}
      <div style={styles.subTitleRow}>
        <div style={styles.subTitle} style={{ marginBottom: 0 }}>
          Active instructors
        </div>
        <button onClick={() => setShowAddInstructorModal(true)} style={styles.secondaryBtn}>
          + Add instructor
        </button>
      </div>

      <div style={styles.instructorBox}>
        {activeInstructors.length === 0 ? (
          <div style={styles.muted}>No instructors found.</div>
        ) : (
          activeInstructors.map(i => (
            <div key={i.id} style={styles.instructorRow}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 900, overflow: 'hidden', textOverflow: 'ellipsis' }}>{i.full_name || '—'}</div>
                <div style={styles.muted}>{i.email || i.id}</div>
              </div>

              <button onClick={() => removeInstructor(i.id)} style={styles.smallDangerBtn}>
                Remove
              </button>
            </div>
          ))
        )}
      </div>

      {/* ADD INSTRUCTOR MODAL */}
      {showAddInstructorModal ? (
        <div style={styles.modalOverlay} onClick={() => setShowAddInstructorModal(false)}>
          <div style={styles.modalCard} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center' }}>
              <div style={{ fontWeight: 950, fontSize: 16 }}>Add instructor</div>
              <button onClick={() => setShowAddInstructorModal(false)} style={styles.smallEditBtn}>
                Close
              </button>
            </div>

            <div style={styles.divider} />

            <input
              value={instructorSearch}
              onChange={e => setInstructorSearch(e.target.value)}
              placeholder="Search by name or email…"
              style={styles.input}
              autoFocus
            />

            <div style={{ marginTop: 12 }}>
              {instructorCandidates.length === 0 ? (
                <div style={styles.muted}>
                  {instructorSearch.trim()
                    ? 'No matches. Try a different search.'
                    : 'Type to search. We’ll show the top 5 results (alphabetical).'}
                </div>
              ) : (
                <div style={styles.studentList}>
                  {instructorCandidates.map(p => (
                    <div key={p.user_id} style={styles.studentRow}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 900, overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</div>
                        <div style={styles.muted}>{p.email || '—'}</div>
                      </div>

                      <button
                        onClick={() => addInstructor(p.user_id)}
                        style={styles.primaryBtnSmall}
                        disabled={savingInstructorId === p.user_id}
                      >
                        {savingInstructorId === p.user_id ? 'Adding…' : 'Add'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}

      <div style={styles.divider} />

      {/* CLASSES */}
      <div style={styles.subTitleRow}>
        <div style={{ ...styles.subTitle, marginBottom: 0 }}>Classes</div>
        <button onClick={() => setShowCreateModal(true)} style={styles.primaryBtn}>
          + Create class
        </button>
      </div>

      {classes.length === 0 ? <div style={styles.muted}>No classes yet.</div> : null}

      <div style={{ display: 'grid' }}>
        {classes.map(c => {
          const isEditing = editingId === c.id && edit;
          const count = classCounts.get(c.id) || 0;

          return (
            <div key={c.id} style={styles.classRowCard}>
              {!isEditing ? (
                <div style={styles.rowTop}>
                  <div style={{ minWidth: 0 }}>
                    <div style={styles.rowTitle}>
                      {c.name || '—'}{' '}
                      <span style={styles.muted}>
                        — {dayLabel(c.day_of_week)} {String(c.start_time ?? '').slice(0, 5)}–{String(c.end_time ?? '').slice(0, 5)}
                      </span>
                    </div>
                    <div style={styles.muted}>
                      {c.location || 'No location'} · {c.is_active ? 'Active' : 'Inactive'} · Primary:{' '}
                      <b style={{ color: '#111827' }}>{instructorLabel(c.primary_instructor_id)}</b>
                      {' · '}
                      Students: <b style={{ color: '#111827' }}>{count}</b>
                    </div>
                  </div>

                  <button onClick={() => startEdit(c)} style={styles.smallEditBtn}>
                    Edit
                  </button>
                </div>
              ) : (
                <div style={{ display: 'grid', gap: 10 }}>
                  <div style={styles.subTitle}>Edit class</div>

                  <label style={styles.label}>
                    Name
                    <input value={edit!.name} onChange={e => setEdit({ ...edit!, name: e.target.value })} style={styles.input} />
                  </label>

                  <label style={styles.label}>
                    Day of week
                    <select
                      value={edit!.day_of_week}
                      onChange={e => setEdit({ ...edit!, day_of_week: Number(e.target.value) })}
                      style={styles.select}
                    >
                      <option value={1}>Monday</option>
                      <option value={2}>Tuesday</option>
                      <option value={3}>Wednesday</option>
                      <option value={4}>Thursday</option>
                      <option value={5}>Friday</option>
                      <option value={6}>Saturday</option>
                      <option value={7}>Sunday</option>
                    </select>
                  </label>

                  <div style={styles.grid2}>
                    <label style={styles.label}>
                      Start time
                      <input
                        type="time"
                        value={edit!.start_time}
                        onChange={e => setEdit({ ...edit!, start_time: e.target.value })}
                        style={styles.input}
                      />
                    </label>

                    <label style={styles.label}>
                      End time
                      <input
                        type="time"
                        value={edit!.end_time}
                        onChange={e => setEdit({ ...edit!, end_time: e.target.value })}
                        style={styles.input}
                      />
                    </label>
                  </div>

                  <label style={styles.label}>
                    Location
                    <input value={edit!.location} onChange={e => setEdit({ ...edit!, location: e.target.value })} style={styles.input} />
                  </label>

                  <label style={styles.label}>
                    Primary instructor
                    <select
                      value={edit!.primary_instructor_id}
                      onChange={e => setEdit({ ...edit!, primary_instructor_id: e.target.value })}
                      style={styles.select}
                    >
                      <option value="">Select…</option>
                      {instructors.map(i => (
                        <option key={i.id} value={i.id}>
                          {(i.full_name ? i.full_name : i.email) ?? i.id}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label style={{ ...styles.label, display: 'flex', alignItems: 'center', gap: 10 }}>
                    <input
                      type="checkbox"
                      checked={edit!.is_active}
                      onChange={e => setEdit({ ...edit!, is_active: e.target.checked })}
                    />
                    Active
                  </label>

                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    <button onClick={saveEdit} style={styles.primaryBtn}>
                      Save changes
                    </button>
                    <button onClick={cancelEdit} style={styles.secondaryBtn}>
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* CREATE CLASS MODAL */}
      {showCreateModal ? (
        <div style={styles.modalOverlay} onClick={() => setShowCreateModal(false)}>
          <div style={styles.modalCard} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center' }}>
              <div style={{ fontWeight: 950, fontSize: 16 }}>Create class</div>
              <button onClick={() => setShowCreateModal(false)} style={styles.smallEditBtn}>
                Close
              </button>
            </div>

            <div style={styles.divider} />

            <div style={{ display: 'grid', gap: 10 }}>
              <label style={styles.label}>
                Name
                <input value={name} onChange={e => setName(e.target.value)} style={styles.input} />
              </label>

              <label style={styles.label}>
                Day of week
                <select value={dayOfWeek} onChange={e => setDayOfWeek(Number(e.target.value))} style={styles.select}>
                  <option value={1}>Monday</option>
                  <option value={2}>Tuesday</option>
                  <option value={3}>Wednesday</option>
                  <option value={4}>Thursday</option>
                  <option value={5}>Friday</option>
                  <option value={6}>Saturday</option>
                  <option value={7}>Sunday</option>
                </select>
              </label>

              <div style={styles.grid2}>
                <label style={styles.label}>
                  Start time
                  <input type="time" value={startTime} onChange={e => setStartTime(e.target.value)} style={styles.input} />
                </label>

                <label style={styles.label}>
                  End time
                  <input type="time" value={endTime} onChange={e => setEndTime(e.target.value)} style={styles.input} />
                </label>
              </div>

              <label style={styles.label}>
                Location
                <input value={location} onChange={e => setLocation(e.target.value)} style={styles.input} />
              </label>

              <label style={styles.label}>
                Primary instructor
                <select value={primaryInstructorId} onChange={e => setPrimaryInstructorId(e.target.value)} style={styles.select}>
                  <option value="">Select…</option>
                  {instructors.map(i => (
                    <option key={i.id} value={i.id}>
                      {(i.full_name ? i.full_name : i.email) ?? i.id}
                    </option>
                  ))}
                </select>
              </label>

              <label style={{ ...styles.label, display: 'flex', alignItems: 'center', gap: 10 }}>
                <input type="checkbox" checked={isActive} onChange={e => setIsActive(e.target.checked)} />
                Active
              </label>

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button onClick={createClass} style={styles.primaryBtn}>
                  Create class
                </button>
                <button onClick={() => setShowCreateModal(false)} style={styles.secondaryBtn}>
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/* =========================
   STYLES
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
    padding: '28px 16px 40px',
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
  brandTitle: { fontSize: 18, fontWeight: 800, lineHeight: 1.1 },
  brandSub: { fontSize: 13, opacity: 0.85, marginTop: 2 },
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
  cardTopRow: { display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start' },
  h1: { margin: 0, fontSize: 24, fontWeight: 900, color: '#111827' },
  p: { margin: '8px 0 0 0', fontSize: 14, color: '#374151' },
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
  divider: { height: 1, background: '#e5e7eb', margin: '16px 0' },
  innerCard: { border: '1px solid #e5e7eb', borderRadius: 16, padding: 16, background: 'white' },
  sectionTitle: { fontSize: 14, fontWeight: 900, letterSpacing: 0.3, marginBottom: 10 },
  subTitle: { fontSize: 13, fontWeight: 900, marginBottom: 6 },
  muted: { fontSize: 13, color: '#6b7280' },

  subTitleRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'wrap',
    marginBottom: 10,
  },

  label: { display: 'grid', gap: 6, fontSize: 13, fontWeight: 800, color: '#111827' },
  input: {
    width: '100%',
    padding: '11px 12px',
    borderRadius: 12,
    border: '1px solid #d1d5db',
    outline: 'none',
    fontSize: 14,
    background: 'white',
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
  primaryBtnSmall: {
    border: 'none',
    borderRadius: 999,
    padding: '8px 12px',
    fontSize: 12,
    fontWeight: 900,
    cursor: 'pointer',
    color: 'white',
    background: 'linear-gradient(135deg, #ef4444 0%, #b91c1c 100%)',
    boxShadow: '0 10px 20px rgba(185, 28, 28, 0.18)',
    height: 34,
    flexShrink: 0,
  },
  secondaryBtn: {
    borderRadius: 999,
    padding: '10px 12px',
    fontSize: 13,
    fontWeight: 900,
    cursor: 'pointer',
    color: '#111827',
    background: 'white',
    border: '1px solid #d1d5db',
    height: 38,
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

  classRowCard: {
    border: '1px solid #eee',
    borderRadius: 14,
    padding: 14,
    background: 'white',
    marginTop: 10,
  },
  rowTop: {
    display: 'flex',
    justifyContent: 'space-between',
    gap: 12,
    alignItems: 'flex-start',
  },
  rowTitle: { fontWeight: 900, fontSize: 14 },

  smallEditBtn: {
    borderRadius: 999,
    padding: '8px 10px',
    fontSize: 12,
    fontWeight: 900,
    cursor: 'pointer',
    color: '#111827',
    background: 'white',
    border: '1px solid #d1d5db',
    height: 34,
    flexShrink: 0,
  },
  smallDangerBtn: {
    borderRadius: 999,
    padding: '8px 10px',
    fontSize: 12,
    fontWeight: 900,
    cursor: 'pointer',
    color: '#7f1d1d',
    background: 'rgba(185, 28, 28, 0.08)',
    border: '1px solid rgba(185, 28, 28, 0.25)',
    height: 34,
    flexShrink: 0,
  },

  grid2: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 },

  studentList: {
    border: '1px solid #eee',
    borderRadius: 14,
    padding: 12,
    background: 'white',
    display: 'grid',
    gap: 10,
  },
  studentRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    borderBottom: '1px solid #f2f2f2',
    paddingBottom: 10,
  },
  studentPill: {
    borderRadius: 999,
    padding: '6px 10px',
    fontSize: 12,
    fontWeight: 900,
    background: 'rgba(17,24,39,0.06)',
    border: '1px solid rgba(17,24,39,0.08)',
    whiteSpace: 'nowrap',
    maxWidth: 220,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },

  instructorBox: {
    border: '1px solid #eee',
    borderRadius: 14,
    padding: 12,
    background: 'white',
    display: 'grid',
    gap: 10,
  },
  instructorRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    borderBottom: '1px solid #f2f2f2',
    paddingBottom: 10,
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

  footer: { width: '100%', maxWidth: 860, textAlign: 'center', fontSize: 12, color: 'rgba(255,255,255,0.8)', marginTop: 8 },

  loadingWrap: {
    minHeight: '100vh',
    display: 'grid',
    placeItems: 'center',
    fontFamily: 'ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial',
    background: '#0b0f19',
    color: 'white',
  },
  loadingCard: { padding: 18, borderRadius: 12, border: '1px solid rgba(255,255,255,0.15)', background: 'rgba(255,255,255,0.06)' },

  modalOverlay: {
    position: 'fixed',
    inset: 0,
    background: 'rgba(0,0,0,0.55)',
    display: 'grid',
    placeItems: 'center',
    zIndex: 50,
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 560,
    background: 'white',
    borderRadius: 18,
    padding: 16,
    border: '1px solid #eee',
    boxShadow: '0 25px 70px rgba(0,0,0,0.35)',
  },
};