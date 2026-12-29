import type { Context } from 'hono';
import { getSignedCookie, setSignedCookie } from 'hono/cookie';
import type { Env, Variables } from '../env';
import { isReviewMode } from './config';
import { verificationUnavailable, verifyTurnstile } from './turnstile';

type C = Context<{ Bindings: Env; Variables: Variables }>;
const soft = {
  detail: 'DETAIL_SOFT',
  unlock: 'UNLOCK_SOFT',
  submit: 'SUBMIT_SOFT',
  event: 'EVENT_SOFT',
} as const;
type Scope = keyof typeof soft;
const hard = {
  list: 'LIST_HARD',
  detail: 'DETAIL_HARD',
  unlock: 'UNLOCK_HARD',
  submit: 'SUBMIT_HARD',
  event: 'EVENT_HARD',
  file: 'FILE_HARD',
  verify: 'VERIFY_HARD',
} as const;
type Operation = keyof typeof hard;

function mode(env: Env) {
  const value = env.PROTECTION_MODE?.trim().toLowerCase();
  return value === 'off' || value === 'observe' ? value : 'enforce';
}

function lifetime(env: Env, scope: Scope | 'periodic'): number {
  const periodic = scope === 'periodic';
  if (periodic && isReviewMode(env)) return 0;
  const raw = periodic ? env.TURNSTILE_INTERVAL : env.TURNSTILE_GRACE_PERIOD;
  const seconds = Number(raw);
  if (raw?.trim() && Number.isInteger(seconds) && seconds >= (periodic ? 0 : 1) && seconds <= 604800) {
    return seconds;
  }
  return periodic ? 1800 : 60;
}

// 服务端核验签名、登录会话、用途和时间，不能靠修改 Cookie 延长有效期。
async function grant(c: C, scope: Scope | 'periodic') {
  const maxAge = lifetime(c.env, scope);
  if (!maxAge) return;
  const value = `${c.get('sessionId')}:${scope}:${Date.now()}`;
  await setSignedCookie(c, `mijie_${scope}`, value, c.env.JWT_SECRET, {
    httpOnly: true,
    secure: new URL(c.req.url).protocol === 'https:',
    sameSite: 'Strict',
    path: '/api',
    maxAge,
  });
}

async function recent(c: C, scope: Scope | 'periodic') {
  const seconds = lifetime(c.env, scope);
  if (!seconds) return true;
  const value = await getSignedCookie(c, c.env.JWT_SECRET, `mijie_${scope}`);
  if (!value) return false;
  const [session, purpose, issued] = value.split(':');
  const age = Date.now() - Number(issued);
  return session === c.get('sessionId') && purpose === scope && age >= 0 && age < seconds * 1000;
}

export async function verifiedLogin(c: C) {
  if (c.env.TURNSTILE_SECRET && mode(c.env) !== 'off') await grant(c, 'periodic');
}

function cooldown(c: C, op: Operation) {
  // binding 不返回剩余时间，按完整窗口给出保守的重试时间。
  const seconds = op === 'event' || op === 'file' ? 10 : 60;
  c.header('Cache-Control', 'no-store');
  c.header('Retry-After', String(seconds));
  return c.json({ error: `操作过于频繁，请在 ${seconds} 秒后重试`, retryAfter: seconds }, 429);
}

/** 在访问权限检查后、任何业务写入和插件执行前调用。各 binding 独立，按账号跨题累计。 */
export async function guard(c: C, op: Exclude<Operation, 'verify'>, captcha = true): Promise<Response | null> {
  const policy = mode(c.env);
  if (policy === 'off') return null;
  const key = c.get('username');
  if (!(await c.env[hard[op]].limit({ key })).success) {
    console.info({ protection: policy, op, reason: 'hard' });
    return policy === 'observe' ? null : cooldown(c, op);
  }
  if (op === 'list' || op === 'file' || !captcha) return null;

  const { TURNSTILE_SECRET: secret, TURNSTILE_KEY: sitekey } = c.env;
  // 允许只在 observe 下无密钥地采集软阈值命中情况。
  if (policy === 'enforce' && (!secret || !sitekey)) {
    return secret || sitekey ? verificationUnavailable(c) : null;
  }
  const over = !(await c.env[soft[op]].limit({ key })).success;
  if (over && !(await recent(c, op))) {
    console.info({ protection: policy, op, reason: 'soft' });
  } else if (secret && sitekey && !(await recent(c, 'periodic'))) {
    console.info({ protection: policy, op, reason: 'periodic' });
  } else {
    return null;
  }
  if (policy === 'observe') return null;
  c.header('Cache-Control', 'no-store');
  return c.json({
    action: 'challenge',
    executed: false,
    scope: op,
    sitekey,
    cData: c.get('sessionId'),
    error: '请完成人机验证后继续',
  }, 403);
}

/** 单独兑换验证结果，不接收或执行任何游戏操作。 */
export async function verifyGame(c: C) {
  c.header('Cache-Control', 'no-store');
  if (mode(c.env) !== 'enforce' || (!c.env.TURNSTILE_SECRET && !c.env.TURNSTILE_KEY)) {
    return c.text('Not Found', 404);
  }
  if (!(await c.env.VERIFY_HARD.limit({ key: c.get('username') })).success) return cooldown(c, 'verify');
  const body = await c.req.json<{ scope?: unknown; token?: unknown }>().catch(() => null);
  const scope = body?.scope;
  if (typeof scope !== 'string' || !Object.hasOwn(soft, scope)) {
    return c.json({ error: '无效的验证操作' }, 400);
  }
  const error = await verifyTurnstile(c, body?.token, `game_${scope}`, c.get('sessionId'));
  if (error) return error;
  await grant(c, 'periodic');
  await grant(c, scope as Scope);
  return c.json({ verified: true });
}
