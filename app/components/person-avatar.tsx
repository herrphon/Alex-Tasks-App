import { useEffect, useState } from 'react'
import type { RecordFile } from '../model'
import { cn } from '../lib/utils'

export function PersonAvatar({ person, large = false }: { person: RecordFile; large?: boolean }) {
  const email = typeof person.meta.email === 'string' ? person.meta.email.trim().toLowerCase() : ''
  return <Avatar key={email} email={email} title={person.meta.title} large={large}/>
}

function Avatar({ email, title, large }: { email: string; title: string; large: boolean }) {
  const [url, setUrl] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return
    let active = true
    const resolve = async () => {
      try {
        const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(email))
        const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
        if (active) setUrl(`https://www.gravatar.com/avatar/${hash}?s=116&d=404&r=g`)
      } catch { /* Initials remain available when hashing is unavailable. */ }
    }
    void resolve()
    return () => { active = false }
  }, [email])
  return <span className={cn('people-avatar', large && 'large')} aria-hidden="true">
    {(!loaded || failed) && title.trim().split(/\s+/).map(word => word[0]).slice(0, 2).join('')}
    {url && !failed && <img src={url} alt="" width={large ? 58 : 34} height={large ? 58 : 34} loading="lazy" decoding="async" referrerPolicy="no-referrer" className={cn('people-avatar-image', !loaded && 'opacity-0')} onLoad={() => setLoaded(true)} onError={() => setFailed(true)}/>}
  </span>
}
