import qrcode from 'qrcode-generator'
import { AuthError } from '@/lib/auth-http'
import { db } from '@/lib/db'
import { portalCliente } from '@/lib/portal-care'
import { careFields, careDetails } from '@/lib/pet-profile-fields'
import { storeOrigin } from '@/lib/storefront-seo'
import { getZettaAnimalsByClient, getZettaHistoriesByClient } from '@/lib/zetta-client'

export const cardPath = (key: string) => '/carteirinha/' + encodeURIComponent(key)
export function cardQr(key: string) {
  const preview = process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_URL
  const origin = preview && /^[a-z0-9-]+\.vercel\.app$/i.test(preview) ? 'https://' + preview : storeOrigin
  const qr = qrcode(0, 'M')
  qr.addData(origin + cardPath(key)); qr.make()
  return qr
}
export function cardDate(value?: string | Date | null) {
  if (!value) return ''
  const d = new Date(value)
  return Number.isFinite(d.valueOf()) ? d.toLocaleDateString('pt-BR', { timeZone:'UTC' }) : ''
}
export async function readPetCard(key: string) {
  const { user, clienteId } = await portalCliente()
  const missing = () => new AuthError('Carteirinha não encontrada.', 404)
  if (!/^[\w:-]{1,100}$/.test(key)) throw missing()
  const pet = await db.pet.findFirst({ where:{id:key,clienteId,ativo:true} })
  const linkedId = /^zetta:(\d+)$/.exec(key)?.[1]
  const legacy = !pet && linkedId && user.siggmaCliCod
    ? (await getZettaAnimalsByClient(user.siggmaCliCod)).find(p => String(p.id) === linkedId && p.clienteId === user.siggmaCliCod) : null
  if (!pet && !legacy) throw missing()
  const [profile, vaccinations, history, imported] = await Promise.all([
    db.customerPetProfile.findUnique({where:{clienteId_petKey:{clienteId,petKey:key}}}),
    db.portalPetMemory.findMany({where:{clienteId,petKey:key,kind:'vacina_documento'},select:{eventAt:true,title:true},orderBy:{eventAt:'desc'},take:50}),
    pet ? db.processo.findMany({where:{petId:key,pet:{clienteId}},select:{servico:true,status:true,createdAt:true},orderBy:{createdAt:'desc'},take:50}) : [],
    legacy && user.siggmaCliCod ? getZettaHistoriesByClient(user.siggmaCliCod) : [],
  ])
  const details = careDetails(profile?.details)
  const rows = [
    ['Espécie', pet?.especie ?? legacy?.especie], ['Raça',pet?.raca ?? legacy?.raca],
    ['Sexo',pet?.sexo ?? legacy?.sexo], ['Porte', profile?.size || pet?.porte || legacy?.porte],
    ['Nascimento',cardDate(profile?.birthday ?? pet?.nascimento ?? legacy?.dataNascimento)],
    ['Idade cadastrada',pet?.idade],['Peso (kg)',String(pet?.peso ?? legacy?.peso ?? '')],
    ['Observações do cadastro',pet?.observacoes ?? legacy?.comportamento],['Observações do tutor',profile?.notes],
    ...Object.entries(details).map(([k,v])=>[careFields[k as keyof typeof careFields],v]),
  ].flatMap(([label,value]) => label && value ? [{label,value}] : [])
  const photo = profile?.photo || pet?.fotoUrl || ''
  return { key, name:pet?.nome || legacy!.nome, owner:user.cliente!.nome, rows,
    photo: photo.length <= 400000 && /^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(photo) ? photo : null,
    services:[...history.map(h => [cardDate(h.createdAt),h.servico,h.status.replaceAll('_',' ')].join(' · ')),
      ...imported.filter(h=>!h.excluido && h.clienteId===user.siggmaCliCod && h.animalId===legacy?.id).slice(0,50).map(h=>[cardDate(h.datahora),h.tipoServico||h.evento||h.tipo,h.status].filter(Boolean).join(' · '))],
    vaccines:vaccinations.map(v=>[cardDate(v.eventAt),v.title].join(' · ')),
  }
}
export type PetCard = Awaited<ReturnType<typeof readPetCard>>
