import {describe,expect,it} from 'bun:test'
import {isNewAdminAlert} from '../src/lib/admin-alert-policy'
import type {AdminAlert} from '../src/lib/admin-requests'
const alert:AdminAlert={tab:'solicitacoes',title:'Solicitações',count:40,newestId:'a'}
describe('Alertas administrativos sem repetição do histórico',()=>{
 it('não abre pop-ups para o histórico ao entrar',()=>expect(isNewAdminAlert(null,alert)).toBe(false))
 it('não repete a mesma consulta',()=>expect(isNewAdminAlert([alert],{...alert})).toBe(false))
 it('mostra novo pedido mesmo com baixa simultânea',()=>expect(isNewAdminAlert([alert],{...alert,newestId:'b'})).toBe(true))
 it('mostra aumento de pendências',()=>expect(isNewAdminAlert([alert],{...alert,count:41,newestId:'b'})).toBe(true))
 it('não trata resolução de pendências como novidade',()=>expect(isNewAdminAlert([alert],{...alert,count:39})).toBe(false))
 it('não mostra categoria vazia',()=>expect(isNewAdminAlert([alert],{...alert,count:0,newestId:null})).toBe(false))
})
