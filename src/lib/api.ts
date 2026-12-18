import { supabase } from './supabase.ts'
import type {
  Post,
  Reaction,
  ReactionKind,
  ReactionCounts,
  PostWithMeta,
} from './types.ts'
import { getClientId } from './identity.ts'

function check(error: unknown): void {
  if (error) {
    const message =
      error instanceof Error ? error.message : String(error)
    throw new Error(message)
  }
}

type ReactionCountRow = {
  post_id: string
  kind: ReactionKind
  n: number
}

const EMPTY_COUNTS: ReactionCounts = { been_there: 0, ha: 0, wise: 0 }

export async function fetchPosts({
  promptKey,
}: { promptKey?: string }): Promise<PostWithMeta[]> {
  try {
    let query = supabase
      .from('posts')
      .select('*')
      .is('parent_id', null)
      .eq('hidden', false)
      .order('created_at', { ascending: false })
      .limit(100)

    if (promptKey !== undefined) {
      query = query.eq('prompt_key', promptKey)
    }

    const { data, error } = await query
    check(error)

    const posts = (data ?? []) as Post[]
    const reactionsByPost: Record<string, ReactionCounts> = {}

    if (posts.length > 0) {
      const ids = posts.map((post) => post.id)
      const { data: rows, error: countsError } = await supabase
        .from('reaction_counts')
        .select('post_id, kind, n')
        .in('post_id', ids)
      check(countsError)

      for (const row of (rows ?? []) as ReactionCountRow[]) {
        if (!reactionsByPost[row.post_id]) {
          reactionsByPost[row.post_id] = { ...EMPTY_COUNTS }
        }
        reactionsByPost[row.post_id][row.kind] = row.n
      }
    }

    return posts.map((post) => ({
      ...post,
      reactions: reactionsByPost[post.id] ?? { ...EMPTY_COUNTS },
      replies: [],
    }))
  } catch (error) {
    if (error instanceof Error) {
      throw error
    }
    throw new Error('Failed to load posts')
  }
}

export async function fetchReplies(parentId: string): Promise<Post[]> {
  try {
    const { data, error } = await supabase
      .from('posts')
      .select('*')
      .eq('parent_id', parentId)
      .order('created_at', { ascending: true })
    check(error)
    return (data ?? []) as Post[]
  } catch (error) {
    if (error instanceof Error) {
      throw error
    }
    throw new Error('Failed to load replies')
  }
}

export async function createPost({
  promptKey,
  body,
  displayName,
  parentId,
}: {
  promptKey: string
  body: string
  displayName: string | null
  parentId?: string | null
}): Promise<Post> {
  const trimmed = body.trim()
  if (!trimmed) {
    throw new Error('Post body cannot be empty')
  }
  if (trimmed.length > 500) {
    throw new Error('Post body must be 500 characters or fewer')
  }

  const { data, error } = await supabase
    .from('posts')
    .insert({
      prompt_key: promptKey,
      body: trimmed,
      display_name: displayName ?? null,
      parent_id: parentId ?? null,
    })
    .select()
    .single()

  check(error)
  return data as Post
}

export type ReactionResult = { ok: true } | { ok: false; reason: 'already' }

export async function addReaction(
  postId: string,
  kind: ReactionKind,
): Promise<ReactionResult> {
  try {
    const { error } = await supabase.from('reactions').insert({
      post_id: postId,
      kind,
      client_id: getClientId(),
    })
    if (error) {
      if ((error as { code?: string }).code === '23505') {
        return { ok: false, reason: 'already' }
      }
      throw new Error(error.message ?? 'Failed to add reaction')
    }
    return { ok: true }
  } catch (error) {
    if (error instanceof Error) {
      throw error
    }
    throw new Error('Failed to add reaction')
  }
}

export async function fetchTopPosts(limit = 3): Promise<Post[]> {
  try {
    const { data: scores, error: scoresError } = await supabase
      .from('post_scores')
      .select('id')
      .order('total', { ascending: false })
      .limit(limit)
    check(scoresError)

    const ids = (scores ?? []).map((score) => score.id)
    if (ids.length === 0) {
      return []
    }

    const { data, error } = await supabase
      .from('posts')
      .select('*')
      .in('id', ids)
      .order('created_at', { ascending: false })
    check(error)
    return (data ?? []) as Post[]
  } catch (error) {
    if (error instanceof Error) {
      throw error
    }
    throw new Error('Failed to load top posts')
  }
}

export async function fetchTopPostsWithCounts(limit = 3): Promise<PostWithMeta[]> {
  try {
    const { data: scores, error: scoresError } = await supabase
      .from('post_scores')
      .select('id')
      .order('total', { ascending: false })
      .limit(limit)
    check(scoresError)

    const ids = (scores ?? []).map((score) => score.id)
    if (ids.length === 0) {
      return []
    }

    const { data, error } = await supabase
      .from('posts')
      .select('*')
      .in('id', ids)
      .order('created_at', { ascending: false })
    check(error)

    const posts = (data ?? []) as Post[]
    const reactionsByPost: Record<string, ReactionCounts> = {}

    if (posts.length > 0) {
      const { data: rows, error: countsError } = await supabase
        .from('reaction_counts')
        .select('post_id, kind, n')
        .in('post_id', ids)
      check(countsError)

      for (const row of (rows ?? []) as ReactionCountRow[]) {
        if (!reactionsByPost[row.post_id]) {
          reactionsByPost[row.post_id] = { ...EMPTY_COUNTS }
        }
        reactionsByPost[row.post_id][row.kind] = row.n
      }
    }

    return posts.map((post) => ({
      ...post,
      reactions: reactionsByPost[post.id] ?? { ...EMPTY_COUNTS },
      replies: [],
    }))
  } catch (error) {
    if (error instanceof Error) {
      throw error
    }
    throw new Error('Failed to load top posts')
  }
}

export async function fetchKudosForPerson(person: string): Promise<PostWithMeta[]> {
  try {
    const { data, error } = await supabase
      .from('posts')
      .select('*')
      .is('parent_id', null)
      .eq('hidden', false)
      .ilike('prompt_key', `kudos:${person}:%`)
      .order('created_at', { ascending: false })
      .limit(100)
    check(error)

    const posts = (data ?? []) as Post[]
    const reactionsByPost: Record<string, ReactionCounts> = {}

    if (posts.length > 0) {
      const ids = posts.map((post) => post.id)
      const { data: rows, error: countsError } = await supabase
        .from('reaction_counts')
        .select('post_id, kind, n')
        .in('post_id', ids)
      check(countsError)

      for (const row of (rows ?? []) as ReactionCountRow[]) {
        if (!reactionsByPost[row.post_id]) {
          reactionsByPost[row.post_id] = { ...EMPTY_COUNTS }
        }
        reactionsByPost[row.post_id][row.kind] = row.n
      }
    }

    return posts.map((post) => ({
      ...post,
      reactions: reactionsByPost[post.id] ?? { ...EMPTY_COUNTS },
      replies: [],
    }))
  } catch (error) {
    if (error instanceof Error) {
      throw error
    }
    throw new Error('Failed to load kudos')
  }
}

export function subscribeToChanges(
  onPostChange: (post: Post) => void,
  onReactionChange: (reaction: Reaction) => void,
): () => void {
  const channel = supabase.channel('wisdom-wall-changes')

  channel.on(
    'postgres_changes',
    { event: 'INSERT', schema: 'public', table: 'posts' },
    (payload) => {
      onPostChange(payload.new as Post)
    },
  )

  channel.on(
    'postgres_changes',
    { event: 'INSERT', schema: 'public', table: 'reactions' },
    (payload) => {
      onReactionChange(payload.new as Reaction)
    },
  )

  channel.subscribe()

  return () => {
    supabase.removeChannel(channel)
  }
}
