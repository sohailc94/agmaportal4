'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '../lib/supabaseClient';

type Area = { id: string; name: string };
type ClassRow = { id: string; name: string; franchise_id: string };

export default function SignupPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  const [areas, setAreas] = useState<Area[]>([]);
  const [classes, setClasses] = useState<ClassRow[]>([]);

  // auth
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // student
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [dob, setDob] = useState('');

  // parent/guardian
  const [isParent, setIsParent] = useState<'yes' | 'no'>('no');
  const [parentName, setParentName] = useState('');
  const [parentRelationship, setParentRelationship] = useState('');
  const [parentEmail, setParentEmail] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [parentAddress, setParentAddress] = useState('');

  // enrolment
  const [areaId, setAreaId] = useState('');
  const [classId, setClassId] = useState('');

  // avatar (required) — we'll store the compressed file here
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarInfo, setAvatarInfo] = useState<string>('');

  const filteredClasses = useMemo(
    () => classes.filter(c => c.franchise_id === areaId),
    [classes, areaId]
  );

  useEffect(() => {
    (async () => {
      setMsg('');
      setLoading(true);

      // If already logged in, you might want to redirect to dashboard.
      // But you said you want people coming here after login sometimes,
      // so we won't force redirect. We’ll just load data.
      const { data: frData, error: frErr } = await supabase
        .from('franchises')
        .select('id, name')
        .order('name');

      if (frErr) {
        setMsg(frErr.message);
        setLoading(false);
        return;
      }

      const { data: clData, error: clErr } = await supabase
        .from('classes')
        .select('id, name, franchise_id')
        .eq('is_active', true)
        .order('name');

      if (clErr) {
        setMsg(clErr.message);
        setLoading(false);
        return;
      }

      setAreas((frData || []) as Area[]);
      setClasses((clData || []) as ClassRow[]);
      setLoading(false);
    })();
  }, []);

  // ---------- Image compression helpers ----------
  function humanSize(bytes: number) {
    if (bytes < 1024) return `${bytes} B`;
    const kb = bytes / 1024;
    if (kb < 1024) return `${kb.toFixed(1)} KB`;
    const mb = kb / 1024;
    return `${mb.toFixed(2)} MB`;
  }

  async function compressImage(
    file: File,
    opts?: { maxDim?: number; quality?: number; output?: 'image/jpeg' | 'image/webp' }
  ): Promise<File> {
    const maxDim = opts?.maxDim ?? 512; // good for avatars
    const quality = opts?.quality ?? 0.72;
    const output = opts?.output ?? 'image/jpeg';

    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Could not read file'));
      reader.readAsDataURL(file);
    });

    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('Could not load image'));
      i.src = dataUrl;
    });

    let { width, height } = img;

    // scale down (keep aspect)
    const scale = Math.min(1, maxDim / Math.max(width, height));
    width = Math.round(width * scale);
    height = Math.round(height * scale);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas not supported');

    // Draw
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        b => (b ? resolve(b) : reject(new Error('Image compression failed'))),
        output,
        quality
      );
    });

    const ext = output === 'image/webp' ? 'webp' : 'jpg';
    const outName = `avatar.${ext}`;

    return new File([blob], outName, { type: output });
  }

  async function onAvatarPicked(file: File | null) {
    setMsg('');
    setAvatarFile(null);
    setAvatarInfo('');

    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setMsg('Please upload an image file.');
      return;
    }

    // Optional: block truly massive uploads
    if (file.size > 12 * 1024 * 1024) {
      setMsg('That image is too large. Please choose one under 12MB.');
      return;
    }

    try {
      // Compress to something like ~50–250KB usually (depends on original)
      const compressed = await compressImage(file, {
        maxDim: 512,
        quality: 0.72,
        output: 'image/jpeg',
      });

      setAvatarFile(compressed);
      setAvatarInfo(`Selected: ${humanSize(file.size)} → ${humanSize(compressed.size)} (compressed)`);
    } catch (e: any) {
      setMsg(e?.message || 'Could not process image.');
    }
  }

  // ---------- Submit ----------
  async function submit() {
    setMsg('');

    // basic validation
    if (!email || !password) return setMsg('Please enter email + password.');
    if (!firstName || !lastName) return setMsg('Please enter first + last name.');
    if (!areaId || !classId) return setMsg('Please choose an area and a class.');
    if (!avatarFile) return setMsg('Please upload a profile picture.');

    if (isParent === 'yes') {
      if (!parentName.trim()) return setMsg('Parent/guardian name is required.');
      if (!parentRelationship.trim()) return setMsg('Relationship is required.');
      if (!parentEmail.trim()) return setMsg('Parent/guardian email is required.');
      if (!parentPhone.trim()) return setMsg('Parent/guardian phone is required.');
      if (!parentAddress.trim()) return setMsg('Parent/guardian address is required.');
    }

    setSaving(true);

    // 1) Create auth user
    const { data: signUp, error: signUpErr } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: `${firstName} ${lastName}`.trim() },
      },
    });

    if (signUpErr) {
      setSaving(false);
      return setMsg(signUpErr.message);
    }

    const user = signUp.user;
    if (!user) {
      setSaving(false);
      return setMsg('Sign up succeeded but no user returned. Try logging in.');
    }

    // 2) Upload avatar to Storage: avatars/<uid>/avatar.jpg
    const path = `${user.id}/avatar.jpg`;

    const { error: upErr } = await supabase.storage
      .from('avatars')
      .upload(path, avatarFile, { upsert: true, contentType: avatarFile.type });

    if (upErr) {
      setSaving(false);
      return setMsg(`Avatar upload error: ${upErr.message}`);
    }

    // store path (not full URL) — rendered via signed url later
    const avatar_url = path;

    // 3) Upsert profile as student
    const { error: profErr } = await supabase.from('profiles').upsert(
      {
        id: user.id,
        role: 'student',
        email,
        full_name: `${firstName} ${lastName}`.trim(),
        franchise_id: null,
        avatar_url,
      },
      { onConflict: 'id' }
    );

    if (profErr) {
      setSaving(false);
      return setMsg(`Profile error: ${profErr.message}`);
    }

    // 4) Create/Upsert student row
    const { error: studErr } = await supabase.from('students').upsert(
      {
        user_id: user.id,
        franchise_id: areaId,
        home_class_id: classId,
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        dob: dob || null,
        status: 'active',
    
        // Student contact fields (only if NOT parent registering)
        phone: isParent === 'no' ? (parentPhone?.trim() || null) : null,
        address: isParent === 'no' ? (parentAddress?.trim() || null) : null,
    
        // Guardian fields (only if parent registering)
        guardian_is_registering: isParent === 'yes',
        guardian_name: isParent === 'yes' ? parentName.trim() : null,
        guardian_relationship: isParent === 'yes' ? parentRelationship.trim() : null,
        guardian_email: isParent === 'yes' ? parentEmail.trim() : null,
        guardian_phone: isParent === 'yes' ? parentPhone.trim() : null,
        guardian_address: isParent === 'yes' ? parentAddress.trim() : null,
      },
      { onConflict: 'user_id' }
    );

    if (studErr) {
      setSaving(false);
      return setMsg(`Student error: ${studErr.message}`);
    }

    setSaving(false);
    window.location.href = '/dashboard';
  }

  // ---------- UI ----------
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
        <div style={styles.brandRow}>
          <div>
            <div style={styles.brandTitle}>AG Martial Arts</div>
            <div style={styles.brandSub}>Student Portal</div>
          </div>
        </div>

        <section style={styles.card}>
          <div style={styles.backLink}>
            <a href="https://agmartialarts.co.uk" style={styles.backAnchor}>
              ← Return to main site
            </a>
          </div>

          <h1 style={styles.h1}>Register as a New Student</h1>
          <p style={styles.p}>
            Create your portal login, add your details, and pick your class.
          </p>

          {msg && <p style={styles.error}>{msg}</p>}

          <div style={styles.form}>
            <div style={styles.sectionTitle}>Account</div>

            <label style={styles.label}>
              Email
              <input
                value={email}
                onChange={e => setEmail(e.target.value)}
                style={styles.input}
                placeholder="you@example.com"
                autoComplete="email"
              />
            </label>

            <label style={styles.label}>
              Password
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                style={styles.input}
                placeholder="Create a password"
                autoComplete="new-password"
              />
            </label>

            <div style={styles.hr} />

            <div style={styles.sectionTitle}>Student details</div>

            <div style={styles.twoCol}>
              <label style={styles.label}>
                First name
                <input
                  value={firstName}
                  onChange={e => setFirstName(e.target.value)}
                  style={styles.input}
                  placeholder="First name"
                />
              </label>

              <label style={styles.label}>
                Last name
                <input
                  value={lastName}
                  onChange={e => setLastName(e.target.value)}
                  style={styles.input}
                  placeholder="Last name"
                />
              </label>
            </div>

            <label style={styles.label}>
              Date of birth (optional)
              <input
                type="date"
                value={dob}
                onChange={e => setDob(e.target.value)}
                style={styles.input}
              />
            </label>

            <label style={styles.label}>
              Profile picture (required)
              <input
                type="file"
                accept="image/*"
                onChange={e => onAvatarPicked(e.target.files?.[0] || null)}
                style={styles.file}
              />
              {avatarInfo ? <div style={styles.smallNote}>{avatarInfo}</div> : null}
              <div style={styles.smallNote}>
                We automatically resize/compress this so uploads stay lightweight.
              </div>
            </label>

            <div style={styles.hr} />

            <div style={styles.sectionTitle}>Parent / Guardian</div>

            <label style={styles.label}>
              Are you the parent/guardian registering this student?
              <select
                value={isParent}
                onChange={e => setIsParent(e.target.value as 'yes' | 'no')}
                style={styles.select}
              >
                <option value="no">No</option>
                <option value="yes">Yes</option>
              </select>
            </label>

            {isParent === 'yes' && (
              <div style={styles.panel}>
                <label style={styles.label}>
                  Parent/guardian name (required)
                  <input
                    value={parentName}
                    onChange={e => setParentName(e.target.value)}
                    style={styles.input}
                  />
                </label>

                <label style={styles.label}>
                  Relationship (required)
                  <input
                    value={parentRelationship}
                    onChange={e => setParentRelationship(e.target.value)}
                    style={styles.input}
                    placeholder="e.g. Mum / Dad / Guardian"
                  />
                </label>

                <label style={styles.label}>
                  Parent/guardian email (required)
                  <input
                    value={parentEmail}
                    onChange={e => setParentEmail(e.target.value)}
                    style={styles.input}
                    autoComplete="email"
                  />
                </label>

                <label style={styles.label}>
                  Parent/guardian phone (required)
                  <input
                    value={parentPhone}
                    onChange={e => setParentPhone(e.target.value)}
                    style={styles.input}
                    placeholder="07..."
                  />
                </label>

                <label style={styles.label}>
                  Parent/guardian address (required)
                  <input
                    value={parentAddress}
                    onChange={e => setParentAddress(e.target.value)}
                    style={styles.input}
                    placeholder="Address"
                  />
                </label>

                <div style={styles.smallNote}>
                  (Next step: we’ll store these parent details in Supabase once the columns are added.)
                </div>
              </div>
            )}

            <div style={styles.hr} />

            <div style={styles.sectionTitle}>Choose class</div>

            <label style={styles.label}>
              Area
              <select
                value={areaId}
                onChange={e => {
                  setAreaId(e.target.value);
                  setClassId('');
                }}
                style={styles.select}
              >
                <option value="">Select…</option>
                {areas.map(a => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>

            <label style={styles.label}>
              Class
              <select
                value={classId}
                onChange={e => setClassId(e.target.value)}
                disabled={!areaId}
                style={{ ...styles.select, opacity: areaId ? 1 : 0.6 }}
              >
                <option value="">Select…</option>
                {filteredClasses.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>

            <button onClick={submit} disabled={saving} style={styles.primaryBtn}>
              {saving ? 'Submitting…' : 'Create account & register'}
            </button>

            <div style={styles.smallNote}>
              Already have an account? <Link href="/" style={styles.inlineLink}>Log in</Link>
            </div>
          </div>
        </section>

        <footer style={styles.footer}>© {new Date().getFullYear()} AG Martial Arts</footer>
      </div>
    </main>
  );
}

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
    backgroundImage:
      // You can swap this for a real image later:
      // "url('/agma-hero.jpg')",
      'linear-gradient(135deg, #0b0f19 0%, #111827 40%, #1f2937 100%)',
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
    alignContent: 'center',
    justifyItems: 'center',
    padding: '40px 18px',
    gap: 14,
  },
  brandRow: {
    width: '100%',
    maxWidth: 560,
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    color: 'white',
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
    maxWidth: 560,
    background: 'rgba(255,255,255,0.92)',
    borderRadius: 18,
    padding: 22,
    border: '1px solid rgba(255,255,255,0.55)',
    boxShadow: '0 25px 70px rgba(0,0,0,0.35)',
    backdropFilter: 'blur(8px)',
  },
  backLink: {
    width: '100%',
    marginBottom: 12,
    fontSize: 14,
  },
  backAnchor: {
    textDecoration: 'none',
    color: '#b7280f',
    fontWeight: 600,
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    opacity: 0.9,
  },
  h1: {
    margin: 0,
    fontSize: 24,
    fontWeight: 800,
    color: '#111827',
  },
  p: {
    margin: '8px 0 0 0',
    fontSize: 14,
    color: '#374151',
  },
  form: {
    marginTop: 16,
    display: 'grid',
    gap: 12,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: 900,
    color: '#111827',
    letterSpacing: 0.2,
    marginTop: 6,
  },
  label: {
    display: 'grid',
    gap: 6,
    fontSize: 13,
    fontWeight: 700,
    color: '#111827',
  },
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
  file: {
    fontSize: 14,
  },
  twoCol: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: 12,
  },
  panel: {
    display: 'grid',
    gap: 10,
    padding: 12,
    border: '1px solid #e5e7eb',
    borderRadius: 12,
    background: 'rgba(255,255,255,0.65)',
  },
  hr: {
    height: 1,
    background: '#e5e7eb',
    margin: '6px 0',
  },
  primaryBtn: {
    marginTop: 4,
    border: 'none',
    borderRadius: 999,
    padding: '12px 14px',
    fontSize: 14,
    fontWeight: 800,
    cursor: 'pointer',
    color: 'white',
    background: 'linear-gradient(135deg, #ef4444 0%, #b91c1c 100%)',
    boxShadow: '0 12px 30px rgba(185, 28, 28, 0.35)',
  },
  error: {
    margin: '12px 0 0 0',
    fontSize: 13,
    color: '#b91c1c',
    fontWeight: 800,
  },
  smallNote: {
    fontSize: 12,
    color: '#6b7280',
    marginTop: 4,
  },
  inlineLink: {
    color: '#b7280f',
    fontWeight: 800,
    textDecoration: 'none',
  },
  footer: {
    width: '100%',
    maxWidth: 560,
    textAlign: 'center',
    fontSize: 12,
    color: 'rgba(255,255,255,0.8)',
    marginTop: 8,
  },
  loadingWrap: {
    minHeight: '100vh',
    display: 'grid',
    placeItems: 'center',
    fontFamily:
      'ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial',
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