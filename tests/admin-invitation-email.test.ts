import {test,expect} from 'bun:test'
import {invitationMailConfig} from '../src/lib/client-invitations'

test('convites de equipe aceitam remetente Resend existente e priorizam remetente específico',()=>{
  const keys=['RESEND_API_KEY','INVITATION_EMAIL_FROM','APP_URL','NEXTAUTH_URL'] as const
  const before=Object.fromEntries(keys.map(k=>[k,process.env[k]]))
  try {
    process.env.RESEND_API_KEY='test-key'
    process.env.APP_URL='https://example.test'
    delete process.env.INVITATION_EMAIL_FROM
    expect(invitationMailConfig('equipe@example.test').configured).toBe(true)
    expect(invitationMailConfig('equipe@example.test').from).toBe('equipe@example.test')
    expect(invitationMailConfig().configured).toBe(false)
    process.env.INVITATION_EMAIL_FROM='convites@example.test'
    expect(invitationMailConfig('equipe@example.test').from).toBe('convites@example.test')
    process.env.APP_URL='http://example.test'
    expect(invitationMailConfig('equipe@example.test').configured).toBe(false)
  } finally {
    for(const key of keys){if(before[key]===undefined)delete process.env[key];else process.env[key]=before[key]}
  }
})
