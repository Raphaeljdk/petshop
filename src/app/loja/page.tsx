import { AuthScreen } from '@/components/auth/AuthScreen'
import { petStore, structuredJson, shopMetadata, storeDescription, storeTitle } from '@/lib/storefront-seo'
export const metadata = shopMetadata(storeTitle, storeDescription, '/loja')
export default function LojaPublica() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structuredJson(petStore) }} />
      <AuthScreen />
    </>
  )
}
