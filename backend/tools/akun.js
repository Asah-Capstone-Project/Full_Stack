// Akun aplikasi tanpa peran: pemilik dan tim penguji punya hak akses yang sama.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function readAccount(env, prefix, label, required) {
  const name = env[`${prefix}_NAME`]?.trim();
  const email = env[`${prefix}_EMAIL`]?.trim().toLowerCase();
  const password = env[`${prefix}_PASSWORD`];
  if (!required && !name && !email && !password) return null;
  if (
    !email || !EMAIL.test(email) || email.length > 254 ||
    !password || password.length < 8 || Buffer.byteLength(password) > 72 ||
    !name || name.length > 120
  )
    throw new Error(`Isi ${prefix}_NAME, ${prefix}_EMAIL dan ${prefix}_PASSWORD (8-72 byte) untuk ${label}.`);
  return { name, email, password };
}

export function readSeedAccounts(env) {
  const owner = { ...readAccount(env, 'SEED_OWNER', 'akun pemilik', true), active: true };
  const team = readAccount(env, 'SEED_TEAM', 'akun tim penguji', false);
  if (team) {
    const active = (env.SEED_TEAM_ACTIVE ?? 'true').trim().toLowerCase();
    if (!['true', 'false'].includes(active)) throw new Error('SEED_TEAM_ACTIVE hanya boleh true atau false.');
    if (team.email === owner.email) throw new Error('Email tim penguji harus berbeda dari email pemilik.');
    team.active = active === 'true';
  }
  return { owner, team };
}

// Seed ulang menaikkan token_version sehingga sesi lama akun tersebut berakhir.
export async function upsertAccount(client, account, passwordHash) {
  return (
    await client.query(
      `INSERT INTO users(full_name,email,password_hash,is_active) VALUES($1,$2,$3,$4)
       ON CONFLICT (lower(btrim(email))) DO UPDATE SET full_name=EXCLUDED.full_name,password_hash=EXCLUDED.password_hash,
       is_active=EXCLUDED.is_active,token_version=users.token_version+1 RETURNING id`,
      [account.name, account.email, passwordHash, account.active],
    )
  ).rows[0].id;
}

// Akun tambahan dibuat terpisah dari seed agar akun pemilik dan tim tidak tersentuh.
export const EXTRA_ACCOUNTS = {
  asesor: { prefix: 'SEED_ASSESSOR', label: 'akun penguji asesor' },
  publik: { prefix: 'SEED_PUBLIC', label: 'akun demo publik' },
};
export function readExtraAccount(env, kind) {
  const spec = EXTRA_ACCOUNTS[kind];
  if (!spec) throw new Error(`Jenis akun hanya ${Object.keys(EXTRA_ACCOUNTS).join(' atau ')}.`);
  const account = readAccount(env, spec.prefix, spec.label, true);
  const others = ['SEED_OWNER', 'SEED_TEAM', ...Object.values(EXTRA_ACCOUNTS).map((x) => x.prefix)]
    .filter((prefix) => prefix !== spec.prefix);
  for (const prefix of others)
    if (env[`${prefix}_EMAIL`]?.trim().toLowerCase() === account.email)
      throw new Error(`Email ${spec.label} harus berbeda dari email akun lain.`);
  return account;
}

// Hanya menambah baris baru; email yang sudah ada tidak pernah diubah.
export async function insertNewAccount(client, account, passwordHash, active) {
  const row = (
    await client.query(
      `INSERT INTO users(full_name,email,password_hash,is_active) VALUES($1,$2,$3,$4)
       ON CONFLICT (lower(btrim(email))) DO NOTHING RETURNING id`,
      [account.name, account.email, passwordHash, active],
    )
  ).rows[0];
  if (!row) throw new Error('Email sudah terdaftar. Akun yang ada tidak diubah.');
  return row.id;
}
