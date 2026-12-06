import { notFound } from 'next/navigation'
import { getUsuarioLogado } from '@/lib/auth-helpers'
import { editionView } from '@/lib/management-editorial'
import { AuthScreen } from '@/components/auth/AuthScreen'
export const metadata = {
  title: 'Prévia editorial | Matilha Prado',
  robots: { index: false, follow: false },
}
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  if ((await getUsuarioLogado())?.role !== 'ADMIN') notFound()
  const edition = await editionView((await params).id)
  if (!edition) notFound()
  return (
    <>
      <p role="status" className="bg-amber-100 text-center p-2 text-black">
        Prévia de {edition.title}
      </p>
      <AuthScreen editorialPreview={edition} />
    </>
  )
}
