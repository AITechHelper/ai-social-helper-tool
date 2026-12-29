import { neon } from "@neondatabase/serverless";
import { EMPTY_BRAIN, cleanBrain, type Brain } from "./brain";
import { cleanSettings, type Platform, type Settings } from "./plan";

let _sql: ReturnType<typeof neon> | null = null;
let ready: Promise<void> | null = null;

function run(strings: TemplateStringsArray, ...values: any[]): Promise<any[]> {
  if (!_sql) _sql = neon(process.env.DATABASE_URL!);
  return (_sql as any)(strings, ...values);
}

/** The manager's tables make themselves the first time they're needed. */
async function makeTables() {
  await run`CREATE TABLE IF NOT EXISTS managers (
    user_id TEXT NOT NULL,
    profile_id TEXT NOT NULL,
    brain JSONB NOT NULL DEFAULT '{}',
    settings JSONB NOT NULL DEFAULT '{}',
    reads INTEGER NOT NULL DEFAULT 0,
    reads_day DATE NOT NULL DEFAULT CURRENT_DATE,
    planning_since TIMESTAMPTZ,
    checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, profile_id)
  )`;
  await run`CREATE TABLE IF NOT EXISTS managed_posts (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    profile_id TEXT NOT NULL,
    scheduled_for TIMESTAMPTZ NOT NULL,
    status TEXT NOT NULL DEFAULT 'planned',
    topic TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT '',
    service TEXT NOT NULL DEFAULT '',
    why TEXT NOT NULL DEFAULT '',
    photo_id TEXT NOT NULL DEFAULT '',
    headline TEXT NOT NULL DEFAULT '',
    clean_photo TEXT,
    claims JSONB NOT NULL DEFAULT '[]',
    saved_post_id TEXT,
    error TEXT NOT NULL DEFAULT '',
    tries INTEGER NOT NULL DEFAULT 0,
    told BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`;
  await run`CREATE INDEX IF NOT EXISTS idx_managed_posts_user ON managed_posts(user_id, profile_id, scheduled_for)`;
  await run`CREATE INDEX IF NOT EXISTS idx_managed_posts_status ON managed_posts(status, scheduled_for)`;
}

async function sql(strings: TemplateStringsArray, ...values: any[]): Promise<any[]> {
  // Two servers starting at once can both try to make them: the second try finds them made.
  ready ??= makeTables().catch(makeTables).catch((err) => { ready = null; throw err; });
  await ready;
  return run(strings, ...values);
}

/* ------------------------------ The manager ------------------------------ */

export type Manager = { userId: string; profileId: string; brain: Brain; settings: Settings };
const toManager = (r: any): Manager => ({ userId: r.userId, profileId: r.profileId, brain: cleanBrain(r.brain), settings: cleanSettings(r.settings) });

export async function getManager(userId: string, profileId: string): Promise<Manager> {
  const rows = await sql`
    SELECT user_id AS "userId", profile_id AS "profileId", brain, settings
    FROM managers WHERE user_id = ${userId} AND profile_id = ${profileId}
  `;
  return rows[0] ? toManager(rows[0]) : { userId, profileId, brain: EMPTY_BRAIN, settings: cleanSettings({}) };
}

export async function saveManager(userId: string, profileId: string, change: { brain?: unknown; settings?: unknown }): Promise<Manager> {
  const brain = change.brain === undefined ? null : JSON.stringify(cleanBrain(change.brain));
  const settings = change.settings === undefined ? null : JSON.stringify(cleanSettings(change.settings));
  const rows = await sql`
    INSERT INTO managers (user_id, profile_id, brain, settings)
    VALUES (${userId}, ${profileId}, COALESCE(${brain}::jsonb, '{}'), COALESCE(${settings}::jsonb, '{}'))
    ON CONFLICT (user_id, profile_id) DO UPDATE SET
      brain = COALESCE(${brain}::jsonb, managers.brain),
      settings = COALESCE(${settings}::jsonb, managers.settings)
    RETURNING user_id AS "userId", profile_id AS "profileId", brain, settings
  `;
  return toManager(rows[0]);
}

/** Counts one website reading. False once today's are used up. */
export async function countRead(userId: string, profileId: string, max = 10): Promise<boolean> {
  const rows = await sql`
    INSERT INTO managers (user_id, profile_id, reads) VALUES (${userId}, ${profileId}, 1)
    ON CONFLICT (user_id, profile_id) DO UPDATE SET
      reads = CASE WHEN managers.reads_day = CURRENT_DATE THEN managers.reads + 1 ELSE 1 END,
      reads_day = CURRENT_DATE
    RETURNING reads
  `;
  return rows[0].reads <= max;
}

/** Only one planning at a time per business, or a double tap would plan the week twice. */
export async function startPlanning(userId: string, profileId: string): Promise<boolean> {
  const rows = await sql`
    UPDATE managers SET planning_since = NOW()
    WHERE user_id = ${userId} AND profile_id = ${profileId}
      AND (planning_since IS NULL OR planning_since < NOW() - INTERVAL '3 minutes')
    RETURNING 1
  `;
  return rows.length > 0;
}
export async function endPlanning(userId: string, profileId: string): Promise<void> {
  await sql`UPDATE managers SET planning_since = NULL WHERE user_id = ${userId} AND profile_id = ${profileId}`;
}

/** Managers that are switched on, longest unchecked first. */
export async function managersToCheck(limit: number): Promise<Manager[]> {
  const rows = await sql`
    UPDATE managers SET checked_at = NOW()
    WHERE (user_id, profile_id) IN (
      SELECT user_id, profile_id FROM managers WHERE (settings->>'on')::boolean ORDER BY checked_at LIMIT ${limit}
    )
    RETURNING user_id AS "userId", profile_id AS "profileId", brain, settings
  `;
  return rows.map(toManager);
}

/* ------------------------------ Its posts ------------------------------ */

export type Status = "planned" | "making" | "ready" | "approved" | "publishing" | "posted" | "skipped" | "failed";
export type ManagedPost = {
  id: string; userId: string; profileId: string; scheduledFor: Date; status: Status;
  topic: string; kind: string; service: string; why: string; photoId: string;
  headline: string; claims: string[]; savedPostId: string | null; error: string; tries: number;
};

/** What the screen shows: the coming posts, and the last week's. */
export async function listPosts(userId: string, profileId: string): Promise<(ManagedPost & { caption: string; hashtags: string })[]> {
  return (await sql`
    SELECT m.id, m.scheduled_for AS "scheduledFor", m.status, m.topic, m.kind, m.service, m.why,
      m.photo_id AS "photoId", m.headline, m.claims, m.saved_post_id AS "savedPostId", m.error, m.tries,
      COALESCE(s.caption, '') AS caption, COALESCE(s.hashtags, '') AS hashtags
    FROM managed_posts m LEFT JOIN saved_posts s ON s.id = m.saved_post_id AND s.user_id = m.user_id
    WHERE m.user_id = ${userId} AND m.profile_id = ${profileId}
      AND m.scheduled_for > NOW() - INTERVAL '8 days'
      AND (s.id IS NOT NULL OR m.status NOT IN ('ready', 'approved'))
    ORDER BY m.scheduled_for
  `) as any[];
}

/** Recent topics and services, newest first, so nothing is repeated. */
export async function recentTopics(userId: string, profileId: string): Promise<{ topic: string; service: string; photoId: string }[]> {
  return (await sql`
    SELECT topic, service, photo_id AS "photoId" FROM managed_posts
    WHERE user_id = ${userId} AND profile_id = ${profileId}
    ORDER BY scheduled_for DESC LIMIT 40
  `) as any[];
}

export async function takenTimes(userId: string, profileId: string): Promise<Date[]> {
  const rows = await sql`
    SELECT scheduled_for AS at FROM managed_posts
    WHERE user_id = ${userId} AND profile_id = ${profileId} AND scheduled_for > NOW() - INTERVAL '1 day'
  `;
  return rows.map((r) => new Date(r.at));
}

export async function addPlanned(p: Pick<ManagedPost, "userId" | "profileId" | "scheduledFor" | "topic" | "kind" | "service" | "why" | "photoId">): Promise<string> {
  const id = crypto.randomUUID();
  await sql`
    INSERT INTO managed_posts (id, user_id, profile_id, scheduled_for, topic, kind, service, why, photo_id)
    VALUES (${id}, ${p.userId}, ${p.profileId}, ${p.scheduledFor.toISOString()}, ${p.topic}, ${p.kind}, ${p.service}, ${p.why}, ${p.photoId})
  `;
  return id;
}

export async function getManagedPost(userId: string, id: string): Promise<(ManagedPost & { cleanPhoto: string | null }) | null> {
  const rows = await sql`
    SELECT id, user_id AS "userId", profile_id AS "profileId", scheduled_for AS "scheduledFor", status, topic, kind, service, why,
      photo_id AS "photoId", headline, clean_photo AS "cleanPhoto", claims, saved_post_id AS "savedPostId", error, tries
    FROM managed_posts WHERE id = ${id} AND user_id = ${userId}
  `;
  return (rows[0] as any) ?? null;
}

/** Moves a post on, only if it is still where we think it is. This is what stops double posts. */
export async function move(id: string, from: Status[], to: Status, error = ""): Promise<boolean> {
  const rows = await sql`
    UPDATE managed_posts SET status = ${to}, error = ${error}, updated_at = NOW(),
      tries = CASE WHEN ${to} = 'making' THEN tries + 1 ELSE tries END,
      clean_photo = CASE WHEN ${to} = 'posted' THEN NULL ELSE clean_photo END
    WHERE id = ${id} AND status = ANY(${from})
    RETURNING 1
  `;
  return rows.length > 0;
}

export async function finishMaking(id: string, o: { status: "ready" | "approved"; headline: string; cleanPhoto: string; claims: string[]; savedPostId: string }): Promise<void> {
  await sql`
    UPDATE managed_posts SET status = ${o.status}, headline = ${o.headline}, clean_photo = ${o.cleanPhoto || null},
      claims = ${JSON.stringify(o.claims)}::jsonb, saved_post_id = ${o.savedPostId}, error = '', updated_at = NOW()
    WHERE id = ${id} AND status = 'making'
  `;
}

export async function setHeadline(id: string, headline: string, claims: string[]): Promise<void> {
  await sql`UPDATE managed_posts SET headline = ${headline}, claims = ${JSON.stringify(claims)}::jsonb, updated_at = NOW() WHERE id = ${id}`;
}

export async function setTime(id: string, at: Date): Promise<void> {
  await sql`UPDATE managed_posts SET scheduled_for = ${at.toISOString()} WHERE id = ${id}`;
}

/** Gives a slot a different topic. */
export async function retopic(id: string, p: Pick<ManagedPost, "topic" | "kind" | "service" | "why" | "photoId">): Promise<void> {
  await sql`
    UPDATE managed_posts SET topic = ${p.topic}, kind = ${p.kind}, service = ${p.service}, why = ${p.why}, photo_id = ${p.photoId},
      status = 'planned', tries = 0, error = '', claims = '[]', headline = '', clean_photo = NULL, saved_post_id = NULL, updated_at = NOW()
    WHERE id = ${id} AND status IN ('ready', 'approved', 'failed', 'planned')
  `;
}

export async function duePosts(limit: number): Promise<{ id: string; userId: string }[]> {
  return (await sql`
    SELECT id, user_id AS "userId" FROM managed_posts
    WHERE status = 'approved' AND scheduled_for <= NOW() ORDER BY scheduled_for LIMIT ${limit}
  `) as any[];
}

export async function postsToMake(limit: number): Promise<{ id: string; userId: string }[]> {
  return (await sql`
    SELECT p.id, p.user_id AS "userId" FROM managed_posts p
    JOIN managers m ON m.user_id = p.user_id AND m.profile_id = p.profile_id
    WHERE p.status = 'planned' AND p.scheduled_for > NOW() AND (m.settings->>'on')::boolean
    ORDER BY p.updated_at LIMIT ${limit}
  `) as any[];
}

/** Puts right whatever a crash or a missed week left behind. */
export async function tidyUp(): Promise<void> {
  await sql`UPDATE managed_posts SET status = CASE WHEN tries >= 3 THEN 'failed' ELSE 'planned' END,
      error = 'This post couldn''t be made.', updated_at = NOW()
    WHERE status = 'making' AND updated_at < NOW() - INTERVAL '10 minutes'`;
  // It may have gone out before things stopped, so a person has to look.
  await sql`UPDATE managed_posts SET status = 'failed', error = 'This stopped partway. Check your page before posting it again.', updated_at = NOW()
    WHERE status = 'publishing' AND updated_at < NOW() - INTERVAL '10 minutes'`;
  await sql`UPDATE managed_posts SET status = 'skipped', error = 'Its day passed without an OK.', updated_at = NOW()
    WHERE status IN ('ready', 'planned') AND scheduled_for < NOW() - INTERVAL '2 days'`;
}

/** People whose new posts are all made and waiting. Each batch is told once. */
export async function peopleToTell(): Promise<{ userId: string; count: number }[]> {
  const rows = await sql`
    WITH waiting AS (
      UPDATE managed_posts SET told = TRUE
      WHERE status = 'ready' AND NOT told AND scheduled_for > NOW()
        AND user_id NOT IN (SELECT user_id FROM managed_posts WHERE status = 'making')
      RETURNING user_id
    )
    SELECT user_id AS "userId", COUNT(*)::int AS count FROM waiting GROUP BY user_id
  `;
  return rows as any[];
}

export async function countWaiting(userId: string, profileId: string): Promise<number> {
  const rows = await sql`
    SELECT COUNT(*)::int AS n FROM managed_posts
    WHERE user_id = ${userId} AND profile_id = ${profileId} AND status = 'ready' AND scheduled_for > NOW() - INTERVAL '2 days'
  `;
  return rows[0].n;
}

/** Up to `limit` library photos this account hasn't used in a managed post. */
export async function unusedPhotos(userId: string, limit: number): Promise<{ id: string; name: string | null; imageBase64: string }[]> {
  return (await sql`
    SELECT id, name, image_base64 AS "imageBase64" FROM media_assets a
    WHERE user_id = ${userId} AND image_base64 IS NOT NULL AND COALESCE(asset_type, 'image') = 'image'
      AND NOT EXISTS (SELECT 1 FROM managed_posts m WHERE m.user_id = a.user_id AND m.photo_id = a.id)
    ORDER BY created_at DESC LIMIT ${limit}
  `) as any[];
}

export async function forgetManagers(userId: string, profileId?: string): Promise<void> {
  await sql`DELETE FROM managed_posts WHERE user_id = ${userId} AND (${profileId ?? null}::text IS NULL OR profile_id = ${profileId ?? null})`;
  await sql`DELETE FROM managers WHERE user_id = ${userId} AND (${profileId ?? null}::text IS NULL OR profile_id = ${profileId ?? null})`;
}
