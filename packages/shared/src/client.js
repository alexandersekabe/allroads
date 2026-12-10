// Auth + API client shared by the web and mobile apps (uses fetch only).
// storage: { get(key), set(key, value), remove(key) }, sync or async, so each platform brings its own persistence.
export function createClient({ baseUrl, storage, device = 'web' }) {
  const KEY = 'allroads.session';
  let session = null;
  const listeners = new Set();

  const notify = () => listeners.forEach((fn) => fn(session));
  const persist = async (s) => {
    session = s;
    if (s) await storage.set(KEY, JSON.stringify(s));
    else await storage.remove(KEY);
    notify();
  };

  const fail = (message, status) => Object.assign(new Error(message), { status });
  const read = (raw) => {
    try { return raw ? JSON.parse(raw) : null; } catch { return null; }
  };

  // Synchronous storages (browser localStorage) are available straight away.
  try {
    const first = storage.get(KEY);
    if (!first || typeof first.then !== 'function') session = read(first);
  } catch { /* fall through to load() */ }
  async function send(method, path, body, token) {
    try {
      return await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
          ...(body ? { 'Content-Type': 'application/json' } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw fail('Could not reach the MyRoad server.', 0);
    }
  }

  async function parse(res) {
    const type = res.headers.get('content-type') || '';
    const data = type.includes('json') ? await res.json().catch(() => ({})) : await res.text();
    if (!res.ok) throw fail(data?.error || `Request failed (${res.status})`, res.status);
    return data;
  }

  const post = async (path, body) => parse(await send('POST', path, body));

  // One refresh at a time: refresh tokens are single use, so parallel 401s must share the same call.
  let refreshing = null;
  function refresh() {
    if (!refreshing) {
      refreshing = (async () => {
        if (!session?.refreshToken) throw fail('Please log in again.', 401);
        const next = await post('/auth/refresh', { refreshToken: session.refreshToken });
        await persist({ ...session, ...next });
        return next.accessToken;
      })().finally(() => { refreshing = null; });
    }
    return refreshing;
  }

  const client = {
    getSession: () => session,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    // Load the stored session once at startup.
    async load() {
      session = read(await storage.get(KEY));
      notify();
      return session;
    },
    async login(email, password) {
      const s = await post('/auth/login', { email, password, device });
      await persist(s);
      return s;
    },
    async register(form) {
      const s = await post('/auth/register', { ...form, device });
      await persist(s);
      return s;
    },
    async logout() {
      const token = session?.refreshToken;
      await persist(null);
      if (token) post('/auth/logout', { refreshToken: token }).catch(() => {});
    },
    // Merge changes (e.g. a new photo) into the stored user so every screen updates.
    async updateUser(patch) {
      if (session) await persist({ ...session, user: { ...session.user, ...patch } });
    },
    // Raw authenticated request; refreshes the short-lived access token once on 401.
    async request(method, path, body) {
      const sent = session?.accessToken;
      let res = await send(method, path, body, sent);
      if (res.status === 401 && session) {
        try {
          const token = session.accessToken !== sent ? session.accessToken : await refresh();
          res = await send(method, path, body, token);
        } catch (e) {
          if (e.status === 0) throw e;
          await persist(null);
          throw fail('Session expired. Please log in again.', 401);
        }
      }
      return res;
    },
    // JSON for JSON responses, text otherwise (e.g. CSV). Throws an Error carrying .status.
    authed: async (method, path, body) => parse(await client.request(method, path, body)),
  };
  return client;
}
