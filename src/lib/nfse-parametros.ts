import { request } from 'node:https'
export const NFSE_RESTRITA='https://sefin.producaorestrita.nfse.gov.br/API/SefinNacional'
export function urlConvenioNfse(municipio:string){
 if(!/^\d{7}$/.test(municipio))throw new Error('Código IBGE inválido.')
 return new URL(NFSE_RESTRITA+'/parametros_municipais/'+municipio+'/convenio')
}
export async function consultarConvenioNfse(municipio:string,cred:{pfx:Buffer;passphrase:string}):Promise<{status:number;dados:unknown}>{
 const url=urlConvenioNfse(municipio)
 return new Promise((resolve,reject)=>{
  const req=request(url,{method:'GET',pfx:cred.pfx,passphrase:cred.passphrase,minVersion:'TLSv1.2',rejectUnauthorized:true,headers:{Accept:'application/json'}},res=>{
   const chunks:Buffer[]=[];let size=0
   res.on('data',(chunk:Buffer)=>{size+=chunk.length;if(size>262144){req.destroy(new Error('Resposta acima do limite.'));return}chunks.push(chunk)})
   res.on('error',reject)
   res.on('end',()=>{
    let dados:unknown=null
    try{dados=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{}
    resolve({status:res.statusCode??0,dados})
   })
  })
  req.setTimeout(12000,()=>req.destroy(new Error('Tempo de consulta excedido.')))
  req.on('error',reject);req.end()
 })
}
