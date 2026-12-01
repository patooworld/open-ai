import { Redis } from '@upstash/redis'
import { createClient, RedisClientType } from 'redis'

export type RedisConfig = {
  useLocalRedis: boolean
  upstashRedisRestUrl?: string
  upstashRedisRestToken?: string
  localRedisUrl?: string
}

export const redisConfig: RedisConfig = {
  useLocalRedis: process.env.USE_LOCAL_REDIS === 'true',
  upstashRedisRestUrl: process.env.UPSTASH_REDIS_REST_URL,
  upstashRedisRestToken: process.env.UPSTASH_REDIS_REST_TOKEN,
  localRedisUrl: process.env.LOCAL_REDIS_URL || 'redis://localhost:6379'
}

let localRedisClient: RedisClientType | null = null
let redisWrapper: RedisWrapper | null = null

// Wrapper class for Redis client
export class RedisWrapper {
  private client: Redis | RedisClientType

  constructor(client: Redis | RedisClientType) {
    this.client = client
  }

  async zrange(
    key: string,
    start: number,
    stop: number,
    options?: { rev: boolean }
  ): Promise<string[]> {
    let result: string[]
    if (this.client instanceof Redis) {
      result = await this.client.zrange(key, start, stop, options)
    } else {
      const redisClient = this.client as RedisClientType
      if (options?.rev) {
        result = await redisClient.zRange(key, start, stop, { REV: true })
      } else {
        result = await redisClient.zRange(key, start, stop)
      }
    }
    return result
  }

  async hgetall<T extends Record<string, unknown>>(
    key: string
  ): Promise<T | null> {
    if (this.client instanceof Redis) {
      return this.client.hgetall(key) as Promise<T | null>
    } else {
      const result = await (this.client as RedisClientType).hGetAll(key)
      return Object.keys(result).length > 0 ? (result as T) : null
    }
  }

  pipeline() {
    return this.client instanceof Redis
      ? new UpstashPipelineWrapper(this.client.pipeline())
      : new LocalPipelineWrapper((this.client as RedisClientType).multi())
  }

  async hmset(key: string, value: Record<string, any>): Promise<'OK' | number> {
    if (this.client instanceof Redis) {
      return this.client.hmset(key, value)
    } else {
      return (this.client as RedisClientType).hSet(key, value)
    }
  }

  async zadd(
    key: string,
    score: number,
    member: string
  ): Promise<number | null> {
    if (this.client instanceof Redis) {
      return this.client.zadd(key, { score, member })
    } else {
      return (this.client as RedisClientType).zAdd(key, {
        score,
        value: member
      })
    }
  }

  async del(key: string): Promise<number> {
    if (this.client instanceof Redis) {
      return this.client.del(key)
    } else {
      return (this.client as RedisClientType).del(key)
    }
  }

  async zrem(key: string, member: string): Promise<number> {
    if (this.client instanceof Redis) {
      return this.client.zrem(key, member)
    } else {
      return (this.client as RedisClientType).zRem(key, member)
    }
  }

  async close(): Promise<void> {
    if (this.client instanceof Redis) {
      // Upstash Redis doesn't require explicit closing
      return
    } else {
      await (this.client as RedisClientType).quit()
    }
  }
}

// Wrapper class for Upstash Redis pipeline
class UpstashPipelineWrapper {
  private pipeline: ReturnType<Redis['pipeline']>

  constructor(pipeline: ReturnType<Redis['pipeline']>) {
    this.pipeline = pipeline
  }

  hgetall(key: string) {
    this.pipeline.hgetall(key)
    return this
  }

  del(key: string) {
    this.pipeline.del(key)
    return this
  }

  zrem(key: string, member: string) {
    this.pipeline.zrem(key, member)
    return this
  }

  hmset(key: string, value: Record<string, any>) {
    this.pipeline.hmset(key, value)
    return this
  }

  zadd(key: string, score: number, member: string) {
    this.pipeline.zadd(key, { score, member })
    return this
  }

  async exec() {
    try {
      return await this.pipeline.exec()
    } catch (error) {
      throw error
    }
  }
}

// Wrapper class for local Redis pipeline
class LocalPipelineWrapper {
  private pipeline: ReturnType<RedisClientType['multi']>

  constructor(pipeline: ReturnType<RedisClientType['multi']>) {
    this.pipeline = pipeline
  }

  hgetall(key: string) {
    this.pipeline.hGetAll(key)
    return this
  }

  del(key: string) {
    this.pipeline.del(key)
    return this
  }

  zrem(key: string, member: string) {
    this.pipeline.zRem(key, member)
    return this
  }

  hmset(key: string, value: Record<string, any>) {
    // Convert all values to strings
    const stringValue = Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, String(v)])
    )
    this.pipeline.hSet(key, stringValue)
    return this
  }

  zadd(key: string, score: number, member: string) {
    this.pipeline.zAdd(key, { score, value: member })
    return this
  }

  async exec() {
    try {
      return await this.pipeline.exec()
    } catch (error) {
      throw error
    }
  }
}

// MOCKED — in-memory fallback when Redis is not configured, data lost on container sleep
const inMemoryHashes = new Map<string, Record<string, unknown>>()
const inMemorySortedSets = new Map<string, Map<string, number>>()

class InMemoryPipelineWrapper {
  private operations: Array<() => Promise<unknown>> = []
  private wrapper: InMemoryRedisWrapper

  constructor(wrapper: InMemoryRedisWrapper) {
    this.wrapper = wrapper
  }

  hgetall(key: string) {
    this.operations.push(() => this.wrapper.hgetall(key))
    return this
  }

  del(key: string) {
    this.operations.push(() => this.wrapper.del(key))
    return this
  }

  zrem(key: string, member: string) {
    this.operations.push(() => this.wrapper.zrem(key, member))
    return this
  }

  hmset(key: string, value: Record<string, any>) {
    this.operations.push(() => this.wrapper.hmset(key, value))
    return this
  }

  zadd(key: string, score: number, member: string) {
    this.operations.push(() => this.wrapper.zadd(key, score, member))
    return this
  }

  async exec() {
    const results = []
    for (const op of this.operations) {
      results.push(await op())
    }
    return results
  }
}

class InMemoryRedisWrapper {
  async zrange(
    key: string,
    start: number,
    stop: number,
    options?: { rev: boolean }
  ): Promise<string[]> {
    const set = inMemorySortedSets.get(key)
    if (!set || set.size === 0) return []
    const sorted = Array.from(set.entries()).sort((a, b) =>
      options?.rev ? b[1] - a[1] : a[1] - b[1]
    )
    const len = sorted.length
    const normalizedStart = start < 0 ? Math.max(0, len + start) : start
    const normalizedStop = stop < 0 ? len + stop : stop
    if (normalizedStart > normalizedStop || normalizedStart >= len) return []
    return sorted
      .slice(normalizedStart, normalizedStop + 1)
      .map(([member]) => member)
  }

  async hgetall<T extends Record<string, unknown>>(
    key: string
  ): Promise<T | null> {
    const entry = inMemoryHashes.get(key)
    return entry ? ({ ...entry } as T) : null
  }

  pipeline() {
    return new InMemoryPipelineWrapper(this)
  }

  async hmset(key: string, value: Record<string, any>): Promise<'OK' | number> {
    const existing = inMemoryHashes.get(key) || {}
    inMemoryHashes.set(key, { ...existing, ...value })
    return 'OK'
  }

  async zadd(
    key: string,
    score: number,
    member: string
  ): Promise<number | null> {
    let set = inMemorySortedSets.get(key)
    if (!set) {
      set = new Map<string, number>()
      inMemorySortedSets.set(key, set)
    }
    const isNew = !set.has(member)
    set.set(member, score)
    return isNew ? 1 : 0
  }

  async del(key: string): Promise<number> {
    const deletedHash = inMemoryHashes.delete(key) ? 1 : 0
    const deletedSet = inMemorySortedSets.delete(key) ? 1 : 0
    return Math.max(deletedHash, deletedSet)
  }

  async zrem(key: string, member: string): Promise<number> {
    const set = inMemorySortedSets.get(key)
    if (!set) return 0
    return set.delete(member) ? 1 : 0
  }

  async close(): Promise<void> {
    return
  }
}

// Function to get a Redis client
export async function getRedisClient(): Promise<RedisWrapper> {
  if (redisWrapper) {
    return redisWrapper
  }

  if (redisConfig.useLocalRedis) {
    if (!localRedisClient) {
      const localRedisUrl =
        redisConfig.localRedisUrl || 'redis://localhost:6379'
      try {
        localRedisClient = createClient({ url: localRedisUrl })
        await localRedisClient.connect()
        redisWrapper = new RedisWrapper(localRedisClient)
        return redisWrapper
      } catch (error) {
        console.warn(
          `[AI Studio] Failed to connect to local Redis at ${localRedisUrl} — falling back to in-memory store`,
          error instanceof Error ? error.message : error
        )
        localRedisClient = null
      }
    } else {
      redisWrapper = new RedisWrapper(localRedisClient)
      return redisWrapper
    }
  } else if (
    redisConfig.upstashRedisRestUrl &&
    redisConfig.upstashRedisRestToken
  ) {
    try {
      redisWrapper = new RedisWrapper(
        new Redis({
          url: redisConfig.upstashRedisRestUrl,
          token: redisConfig.upstashRedisRestToken
        })
      )
      return redisWrapper
    } catch (error) {
      console.warn(
        '[AI Studio] Failed to connect to Upstash Redis — falling back to in-memory store',
        error instanceof Error ? error.message : error
      )
    }
  }

  console.warn('[AI Studio] Redis not configured — using in-memory store')
  redisWrapper = new InMemoryRedisWrapper() as unknown as RedisWrapper
  return redisWrapper
}

// Function to close the Redis connection
export async function closeRedisConnection(): Promise<void> {
  if (redisWrapper) {
    await redisWrapper.close()
    redisWrapper = null
  }
  if (localRedisClient) {
    await localRedisClient.quit()
    localRedisClient = null
  }
}
