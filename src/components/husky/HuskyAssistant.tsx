'use client'
import { useEffect, useState, useRef, type FormEvent } from 'react'
import dynamic from 'next/dynamic'
import { useAuth } from '@/components/providers/AuthProvider'
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
const Booking = dynamic(() =>
  import('@/components/cliente-portal/BookingRequests').then(
    (m) => m.BookingRequests,
  ),
)
const Reschedule=dynamic(()=>import('./HuskyReschedule'))
type Reply = { text: string; links?: { label: string; href: string }[] }
type Entry = Reply & { speaker: 'Você' | 'Husky' }
export function HuskyAssistant({
  onAgenda,
  onAccount,
}: {
  onAgenda: () => void
  onAccount: () => void
}) {
  const [open, setOpen] = useState(false),
    [hidden, setHidden] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(''),
    [history, setHistory] = useState<Entry[]>([])
  const { sessao } = useAuth()
  const [remarcando,setRemarcando]=useState(false)
  const [booking, setBooking] = useState(false)
  const [pets, setPets] = useState<{ id: string; nome: string }[]>([])
  const [petId, setPetId] = useState(''),
    [usingProfile, setUsingProfile] = useState(false)
  useEffect(() => {
    setHistory([])
    setRemarcando(false)
    setPetId('')
    setPets([])
    setUsingProfile(false)
    setBooking(false)
    request.current?.abort()
  }, [sessao.user?.id])
  useEffect(() => {
    if (!usingProfile || !open || sessao.user?.role !== 'CLIENTE') return
    const ctl = new AbortController()
    fetch('/api/cliente/pets', { cache: 'no-store', signal: ctl.signal })
      .then(async (r) => (r.ok ? r.json() : []))
      .then((list) => {
        if (Array.isArray(list) && !ctl.signal.aborted)
          setPets(
            list
              .filter((p) => p.ativo !== false && !p.id.startsWith('zetta:'))
              .map((p) => ({ id: p.id, nome: p.nome })),
          )
      })
      .catch(() => {})
    return () => ctl.abort()
  }, [usingProfile, open, sessao.user?.id, sessao.user?.role])
  const request = useRef<AbortController | null>(null),
    bottom = useRef<HTMLDivElement>(null)
  useEffect(() => {
    try {
      setHidden(localStorage.getItem('matilha:husky:oculto') === '1')
    } catch {}
    return () => request.current?.abort()
  }, [])
  useEffect(() => {
    if (open) bottom.current?.scrollIntoView({ block: 'nearest' })
  }, [history, busy, open])
  function visibility(value: boolean) {
    setHidden(value)
    setOpen(false)
    try {
      localStorage.setItem('matilha:husky:oculto', value ? '1' : '0')
    } catch {}
  }
  async function ask(e: FormEvent) {
    e.preventDefault()
    const q = message.trim()
    if (!q || request.current) return
    const c = new AbortController()
    request.current = c
    setMessage('')
    setBusy(true)
    setHistory((h) => [...h.slice(-19), { speaker: 'Você', text: q }])
    try {
      const res = await fetch('/api/public/assistente', {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        signal: c.signal,
        body: JSON.stringify({
          message: q,
          ...(usingProfile && petId ? { petId } : {}),
        }),
      })
      const a = await res.json()
      if (!res.ok || typeof a.text !== 'string')
        throw Error(
          res.status === 429
            ? 'Aguarde alguns minutos antes de enviar outra pergunta.'
            : 'A consulta está indisponível agora.',
        )
      setHistory((h) => [
        ...h,
        { speaker: 'Husky', text: a.text, links: a.links },
      ])
    } catch (e) {
      if (!c.signal.aborted)
        setHistory((h) => [
          ...h,
          { speaker: 'Husky', text: (e as Error).message },
        ])
    } finally {
      request.current = null
      setBusy(false)
    }
  }
  return (
    <section className="my-4">
      <button
        type="button"
        className="rounded-full border bg-background px-4 py-2 text-foreground"
        onClick={() => {
          if (hidden) visibility(false)
          setOpen(true)
        }}
      >
        {hidden ? 'Reativar Husky' : 'Conversar com o Husky'}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85dvh] grid-cols-[minmax(0,1fr)] overflow-y-auto [overflow-wrap:anywhere] [&>*]:min-w-0">
          <DialogTitle className="flex items-center gap-3">
            <img
              src="/images/vitrine/husky-400.webp"
              alt=""
              width="54"
              height="54"
            />
            Husky da Matilha
          </DialogTitle>
          <DialogDescription>
            Consulte produtos, banho e tosa, planos ou pedidos da sua conta.
          </DialogDescription>
          <div
            role="log"
            aria-live="polite"
            className="max-h-[40dvh] space-y-3 overflow-auto"
          >
            {history.map((m, i) => (
              <div key={i}>
                <b>{m.speaker}</b>
                <p className="whitespace-pre-line">{m.text}</p>
                {m.links?.map((l) =>
                  l.href === 'remarcar' || l.href === 'agenda' || l.href === 'conta' ? (
                    <button
                      key={l.href}
                      className="block min-h-11 underline"
                      onClick={() => {
                        setRemarcando(false)
                        setBooking(false)
                        if(l.href==='remarcar' && sessao.user?.role==='CLIENTE'){
                          setRemarcando(true)
                          return
                        }
                        if (
                          l.href === 'agenda' &&
                          sessao.user?.role === 'CLIENTE'
                        ) {
                          setBooking(true)
                          return
                        }
                        setOpen(false)
                        if (l.href === 'agenda') onAgenda()
                        else onAccount()
                      }}
                    >
                      {l.label}
                    </button>
                  ) : (
                    <a
                      key={l.href}
                      className="block min-h-11 underline"
                      href={l.href}
                    >
                      {l.label}
                    </a>
                  ),
                )}
              </div>
            ))}
            {busy && <p>Consultando…</p>}
            <div ref={bottom} />
          </div>
          {remarcando && open && sessao.user?.role === 'CLIENTE' && <Reschedule key={sessao.user.id}/>}
          {booking && (
            <section aria-label="Agendamento pelo Husky">
              <Booking
                onBooked={() => {
                  setBooking(false)
                  setHistory((h) => [
                    ...h,
                    {
                      speaker: 'Husky',
                      text: 'O portal confirmou o agendamento. Consulte os detalhes na sua agenda.',
                    },
                  ])
                }}
              />
              <button onClick={() => setBooking(false)}>
                Voltar à conversa
              </button>
            </section>
          )}
          {sessao.user?.role === 'CLIENTE' && (
            <div>
              <label>
                <input
                  type="checkbox"
                  checked={usingProfile}
                  onChange={(e) => setUsingProfile(e.target.checked)}
                />{' '}
                Usar o perfil do pet, favoritos e compras para recomendar
                produtos
              </label>
              {usingProfile && (
                <select
                  aria-label="Pet para recomendações"
                  value={petId}
                  onChange={(e) => setPetId(e.target.value)}
                >
                  <option value="">Escolher pet</option>
                  {pets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nome}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}
          <form onSubmit={ask} className="flex min-w-0 gap-2">
            <input
              className="min-w-0 flex-1 rounded border p-2"
              aria-label="Sua pergunta"
              maxLength={450}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
            <button
              disabled={busy || !message.trim()}
              className="rounded bg-foreground px-3 text-background"
            >
              Enviar
            </button>
          </form>
          <button onClick={() => setOpen(false)}>Minimizar conversa</button>
          <button
            onClick={() => {
              request.current?.abort()
              setHistory([])
              setBooking(false)
              setRemarcando(false)
              visibility(true)
            }}
          >
            Encerrar e desativar
          </button>
        </DialogContent>
      </Dialog>
    </section>
  )
}
