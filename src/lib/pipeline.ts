import type { RegisteredPlugin } from '../plugins/registry';

export interface AwardedItem {
  id: string;
  desc: string;
  /** 本次分数变化量（partial 条件为与上次部分分的差值，可为负） */
  points: number;
  partial?: boolean;
  /** partial 条件：更新后该条件当前累计获得的部分分 */
  earned?: number;
}

export interface PendingAward {
  id: string;
  desc: string;
  /** 非 partial：固定分值；partial：本次要写入的累计部分分（0 表示置为 0 分） */
  points: number;
  partial: boolean;
  /** partial：请求开始时已入账的部分分，用于计算差值 */
  previous?: number;
  /** partial：是否允许覆盖为更低的部分分 */
  force?: boolean;
}

function clampEarned(earned: number, full: number): number {
  const lo = Math.min(0, full);
  const hi = Math.max(0, full);
  return Math.min(hi, Math.max(lo, earned));
}

/**
 * ctx.award 原语：仅登记到 pending（请求结束统一落库）。
 * 非 partial：对已入账或已 pending 的条件幂等，已入账且 renotify 时登记 reAchieved。
 * partial：第二参为累计部分分，限制在 [min(0, points), max(0, points)]；
 * 默认只增不减，force 时允许覆盖（0 表示置为 0 分）。同一请求内多次调用按顺序合并。
 * 未定义的 id 视为插件 bug，抛错。
 */
export function createAward(
  plugin: RegisteredPlugin,
  alreadyAwarded: ReadonlyMap<string, number>,
  pending: PendingAward[],
  reAchieved: AwardedItem[]
): (id: string, earned?: number, opts?: { force?: boolean }) => void {
  const pushReAchieved = (cond: NonNullable<RegisteredPlugin['scores']>[number], earned?: number) => {
    if (cond.renotify !== true) return;
    if (reAchieved.some((r) => r.id === cond.id)) return;
    reAchieved.push({
      id: cond.id,
      desc: cond.desc,
      points: cond.points,
      ...(cond.partial ? { partial: true, earned: earned ?? 0 } : {}),
    });
  };

  return (id, earned, opts) => {
    const cond = plugin.scores?.find((s) => s.id === id);
    if (!cond) throw new Error(`插件 ${plugin.pid} 未定义得分条件「${id}」`);

    if (cond.partial !== true) {
      if (earned !== undefined || opts?.force === true) {
        throw new Error(`插件 ${plugin.pid} 得分条件「${id}」未声明 partial，不能传入部分分或 force`);
      }
      if (alreadyAwarded.has(id)) {
        if (!pending.some((p) => p.id === id)) pushReAchieved(cond);
        return;
      }
      if (pending.some((p) => p.id === id)) return;
      pending.push({ id, desc: cond.desc, points: cond.points, partial: false });
      return;
    }

    const raw = earned === undefined ? cond.points : earned;
    if (typeof raw !== 'number' || !Number.isFinite(raw)) {
      throw new Error(`插件 ${plugin.pid} 得分条件「${id}」的部分分必须是有限数字`);
    }
    const target = clampEarned(raw, cond.points);
    const force = opts?.force === true;
    const base = alreadyAwarded.get(id) ?? 0;
    const idx = pending.findIndex((p) => p.id === id && p.partial);
    const cur = idx >= 0 ? pending[idx] : undefined;
    const curTarget = cur ? cur.points : base;
    const stickyForce = force || cur?.force === true;

    // 默认只增不减：不高于当前目标的调用忽略；无待写入变化时按 renotify 提示
    if (!stickyForce && target <= curTarget) {
      if (!cur && base !== 0) pushReAchieved(cond, base);
      return;
    }

    // 最终目标回到已入账值：取消本请求中尚未落库的改动
    if (target === base) {
      if (cur) pending.splice(idx, 1);
      return;
    }

    const next: PendingAward = {
      id,
      desc: cond.desc,
      points: target,
      partial: true,
      previous: base,
      force: stickyForce,
    };
    if (cur) pending[idx] = next;
    else pending.push(next);
  };
}

export interface PersistInput {
  db: D1Database;
  username: string;
  plugin: RegisteredPlugin;
  isServer: boolean;
  /** 提交内容（checker 的 ans 或 server 的 {event, data}），原样 JSON 落 records */
  ans?: unknown;
  /** 本次是否判定通过（server 事件无判定时传 false，且 recordEvent 传 false） */
  passed: boolean;
  alreadyPassed: boolean;
  msg: string;
  content?: string;
  pendingAwards: PendingAward[];
  /** gameStorage 等伴随写 */
  extraStatements: D1PreparedStatement[];
  /** 是否写 records（mijie：提交总写；server 事件仅在产生判定时写） */
  recordEvent: boolean;
}

export interface PersistResult {
  /** 实际入账的得分（幂等过滤后） */
  awarded: AwardedItem[];
  gainedPoints: number;
  newlyPassed: boolean;
}

/**
 * 写入不变式（AGENTS.md 第 8 节）：
 * award 仅在实际写入 score_events 行时联动 problem_state/users；
 * 非 partial 使用 INSERT OR IGNORE 幂等；partial 记录当前累计部分分，默认条件更新仅允许升高；
 * 首次通关联动 passed_at、passed_count；题数或分数变化才更新 last_progress_at。
 */
export async function persistOutcome(input: PersistInput): Promise<PersistResult> {
  const now = Date.now();

  type ScoreWrite = {
    stmt: D1PreparedStatement;
    item: PendingAward;
  };
  const writes: ScoreWrite[] = [];
  for (const a of input.pendingAwards) {
    if (!a.partial) {
      writes.push({
        item: a,
        stmt: input.db
          .prepare(
            'INSERT OR IGNORE INTO score_events (username, pid, score_id, points, awarded_at) VALUES (?, ?, ?, ?, ?)'
          )
          .bind(input.username, input.plugin.pid, a.id, a.points, now),
      });
      continue;
    }
    if (a.points === 0) {
      // force 到 0：保留 score_events 行，分数置为 0
      writes.push({
        item: a,
        stmt: input.db
          .prepare(
            `UPDATE score_events SET points = 0, awarded_at = ?
             WHERE username = ? AND pid = ? AND score_id = ? AND points != 0`
          )
          .bind(now, input.username, input.plugin.pid, a.id),
      });
    } else if (a.force) {
      writes.push({
        item: a,
        stmt: input.db
          .prepare(
            `INSERT INTO score_events (username, pid, score_id, points, awarded_at)
             VALUES (?, ?, ?, ?, ?)
             ON CONFLICT(username, pid, score_id) DO UPDATE SET
               points = excluded.points,
               awarded_at = excluded.awarded_at
             WHERE excluded.points != score_events.points`
          )
          .bind(input.username, input.plugin.pid, a.id, a.points, now),
      });
    } else {
      writes.push({
        item: a,
        stmt: input.db
          .prepare(
            `INSERT INTO score_events (username, pid, score_id, points, awarded_at)
             VALUES (?, ?, ?, ?, ?)
             ON CONFLICT(username, pid, score_id) DO UPDATE SET
               points = excluded.points,
               awarded_at = excluded.awarded_at
             WHERE excluded.points > score_events.points`
          )
          .bind(input.username, input.plugin.pid, a.id, a.points, now),
      });
    }
  }

  let awarded: AwardedItem[] = [];
  if (writes.length) {
    const results = await input.db.batch(writes.map((w) => w.stmt));
    for (let i = 0; i < writes.length; i++) {
      if ((results[i].meta.changes ?? 0) <= 0) continue;
      const { item } = writes[i];
      if (!item.partial) {
        awarded.push({ id: item.id, desc: item.desc, points: item.points });
        continue;
      }
      const previous = item.previous ?? 0;
      const earned = item.points;
      const delta = earned - previous;
      if (delta === 0) continue;
      awarded.push({
        id: item.id,
        desc: item.desc,
        points: delta,
        partial: true,
        earned,
      });
    }
  }
  const gainedPoints = awarded.reduce((s, a) => s + a.points, 0);
  const newlyPassed = input.passed && !input.alreadyPassed;
  const progressChanged = gainedPoints !== 0 || newlyPassed;

  // 2. 汇总写（单 batch）
  const stmts: D1PreparedStatement[] = [...input.extraStatements];
  if (input.recordEvent) {
    stmts.push(
      input.db
        .prepare(
          'INSERT INTO records (username, pid, ans_json, server, passed, gained_points, msg, content, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )
        .bind(
          input.username,
          input.plugin.pid,
          input.ans === undefined ? null : JSON.stringify(input.ans),
          input.isServer ? 1 : 0,
          input.passed ? 1 : 0,
          gainedPoints,
          input.msg || null,
          input.content || null,
          now
        )
    );
  }
  if (progressChanged) {
    stmts.push(
      input.db
        .prepare(
          `INSERT INTO problem_state (username, pid, score, passed_at) VALUES (?, ?, ?, ?)
           ON CONFLICT(username, pid) DO UPDATE SET
             score = score + excluded.score,
             passed_at = CASE WHEN problem_state.passed_at IS NULL THEN excluded.passed_at ELSE problem_state.passed_at END`
        )
        .bind(input.username, input.plugin.pid, gainedPoints, newlyPassed ? now : null),
      input.db
        .prepare(
          'UPDATE users SET total_points = total_points + ?, passed_count = passed_count + ?, last_progress_at = ? WHERE username = ?'
        )
        .bind(gainedPoints, newlyPassed ? 1 : 0, now, input.username)
    );
  }
  if (stmts.length) await input.db.batch(stmts);
  return { awarded, gainedPoints, newlyPassed };
}
