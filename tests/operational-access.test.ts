import { describe, expect, test } from 'bun:test'
import { isAndreOperator, isOperationalOperator, isOperationalEmail, canViewAppointments, canScheduleBath, canViewDeliveryAddresses, roleForTeamInvitation, invitationHash, invitationHashes, invitationRole } from '../src/lib/operational-access'

describe('permissões individuais do André', () => {
  const andre = { email: 'Andreflavieira21@gmail.com', role: 'KANBAN' }
  const kanban = { email: 'agenda@matilha.prado@gmail.com', role: 'KANBAN' }
  const cliente = { email: 'andreflavieira21@gmail.com', role: 'CLIENTE' }
  test('o André com conta KANBAN pode agendar banho e consultar agenda e endereços', () => {
    expect(isAndreOperator(andre)).toBe(true)
    expect(canViewAppointments(andre)).toBe(true)
    expect(canScheduleBath(andre)).toBe(true)
    expect(canViewDeliveryAddresses(andre)).toBe(true)
  })
  test('outro Kanban ou conta cliente com mesmo e-mail não ganha acesso', () => {
    expect(canViewAppointments(kanban)).toBe(false)
    expect(canViewDeliveryAddresses(kanban)).toBe(false)
    expect(canScheduleBath(cliente)).toBe(false)
    expect(isAndreOperator(cliente)).toBe(false)
    expect(canViewAppointments(null)).toBe(false)
  })
  test('convite do André nunca cria administrador, inclusive com letras maiúsculas', () => {
    expect(roleForTeamInvitation('Andreflavieira21@gmail.com')).toBe('KANBAN')
    expect(roleForTeamInvitation('andre.matilhaprado@gmail.com')).toBe('KANBAN')
    expect(isAndreOperator({email:'andre.matilhaprado@gmail.com',role:'KANBAN'})).toBe(false)
    expect(roleForTeamInvitation(' matilhaprado@gmail.com ')).toBe('ADMIN')
  })
  test('ADMIN continua com acesso administrativo normal', () => {
    expect(canViewAppointments({ role: 'ADMIN', email: 'qualquer@empresa.com' })).toBe(true)
  })
})


describe('perfil operacional do Aleksander', () => {
  const aleksander = { email: 'Aleksanderprado97@icloud.com', role: 'KANBAN' }
  test('Aleksander recebe acesso equivalente ao André sem privilégios ADMIN', () => {
    expect(isOperationalEmail(aleksander.email)).toBe(true)
    expect(isOperationalOperator(aleksander)).toBe(true)
    expect(canViewAppointments(aleksander)).toBe(true)
    expect(canScheduleBath(aleksander)).toBe(true)
    expect(canViewDeliveryAddresses(aleksander)).toBe(true)
    expect(roleForTeamInvitation(aleksander.email)).toBe('KANBAN')
    expect(isOperationalOperator({ ...aleksander, role: 'CLIENTE' })).toBe(false)
    expect(roleForTeamInvitation('outro@exemplo.com')).toBe('ADMIN')
  })
})

describe('convites com perfil explícito', () => {
  const hash = 'a'.repeat(64)
  test('equipe nunca cria administrador mesmo para e-mails sem cadastro anterior', () => {
    expect(invitationRole('novo@example.test', invitationHash('equipe',hash))).toBe('KANBAN')
    expect(invitationRole('novo@example.test', hash, true)).toBe('KANBAN')
    expect(invitationRole('novo@example.test', invitationHash('administrador',hash), true)).toBe('ADMIN')
    expect(invitationRole('andreflavieira21@gmail.com', invitationHash('administrador',hash))).toBe('KANBAN')
    expect(invitationRole('novo@example.test', invitationHash('contador',hash))).toBe('CONTADOR')
  })
  test('aceitação reconhece todos os formatos e preserva bootstrap administrativo antigo',()=>{
    expect(invitationHashes(hash)).toEqual([hash,'equipe:'+hash,'administrador:'+hash,'contador:'+hash])
    expect(invitationRole('novo@example.test',hash)).toBe('ADMIN')
  })
})
