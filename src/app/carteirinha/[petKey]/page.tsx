import Link from 'next/link'
import { notFound,redirect } from 'next/navigation'
import { AuthError } from '@/lib/auth-http'
import { cardQr } from '@/lib/pet-card-format'
import { readPetCard } from '@/lib/pet-card'
export const dynamic='force-dynamic'
export const metadata={title:'Carteirinha digital | Matilha Prado',robots:{index:false,follow:false},referrer:'no-referrer' as const}
export default async function Carteirinha({params}:{params:Promise<{petKey:string}>}){
  const {petKey}=await params
  const p=await readPetCard(petKey).catch(e=>{
    if(e instanceof AuthError && e.status===401)redirect('/login?carteirinha='+encodeURIComponent(petKey))
    if(e instanceof AuthError && e.status===404)notFound()
    throw e
  })
  return <main className="min-h-dvh bg-stone-100 px-4 py-7 text-slate-950"><article className="mx-auto max-w-xl overflow-hidden rounded-3xl bg-white shadow-lg">
    <header className="flex items-center gap-4 bg-slate-950 px-6 py-5 text-white"><img src="/images/vitrine/logo-oficial.webp" alt="Matilha Prado" width={44} height={58} className="rounded bg-white"/><div><p className="text-sm text-orange-300">Carteirinha do pet</p><h1 className="break-words text-3xl font-bold">{p.name}</h1></div></header>
    <div className="space-y-5 p-6"><div className="flex flex-wrap items-center justify-between gap-3"><div>{p.photo && <img className="mb-2 size-24 rounded-2xl object-cover" src={p.photo} alt={'Foto de '+p.name} width={96} height={96}/>}Tutor(a) · {p.owner}</div>
    <img className="size-32" src={cardQr(p.key).createDataURL(3,12)} alt="QR Code da carteirinha com acesso restrito ao tutor"/></div>
    <dl className="grid gap-3">{p.rows.map(r=><div key={r.label}><dt className="text-sm font-semibold text-slate-600">{r.label}</dt><dd className="whitespace-pre-line break-words">{r.value}</dd></div>)}</dl>
    {([['Últimos atendimentos',p.services],['Vacinas informadas pelo tutor',p.vaccines]] as const).map(([title,list])=><section key={title}><h2 className="font-bold">{title}</h2>{list.length?<ul className="list-inside list-disc">{list.map((s,i)=><li key={i}>{s}</li>)}</ul>:<p>Nenhum registro disponível.</p>}</section>)}
    <div className="flex flex-wrap gap-3"><a className="rounded-xl bg-slate-950 px-4 py-3 font-semibold text-white" href={'/api/cliente/carteirinhas/'+encodeURIComponent(p.key)}>Baixar PDF</a><Link className="rounded-xl border px-4 py-3" href="/#pets">Meus pets</Link></div></div></article></main>
}
