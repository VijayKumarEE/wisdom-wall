import dotenv from 'dotenv'
import { createClient } from '@supabase/supabase-js'
import Ws from 'ws'

dotenv.config()

const url = process.env.VITE_SUPABASE_URL
const key = process.env.VITE_SUPABASE_ANON_KEY

if (!url || !key) {
  console.error(
    'Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY. Copy .env.example to .env and fill in your Supabase credentials.',
  )
  process.exit(1)
}

const supabase = createClient(url, key, { realtime: { transport: Ws } })

let passed = 0
let failed = 0
let smokePostId = null

function report(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'} - ${name}${detail ? ': ' + detail : ''}`)
  if (ok) {
    passed += 1
  } else {
    failed += 1
  }
}

async function step(name, fn) {
  try {
    await fn()
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    report(name, false, message)
  }
}

await step('(a) select from posts works', async () => {
  const { error } = await supabase.from('posts').select('id').limit(1)
  if (error) throw error
  report('(a) select from posts', true)
})

await step('(b) insert a post works', async () => {
  const { data, error } = await supabase
    .from('posts')
    .insert({ prompt_key: 'smoke', body: '[smoke test - delete me]', display_name: null })
    .select('id')
    .single()
  if (error) throw error
  smokePostId = data && data.id ? data.id : null
  if (!smokePostId) throw new Error('No id returned on insert')
  report('(b) insert post', true)
})

await step('(c) insert a reaction works', async () => {
  if (!smokePostId) throw new Error('No smoke post available')
  const { error } = await supabase.from('reactions').insert({
    post_id: smokePostId,
    kind: 'been_there',
    client_id: 'smoke-client',
  })
  if (error) throw error
  report('(c) insert reaction', true)
})

await step('(d) duplicate reaction fails with 23505', async () => {
  if (!smokePostId) throw new Error('No smoke post available')
  const { error } = await supabase.from('reactions').insert({
    post_id: smokePostId,
    kind: 'been_there',
    client_id: 'smoke-client',
  })
  if (!error) throw new Error('Duplicate insert was unexpectedly accepted')
  if (error.code !== '23505') {
    throw new Error('Expected code 23505, got ' + error.code + ': ' + error.message)
  }
  report('(d) duplicate reaction rejected with 23505', true)
})

await step('(e) reaction_counts returns the count', async () => {
  if (!smokePostId) throw new Error('No smoke post available')
  const { data, error } = await supabase
    .from('reaction_counts')
    .select('post_id, kind, n')
    .eq('post_id', smokePostId)
  if (error) throw error
  const count = (data || []).find((row) => row.kind === 'been_there')?.n
  if (typeof count !== 'number') throw new Error('No count row found')
  report('(e) reaction_counts returns count', true, 'n = ' + count)
})

await step('(f) UPDATE a post is blocked', async () => {
  if (!smokePostId) throw new Error('No smoke post available')
  const { error, data } = await supabase
    .from('posts')
    .update({ hidden: true })
    .eq('id', smokePostId)
  const blocked = !!error || (data && data.length ? data.length : 0) === 0
  if (!blocked) throw new Error('Update was not blocked')
  report('(f) UPDATE blocked', true, error ? error.message : 'rows affected: ' + ((data && data.length) ? data.length : 0))
})

await step('(g) DELETE a post is blocked', async () => {
  if (!smokePostId) throw new Error('No smoke post available')
  const { error, data } = await supabase.from('posts').delete().eq('id', smokePostId)
  const blocked = !!error || (data && data.length ? data.length : 0) === 0
  if (!blocked) throw new Error('Delete was not blocked')
  report('(g) DELETE blocked', true, error ? error.message : 'rows affected: ' + ((data && data.length) ? data.length : 0))
})

await step('(h) realtime INSERT event arrives within 5s', async () => {
  const testBody = '[realtime test - delete me]'
  let received = false
  let realtimePostId = null

  const channel = supabase.channel('smoke-realtime')

  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      channel.unsubscribe()
      reject(new Error('Realtime event did not arrive within 5 seconds'))
    }, 5000)

    channel
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'posts' },
        (payload) => {
          if (payload.new && payload.new.body === testBody) {
            received = true
            realtimePostId = payload.new.id
            clearTimeout(timeout)
            channel.unsubscribe()
            resolve()
          }
        }
      )
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          const { error } = await supabase.from('posts').insert({
            prompt_key: 'smoke',
            body: testBody,
            display_name: null,
          })
          if (error) {
            clearTimeout(timeout)
            channel.unsubscribe()
            reject(error)
          }
        }
      })
  })

  if (!received) {
    throw new Error('Realtime event not received')
  }
  report('(h) realtime INSERT event', true, 'post id: ' + realtimePostId)
})

console.log('\n' + passed + ' passed, ' + failed + ' failed')
process.exit(failed > 0 ? 1 : 0)
