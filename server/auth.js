import { createHmac, createHash, timingSafeEqual } from 'node:crypto';

const { APP_PASSWORD = '', SESSION_SECRET = '' } = process.env;
if (APP_PASSWORD.length < 12 || SESSION_SECRET.length < 32) {
  throw new Error('APP_PASSWORD needs 12+ characters and SESSION_SECRET 32+');
}
const sign = (s) => createHmac('sha256', SESSION_SECRET).update(`${s}.${APP_PASSWORD}`).digest('hex');
const same = (a, b) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());

export function loggedIn(req) {
  const [expires, sig] = (/(?:^|; )sid=([^;]+)/.exec(req.headers.cookie ?? '')?.[1] ?? '').split('.');
  return Boolean(sig) && Number(expires) > Date.now() && same(sig, sign(expires));
}

export async function login(req, res) {
  if (!same(String(req.body?.pwd ?? ''), APP_PASSWORD)) {
    await new Promise((r) => setTimeout(r, 1000));
    return res.status(401).json({ message: 'Invalid login credentials' });
  }
  const expires = String(Date.now() + 12 * 3600e3);
  const opts = { path: '/', sameSite: 'lax', secure: Boolean(process.env.VERCEL), maxAge: 12 * 3600e3 };
  res.cookie('sid', `${expires}.${sign(expires)}`, { ...opts, httpOnly: true });
  res.cookie('user_id', 'Administrator', opts);
  res.cookie('full_name', 'Administrator', opts);
  res.cookie('system_user', 'yes', opts);
  res.json({ message: 'Logged In', home_page: '/desk/vehicle' });
}
