import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

export function MarkdownBody({ body }: { body: string }) {
  return <div className="markdown"><Markdown remarkPlugins={[remarkGfm]} components={{
    a: ({ children, href }) => /^https?:\/\//i.test(href ?? '')
      ? <a href={href} target="_blank" rel="noopener noreferrer">{children}</a> : <span>{children}</span>,
    img: ({ alt }) => <span className="muted">[Image: {alt || 'attachment'}]</span>,
  }}>{body || '*No notes yet.*'}</Markdown></div>
}
