import { expect, test } from 'bun:test'
import { PDFDocument } from 'pdf-lib'
import { cardDate,cardPath,cardQr } from '../src/lib/pet-card-format'
import { renderCardPdf } from '../src/lib/pet-card-pdf'
import { careDetails } from '../src/lib/pet-profile-fields'
import { allowedPushEndpoint } from '../src/lib/portal-push'
import { currentStage } from '../src/lib/grooming-stages'
test('QR usa identificador e a data preserva o dia do cadastro',()=>{
  expect(cardPath('zetta:42')).toBe('/carteirinha/zetta%3A42')
  expect(cardQr('pet-42').createDataURL(3,12)).toStartWith('data:image/gif;base64,')
  expect(cardDate('2021-06-10')).toBe('10/06/2021')
})
test('PDF de cuidados permite acentos e múltiplas páginas',async()=>{
  const file=await renderCardPdf({key:'abc',name:'Açúcar',owner:'Tutor',photo:null,rows:[],services:Array(100).fill('Banho e tosa'),vaccines:[]})
  expect((await PDFDocument.load(file)).getPageCount()).toBeGreaterThan(1)
})
test('campos antigos e a ordem dos registros do Kanban são preservados',()=>{
  expect(careDetails(null)).toEqual({})
  expect(careDetails({allergies:' algodão ',other:1})).toEqual({allergies:'algodão'})
  expect(currentStage([{acao:'enviar_checkin'},{acao:'etapa_secagem'}])).toBe(2)
})
test('push só admite serviços de entrega dos navegadores',()=>{
  expect(allowedPushEndpoint('https://fcm.googleapis.com/fcm/send/a')).toBe(true)
  expect(allowedPushEndpoint('https://127.0.0.1')).toBe(false)
  expect(allowedPushEndpoint('https://example.test')).toBe(false)
})
