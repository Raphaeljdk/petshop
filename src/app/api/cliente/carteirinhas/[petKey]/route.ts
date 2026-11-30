import { experienceError } from '@/lib/customer-experience'
import { readPetCard } from '@/lib/pet-card'
import { renderCardPdf } from '@/lib/pet-card-pdf'
export const dynamic = 'force-dynamic'
export async function GET(_:Request,{params}:{params:Promise<{petKey:string}>}) {
  try {
    const card=await readPetCard((await params).petKey)
    return new Response(Buffer.from(await renderCardPdf(card)),{headers:{'Content-Type':'application/pdf','Content-Disposition':'attachment; filename="carteirinha-matilha.pdf"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})
  }catch(e){const r=experienceError(e);r.headers.set('Cache-Control','private, no-store');return r}
}
