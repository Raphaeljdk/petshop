'use client'
import {useEffect,useState} from 'react'
import {operacaoPadrao,type OperacaoConfig} from '@/lib/operacao-policy'
export function useOperacao(){
 const [config,setConfig]=useState<OperacaoConfig>(operacaoPadrao)
 useEffect(()=>{let active=true;const load=async()=>{try{const r=await fetch('/api/operacao',{cache:'no-store'});if(!r.ok)return;const j=await r.json();if(active)setConfig({...operacaoPadrao,...j.config})}catch{}};void load();const id=setInterval(()=>{if(!document.hidden)void load()},30000);return()=>{active=false;clearInterval(id)}},[])
 return config
}
