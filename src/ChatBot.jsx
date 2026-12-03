import { useEffect, useRef, useState } from 'react'
import './chatbot.css'

// Floating chat widget. It talks to /api/chat (FastAPI + Gemini, see api/chat.py) and shows the answer live as it streams in.
const CHIPS = [
  ['👨‍💻', 'What does Jaydheep do?'],
  ['🚀', 'Show his projects'],
  ['🧠', 'What skills does he have?'],
  ['💼', 'Is he open to work?'],
  ['🤖', 'I want a chatbot built'],
  ['📬', 'How can I contact him?'],
]
const FAIL = 'I couldn’t reach my brain just now. Please try again, or email jaydheeprsk@gmail.com.'

// links and emails become clickable (React elements, never raw HTML)
function Linked({ text }) {
  return text.split(/(https?:\/\/\S+|[\w.+-]+@[\w-]+\.[\w.-]+)/g).map((part, i) => {
    if (i % 2 === 0) return part
    const [, core, tail] = part.match(/^(.*?)([.,;:!?)]*)$/)
    const web = core.startsWith('http')
    return <span key={i}><a href={web ? core : 'mailto:' + core} target={web ? '_blank' : undefined} rel="noopener noreferrer">{core}</a>{tail}</span>
  })
}

// paragraphs and "- " bullet lists
function Rich({ text }) {
  const out = []
  let items = []
  const flush = () => {
    if (items.length) { out.push(<ul key={'u' + out.length}>{items.map((t, i) => <li key={i}><Linked text={t} /></li>)}</ul>); items = [] }
  }
  text.replace(/\*\*/g, '').split('\n').forEach((line, i) => {
    const m = line.match(/^\s*[-•*]\s+(.*)$/)
    if (m) items.push(m[1])
    else { flush(); if (line.trim()) out.push(<p key={'p' + i}><Linked text={line} /></p>) }
  })
  flush()
  return out
}

export default function ChatBot() {
  const [open, setOpen] = useState(false)
  const [msgs, setMsgs] = useState([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const list = useRef(null), field = useRef(null), stick = useRef(true)

  useEffect(() => {
    if (stick.current && list.current) list.current.scrollTop = list.current.scrollHeight
  }, [msgs, open])

  useEffect(() => {
    if (!open) return
    const t = setTimeout(() => field.current && field.current.focus(), 120)
    const esc = e => { if (e.key === 'Escape') setOpen(false) }
    addEventListener('keydown', esc)
    return () => { clearTimeout(t); removeEventListener('keydown', esc) }
  }, [open])

  const onScroll = () => {
    const el = list.current
    stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
  }

  const setLast = patch => setMsgs(m => m.map((x, i) => (i === m.length - 1 ? { ...x, ...patch } : x)))

  const send = async text => {
    const q = (text ?? input).trim()
    if (!q || busy) return
    const history = msgs.slice(-6).map(m => ({ role: m.role === 'user' ? 'user' : 'model', text: m.text }))
    stick.current = true
    setMsgs(m => [...m, { role: 'user', text: q }, { role: 'bot', text: '', live: true }])
    setInput('')
    setBusy(true)

    // text that has arrived so far (target) is revealed smoothly (shown), so it feels live even if the network delivers it in big pieces
    let target = '', shown = 0, done = false
    const finished = new Promise(resolve => {
      const tick = () => {
        const gap = target.length - shown
        if (gap > 0) { shown += Math.max(1, Math.ceil(gap / 14)); setLast({ text: target.slice(0, shown) }) }
        if (done && shown >= target.length) return resolve()
        requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    })

    const ctl = new AbortController()
    const timer = setTimeout(() => ctl.abort(), 45000)
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: q, history }),
        signal: ctl.signal,
      })
      const type = res.headers.get('content-type') || ''
      if (type.includes('json') || !res.body) {
        const data = await res.json().catch(() => null)
        target = data && data.reply ? data.reply : FAIL + ' (code: http_' + res.status + ')'
      } else {
        const reader = res.body.getReader(), dec = new TextDecoder()
        for (;;) {
          const { value, done: end } = await reader.read()
          if (end) break
          target += dec.decode(value, { stream: true })
        }
        target += dec.decode()
        if (!target.trim()) target = FAIL + ' (code: empty)'
      }
    } catch (e) {
      if (!target) target = FAIL + ' (code: ' + (e && e.name === 'AbortError' ? 'timeout' : 'network') + ')'
    }
    clearTimeout(timer)
    done = true
    await finished
    setLast({ text: target, live: false })
    setBusy(false)
  }

  const started = msgs.length > 0

  return (
    <>
      {open && (
        <div className="cb-panel" role="dialog" aria-label="Chat with JK Bot">
          <header className="cb-head">
            <span className="cb-av" aria-hidden="true">JK</span>
            <div><b>JK Bot</b><small><i />Online · answers only about Jaydheep</small></div>
            {started && <button type="button" className="cb-ic" onClick={() => !busy && setMsgs([])} aria-label="Start a new chat" title="New chat">↻</button>}
            <button type="button" className="cb-ic" onClick={() => setOpen(false)} aria-label="Close chat">×</button>
          </header>

          <div className="cb-list" ref={list} onScroll={onScroll} aria-busy={busy}>
            {!started && (
              <div className="cb-hero">
                <div className="cb-orb" aria-hidden="true">JK</div>
                <h4>Hi, I’m JK Bot</h4>
                <p>Ask me anything about Jaydheep: his skills, experience, projects, or how to hire him.</p>
                <div className="cb-grid">
                  {CHIPS.map(([icon, label]) => <button key={label} type="button" onClick={() => send(label)}><i aria-hidden="true">{icon}</i>{label}</button>)}
                </div>
              </div>
            )}
            {msgs.map((m, i) => (
              <div key={i} className={'cb-row ' + m.role}>
                {m.role === 'bot' && <span className="cb-mini" aria-hidden="true">JK</span>}
                <div className={'cb-msg ' + m.role + (m.live ? ' live' : '')}>
                  {m.live && !m.text ? <span className="cb-typing" aria-label="JK Bot is typing"><span /><span /><span /></span> : <Rich text={m.text} />}
                </div>
              </div>
            ))}
          </div>

          <form className="cb-form" onSubmit={e => { e.preventDefault(); send() }}>
            <input ref={field} value={input} onChange={e => setInput(e.target.value)} maxLength={500} placeholder="Ask about Jaydheep…" enterKeyHint="send" aria-label="Your question" />
            <button type="submit" disabled={busy || !input.trim()} aria-label="Send">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M22 2 11 13" /><path d="M22 2 15 22l-4-9-9-4Z" /></svg>
            </button>
          </form>
          <p className="cb-note">AI can make mistakes. Powered by Google Gemini.</p>
        </div>
      )}

      <button type="button" className={'cb-fab' + (open ? ' on' : '')} onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? 'Close chat' : 'Open chat with JK Bot'}>
        {open
          ? <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
          : <><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.5 7.2L4 20l1-4.6A8 8 0 1 1 21 12Z" /><path d="M9 11h.01M12 11h.01M15 11h.01" /></svg><span>Ask about Jaydheep</span></>}
      </button>
    </>
  )
}
