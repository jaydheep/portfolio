import { useEffect, useRef, useState } from 'react'
import './chatbot.css'

// Floating chat widget. It talks to /api/chat (FastAPI + Gemini, see api/chat.py).
const HELLO = 'Hi! I’m JK Bot. Ask me anything about Jaydheep: his skills, experience, projects, or how to contact and hire him.'
const CHIPS = ['What does Jaydheep do?', 'Show his projects', 'Which skills does he have?', 'I want a chatbot built', 'How can I contact him?']
const FAIL = 'I couldn’t reach my brain just now. Please try again, or email jaydheeprsk@gmail.com.'

// turns links and emails inside a reply into clickable links (as React elements, never raw HTML)
function Linked({ text }) {
  return text.split(/(https?:\/\/\S+|[\w.+-]+@[\w-]+\.[\w.-]+)/g).map((part, i) => {
    if (i % 2 === 0) return part
    const [, core, tail] = part.match(/^(.*?)([.,;:!?)]*)$/)
    const web = core.startsWith('http')
    return <span key={i}><a href={web ? core : 'mailto:' + core} target={web ? '_blank' : undefined} rel="noopener noreferrer">{core}</a>{tail}</span>
  })
}

export default function ChatBot() {
  const [open, setOpen] = useState(false)
  const [msgs, setMsgs] = useState([{ role: 'bot', text: HELLO, intro: true }])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const list = useRef(null), field = useRef(null)

  useEffect(() => { if (list.current) list.current.scrollTop = list.current.scrollHeight }, [msgs, busy, open])

  useEffect(() => {
    if (!open) return
    const t = setTimeout(() => field.current && field.current.focus(), 120)
    const esc = e => { if (e.key === 'Escape') setOpen(false) }
    addEventListener('keydown', esc)
    return () => { clearTimeout(t); removeEventListener('keydown', esc) }
  }, [open])

  const send = async text => {
    const q = (text ?? input).trim()
    if (!q || busy) return
    const history = msgs.filter(m => !m.intro).slice(-6).map(m => ({ role: m.role === 'user' ? 'user' : 'model', text: m.text }))
    setMsgs(m => [...m, { role: 'user', text: q }])
    setInput('')
    setBusy(true)
    const ctl = new AbortController()
    const timer = setTimeout(() => ctl.abort(), 30000)
    let reply = FAIL
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: q, history }),
        signal: ctl.signal,
      })
      const data = await res.json().catch(() => null)
      reply = data && data.reply ? data.reply : FAIL + ' (code: http_' + res.status + ')'
    } catch (e) { reply = FAIL + ' (code: ' + (e && e.name === 'AbortError' ? 'timeout' : 'network') + ')' }
    clearTimeout(timer)
    setMsgs(m => [...m, { role: 'bot', text: reply }])
    setBusy(false)
  }

  return (
    <>
      {open && (
        <div className="cb-panel" role="dialog" aria-label="Chat with JK Bot">
          <header className="cb-head">
            <span className="cb-av" aria-hidden="true">JK</span>
            <div><b>JK Bot</b><small><i />Ask about Jaydheep</small></div>
            <button type="button" className="cb-x" onClick={() => setOpen(false)} aria-label="Close chat">×</button>
          </header>

          <div className="cb-list" ref={list} aria-live="polite">
            {msgs.map((m, i) => <div key={i} className={'cb-msg ' + m.role}><Linked text={m.text} /></div>)}
            {busy && <div className="cb-msg bot cb-typing" aria-label="JK Bot is typing"><span /><span /><span /></div>}
          </div>

          {msgs.length < 2 && (
            <div className="cb-chips">{CHIPS.map(c => <button key={c} type="button" onClick={() => send(c)}>{c}</button>)}</div>
          )}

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
