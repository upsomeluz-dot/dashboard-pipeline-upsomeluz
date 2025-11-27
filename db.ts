import { eq, and, gte } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import { InsertUser, users, apiCache, InsertApiCache, settings, InsertSetting } from "../drizzle/schema";
import { ENV } from './_core/env';

let _db: ReturnType<typeof drizzle> | null = null;

// Lazily create the drizzle instance so local tooling can run without a DB.
export async function getDb() {
  console.log('[getDb] Called. _db exists:', !!_db, 'DATABASE_URL exists:', !!process.env.DATABASE_URL);
  if (!_db && process.env.DATABASE_URL) {
    try {
      console.log('[getDb] Attempting to connect to:', process.env.DATABASE_URL);
      const connection = await mysql.createConnection(process.env.DATABASE_URL);
      _db = drizzle(connection);
      console.log('[Database] ✅ Connected to MySQL successfully!');
    } catch (error) {
      console.error("[Database] ❌ Failed to connect:", error);
      _db = null;
    }
  }
  if (!_db) {
    console.log('[getDb] Returning null - no database connection');
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();
  if (!db) {
    throw new Error("Database not available");
  }

  const existingUser = await db
    .select()
    .from(users)
    .where(eq(users.openId, user.openId))
    .limit(1);

  if (existingUser.length > 0) {
    await db
      .update(users)
      .set({
        name: user.name,
        email: user.email,
        avatarUrl: user.avatarUrl,
      })
      .where(eq(users.openId, user.openId));
  } else {
    await db.insert(users).values(user);
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    return null;
  }

  const result = await db
    .select()
    .from(users)
    .where(eq(users.openId, openId))
    .limit(1);

  return result[0] || null;
}

// API Cache functions
export async function getCachedApiResponse(endpoint: string, params: string): Promise<any | null> {
  const db = await getDb();
  if (!db) {
    return null;
  }

  const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);

  const result = await db
    .select()
    .from(apiCache)
    .where(
      and(
        eq(apiCache.endpoint, endpoint),
        eq(apiCache.params, params),
        gte(apiCache.createdAt, fiveMinutesAgo)
      )
    )
    .limit(1);

  if (result.length > 0) {
    return JSON.parse(result[0].response);
  }

  return null;
}

export async function setCachedApiResponse(endpoint: string, params: string, response: any): Promise<void> {
  const db = await getDb();
  if (!db) {
    return;
  }

  const values: InsertApiCache = {
    endpoint,
    params,
    response: JSON.stringify(response),
    createdAt: new Date(),
  };

  await db.insert(apiCache).values(values);

  // Clean up old cache entries (older than 1 hour)
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  await db.delete(apiCache).where(
    and(
      eq(apiCache.endpoint, endpoint),
      eq(apiCache.params, params)
    )
  );
}

// Settings functions
export async function getSetting(key: string): Promise<string | null> {
  const db = await getDb();
  if (!db) {
    console.log('[getSetting] Database not available!');
    return null;
  }

  try {
    const result = await db
      .select()
      .from(settings)
      .where(eq(settings.key, key))
      .limit(1);

    if (result.length > 0) {
      console.log('[getSetting] Found:', key);
      return result[0].value;
    }

    console.log('[getSetting] Not found:', key);
    return null;
  } catch (error) {
    console.error('[getSetting] Error:', key, error);
    return null;
  }
}

export async function setSetting(key: string, value: string): Promise<void> {
  const db = await getDb();
  if (!db) {
    console.log('[setSetting] Database not available!');
    throw new Error("Database not available");
  }

  const values: InsertSetting = {
    key,
    value,
  };

  try {
    await db
      .insert(settings)
      .values(values)
      .onDuplicateKeyUpdate({
        set: { value },
      });
    console.log('[setSetting] Successfully saved:', key);
  } catch (error) {
    console.error('[setSetting] Error saving:', key, error);
    throw error;
  }
}

// Get API credentials from database
export async function getApiCredentials() {
  console.log('[getApiCredentials] Fetching credentials from database...');
  const accessKey = await getSetting('gestaoclick_access_key');
  const secretKey = await getSetting('gestaoclick_secret_key');
  const apiUrl = await getSetting('gestaoclick_api_url');

  console.log('[getApiCredentials] AccessKey:', accessKey ? '***' : 'null');
  console.log('[getApiCredentials] SecretKey:', secretKey ? '***' : 'null');
  console.log('[getApiCredentials] ApiUrl:', apiUrl);

  if (!accessKey || !secretKey) {
    console.log('[getApiCredentials] Credentials not found!');
    return null;
  }

  console.log('[getApiCredentials] Credentials found!');
  return {
    accessKey,
    secretKey,
    apiUrl: apiUrl || ENV.gestaoClickApiUrl || 'https://api.beteltecnologia.com',
  };
}

// Set API credentials in database
export async function setApiCredentials(accessKey: string, secretKey: string, apiUrl?: string) {
  await setSetting('gestaoclick_access_key', accessKey);
  await setSetting('gestaoclick_secret_key', secretKey);
  if (apiUrl) {
    await setSetting('gestaoclick_api_url', apiUrl);
  }
}
