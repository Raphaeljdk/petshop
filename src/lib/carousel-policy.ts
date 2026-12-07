export const bannerLabels = {
  inicio: 'Boas-vindas',
  boutique: 'Boutique',
  spa: 'Spa',
} as const
export type Banner = keyof typeof bannerLabels
export const bannerIds = ['inicio', 'boutique', 'spa'] as const
export const bannerSteps = ['vista', 'loja', 'agenda', 'servicos', 'compra', 'reserva'] as const
export type BannerStep = typeof bannerSteps[number]
export type BannerAction = 'loja' | 'agenda' | 'servicos'
