import type { RealtimeHub } from './durable/realtime';

export interface Env {
  DB: D1Database;
  REALTIME_HUB: DurableObjectNamespace<RealtimeHub>;
  TIMEZONE?: string;
  /** 回顾模式开关（"true"/"1" 开启；缺省关闭），见 README「回顾模式」 */
  REVIEW_MODE?: string;
  JWT_SECRET: string;
  TURNSTILE_KEY?: string;
  TURNSTILE_SECRET?: string;
  GLOT_IO_API_KEY?: string;
  PROTECTION_MODE?: string;
  TURNSTILE_INTERVAL?: string;
  TURNSTILE_GRACE_PERIOD?: string;
  LIST_HARD: RateLimit;
  DETAIL_HARD: RateLimit;
  DETAIL_SOFT: RateLimit;
  UNLOCK_HARD: RateLimit;
  UNLOCK_SOFT: RateLimit;
  SUBMIT_HARD: RateLimit;
  SUBMIT_SOFT: RateLimit;
  EVENT_HARD: RateLimit;
  EVENT_SOFT: RateLimit;
  FILE_HARD: RateLimit;
  VERIFY_HARD: RateLimit;
  /** 大二进制题目附件（可选；未配置时 /api/file 仅服务打包内文本资产） */
  R2_BUCKET?: R2Bucket;
}

export interface Variables {
  username: string;
  admin: number;
  sessionId: string;
}
