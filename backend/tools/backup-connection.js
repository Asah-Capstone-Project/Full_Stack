// libpq does not expand a connection URI supplied through PGDATABASE.
// Split the URI into explicit libpq variables, keeping credentials off argv.
export function backupConnectionEnv(connectionString, inherited = process.env) {
  let url;
  try {
    url = new URL(connectionString);
  } catch {
    throw new Error('Format DATABASE_URL staging tidak valid.');
  }
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname || url.pathname.length < 2)
    throw new Error('DATABASE_URL staging harus memiliki host dan nama database PostgreSQL.');
  const options = {
    sslmode: 'PGSSLMODE',
    channel_binding: 'PGCHANNELBINDING',
    sslrootcert: 'PGSSLROOTCERT',
  };
  // Inherited PGHOSTADDR/PGSERVICE must not redirect this staging backup.
  const env = Object.fromEntries(Object.entries(inherited).filter(([key]) => !key.startsWith('PG')));
  try {
    Object.assign(env, {
      PGHOST: url.hostname.replace(/^\[|\]$/g, ''),
      PGPORT: url.port || '5432',
      PGDATABASE: decodeURIComponent(url.pathname.slice(1)),
      PGUSER: decodeURIComponent(url.username),
      PGPASSWORD: decodeURIComponent(url.password),
      PGCONNECT_TIMEOUT: '15',
      PGSSLMODE: 'verify-full',
    });
  } catch {
    throw new Error('Encoding DATABASE_URL staging tidak valid.');
  }
  for (const [key, value] of url.searchParams) {
    if (!Object.hasOwn(options, key))
      throw new Error('DATABASE_URL memiliki opsi yang belum didukung skrip backup.');
    env[options[key]] = value;
  }
  return env;
}
