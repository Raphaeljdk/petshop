export const bannerLabels = {
  inicio: 'Boas-vindas',
  boutique: 'Boutique',
  spa: 'Spa',
  blog: 'Blog',
} as const
export type Banner = keyof typeof bannerLabels
export const bannerIds = ['inicio', 'boutique', 'spa', 'blog'] as const
export const bannerSteps = ['vista', 'loja', 'agenda', 'servicos', 'compra', 'reserva', 'blog'] as const
export type BannerStep = typeof bannerSteps[number]
export type BannerAction = 'loja' | 'agenda' | 'servicos' | 'blog'
