import { test, expect, spyOn } from 'bun:test'
import { ceiling, productQuery, topicFor } from '../src/lib/assistant-policy'
import { classifyPublic } from '../src/lib/assistant-provider'
import { handleAssistantWhatsApp } from '../src/lib/assistant-whatsapp'
test('busca mantém marca e filtro monetário em reais', () => {
  expect(ceiling('quero KONG até R$ 34,50')).toBe(34.5)
  expect(productQuery('quero KONG até R$ 34,50')).toBe('kong')
  expect(ceiling('coleira para cachorro')).toBeNull()
})
test('distingue consultas privadas, saúde e agendamento', () => {
  expect(topicFor('quanto vendemos hoje?')).toBe('gestao')
  expect(topicFor('acompanhar meus pedidos')).toBe('pedidos')
  expect(topicFor('meu cão sente dor, quero um produto')).toBe('saude')
  expect(topicFor('preciso remarcar meu banho')).toBe('remarcar')
  expect(topicFor('quero trocar o horário')).toBe('remarcar')
})
test('integrações desligadas não efetuam chamadas externas', async () => {
  const saved = [
    process.env.MATILHA_AI_APPROVED,
    process.env.MATILHA_HUSKY_WHATSAPP_APPROVED,
  ]
  const calls = spyOn(globalThis, 'fetch').mockRejectedValue(
    new Error('Rede desabilitada no teste'),
  )
  try {
    delete process.env.MATILHA_AI_APPROVED
    delete process.env.MATILHA_HUSKY_WHATSAPP_APPROVED
    expect(await classifyPublic('quero um brinquedo', 'produtos')).toBe(
      'produtos',
    )
    await handleAssistantWhatsApp({
      object: 'whatsapp_business_account',
      entry: [],
    })
    expect(calls).not.toHaveBeenCalled()
  } finally {
    calls.mockRestore()
    ;['MATILHA_AI_APPROVED', 'MATILHA_HUSKY_WHATSAPP_APPROVED'].forEach(
      (k, i) => {
        if (saved[i] === undefined) delete process.env[k]
        else process.env[k] = saved[i]
      },
    )
  }
})
