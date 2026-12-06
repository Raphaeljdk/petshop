import type { Metadata } from 'next'
import { MATILHA_CONTACT } from './matilha-contact'
export const storeOrigin = 'https://www.matilhaprado.com.br'
export const storeTitle = 'Matilha Prado | Pet shop, banho e tosa em Santana, São Paulo'
export const storeDescription =
  'Conheça a boutique pet da Matilha Prado, confira produtos disponíveis e agende banho e tosa na Avenida Água Fria, em Santana, São Paulo.'
export function shopMetadata(
  title: string,
  description: string,
  path: string,
  image?: string | null,
): Metadata {
  const url = storeOrigin + path,
    img = image && /^https:\/\//.test(image) ? image : storeOrigin + '/images/vitrine/compartilhar.jpg'
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: 'website',
      locale: 'pt_BR',
      siteName: 'Matilha Prado',
      title,
      description,
      url,
      images: [{ url: img, alt: title }],
    },
    twitter: { card: 'summary_large_image', title, description, images: [img] },
    robots:
      process.env.VERCEL_ENV === 'preview'
        ? { index: false, follow: false }
        : { index: true, follow: true },
  }
}
export const petStore = {
  '@context': 'https://schema.org',
  '@type': 'PetStore',
  '@id': storeOrigin + '/#loja',
  name: 'Matilha Prado',
  url: storeOrigin,
  image: storeOrigin + '/images/vitrine/compartilhar.jpg',
  telephone: '+' + MATILHA_CONTACT.whatsappNumber,
  hasMap: MATILHA_CONTACT.google,
  address: {
    '@type': 'PostalAddress',
    streetAddress: 'Av. Água Fria, 1647',
    addressLocality: 'São Paulo',
    addressRegion: 'SP',
    addressCountry: 'BR',
  },
  sameAs: [MATILHA_CONTACT.instagram],
}
export function structuredJson(value: unknown) {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026')
}
