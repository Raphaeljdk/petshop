import {describe,test,expect} from 'bun:test'
import {operacaoPadrao,operacaoSchema,limiteOperacional} from '../src/lib/operacao-policy'
import {resumoComanda} from '../src/lib/comanda-financeiro'
const d=(h:string)=>new Date('2027-01-05T'+h+':00-03:00')
describe('capacidade operacional',()=>{
 test('começa suspensa e sem retorno automático',()=>{expect(operacaoPadrao.suspenso).toBe(true);expect(operacaoPadrao.retorno).toBeNull()})
 test('rejeita limites negativos e intervalos invertidos',()=>{expect(operacaoSchema.safeParse({limiteDiario:0}).success).toBe(false);expect(operacaoSchema.safeParse({bloqueios:[{inicio:d('11:00').toISOString(),fim:d('10:00').toISOString(),motivo:'Falta de água'}]}).success).toBe(false)})
 test('limite diário inclui outros profissionais',()=>{expect(limiteOperacional({...operacaoPadrao,limiteDiario:1},d('15:00'),d('16:00'),[{dataHora:d('09:00'),duracaoMinutos:60}])).toContain('diária')})
 test('sobreposição esgota última vaga',()=>{expect(limiteOperacional({...operacaoPadrao,limiteSimultaneo:1},d('10:00'),d('11:00'),[{dataHora:d('10:30'),duracaoMinutos:30}])).toContain('simultânea')})
 test('eventos adjacentes não contam como simultâneos',()=>{expect(limiteOperacional({...operacaoPadrao,limiteSimultaneo:2},d('10:00'),d('12:00'),[{dataHora:d('10:00'),duracaoMinutos:60},{dataHora:d('11:00'),duracaoMinutos:60}])).toBeNull()})
 test('intervalo de limpeza ocupa capacidade',()=>{expect(limiteOperacional({...operacaoPadrao,limiteSimultaneo:1,intervaloMinutos:15},d('11:00'),d('12:00'),[{dataHora:d('10:00'),duracaoMinutos:60}])).toContain('simultânea')})
 test('fim exclusivo permite atendimento depois de bloqueio',()=>{const c={...operacaoPadrao,bloqueios:[{inicio:d('10:00').toISOString(),fim:d('11:00').toISOString(),motivo:'Sem água'}]};expect(limiteOperacional(c,d('10:30'),d('11:30'),[])).toContain('bloqueado');expect(limiteOperacional(c,d('11:00'),d('12:00'),[])).toBeNull()})
 test('reserva sem duração conhecida usa limite conservador',()=>{expect(limiteOperacional({...operacaoPadrao,limiteSimultaneo:1},d('12:00'),d('13:00'),[{dataHora:d('09:00'),duracaoMinutos:null}])).toContain('simultânea')})
})
const paid=(id:string,total:number)=>({id,total,status:'concluida',mercadoPagoStatus:'approved',mercadoPagoId:'ORD-'+id})
const base={status:'novo',fechadaEm:null,principalCentavos:10000,extras:[],produtos:[],cobrancas:[]}
describe('comanda operacional e financeira',()=>{
 test('fechada não significa paga',()=>{const r=resumoComanda({...base,fechadaEm:new Date()});expect(r.operacional).toBe('Fechada');expect(r.financeiro).toBe('Não paga');expect(r.saldoCentavos).toBe(10000)})
 test('sinal é parcial e complemento quita',()=>{const signal=paid('sinal',50);expect(resumoComanda({...base,cobrancas:[signal]}).financeiro).toBe('Parcialmente paga');expect(resumoComanda({...base,cobrancas:[signal,paid('saldo',50)]}).financeiro).toBe('Paga integralmente')})
 test('pagamento agrupado não duplica receita',()=>{const group=paid('grupo',30);const r=resumoComanda({...base,extras:[{status:'autorizado',precoCentavos:1000},{status:'realizado',precoCentavos:2000}],cobrancas:[paid('principal',100),group,group]});expect(r.pagoCentavos).toBe(13000);expect(r.totalCentavos).toBe(13000)})
 test('recusa de adicional não cria dívida',()=>{expect(resumoComanda({...base,extras:[{status:'recusado',precoCentavos:1000}]}).totalCentavos).toBe(10000)})
 test('pagamento simulado não quita comanda',()=>{expect(resumoComanda({...base,cobrancas:[{...paid('s',100),mercadoPagoId:'SIM-1'}]}).pagoCentavos).toBe(0)})
 test('estorno exige conciliação sem inventar valor',()=>{const r=resumoComanda({...base,cobrancas:[{...paid('s',100),mercadoPagoStatus:'refunded',status:'cancelada'}]});expect(r.conciliacaoNecessaria).toBe(true);expect(r.estornadoCentavos).toBeNull();expect(r.saldoCentavos).toBeNull()})
})
