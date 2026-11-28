import { cookies } from 'next/headers'
import { COOKIE_NAME } from '@/lib/auth-cookies'
import { HomeEntry } from '@/components/auth/HomeEntry'

import { petStore, shopMetadata, storeTitle, storeDescription, structuredJson } from '@/lib/storefront-seo'
export const metadata = shopMetadata(storeTitle, storeDescription, '/')
export default async function Home() {
  const mayHaveSession = (await cookies()).has(COOKIE_NAME)
  return (
    <>
      {!mayHaveSession && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structuredJson(petStore) }} />
      )}
      <HomeEntry mayHaveSession={mayHaveSession} />
    </>
  )
}
