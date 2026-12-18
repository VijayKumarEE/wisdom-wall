export type ReactionKind = 'been_there' | 'ha' | 'wise'

export interface Post {
  id: string
  prompt_key: string
  body: string
  display_name: string | null
  parent_id: string | null
  hidden: boolean
  created_at: string
}

export interface Reaction {
  id: string
  post_id: string
  kind: ReactionKind
  client_id: string
  created_at: string
}

export type ReactionCounts = Record<ReactionKind, number>

export interface PostWithMeta extends Post {
  reactions: ReactionCounts
  replies: Post[]
}
