import { pendenciasClassificacaoSimples, type CamposFiscaisSimples } from './fiscal-simples-produto'

type Produto = CamposFiscaisSimples & { id:string; nome:string; sku:string|null; categoria:string }
const campos = ['ncm','cest','cfop','origem','csosn','unidadeFiscal','gtinFiscal','pisCst','cofinsCst','ipiCst','ibsCbsCst','ibsCbsClassTrib'] as const
// Prevent spreadsheet formula injection from product names or imported codes.
function celula(value:unknown) {
 const raw=String(value??'')
 const segura=/^[\s\u0000-\u001f]*[=+@-]/.test(raw)? "'"+raw:raw
 return '"'+segura.replace(/"/g,'""')+'"'
}
export function exportarPendenciasFiscais(produtos:Produto[]) {
 const linhas=[['ID','SKU','Produto','Categoria',...campos,'Pendências','Referência contábil','Responsável pela revisão']]
 for(const p of produtos){
  const pendencias=pendenciasClassificacaoSimples(p)
  if(!pendencias.length)continue
  linhas.push([p.id,p.sku??'',p.nome,p.categoria,...campos.map(c=>p[c]??''),pendencias.join(' | '),'',''])
 }
 return '\uFEFF'+linhas.map(l=>l.map(celula).join(';')).join('\r\n')
}
