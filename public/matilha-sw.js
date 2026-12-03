const OFFLINE='/sem-conexao.html'
const CACHE='matilha-offline-v1'
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(c=>c.add(new Request(OFFLINE,{credentials:'omit',cache:'reload'})))))
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('matilha-offline-') && k!==CACHE).map(k=>caches.delete(k))))))
self.addEventListener('fetch',event=>{
  const request=event.request,url=new URL(request.url)
  if(request.method!=='GET'||request.mode!=='navigate'||url.origin!==self.location.origin||url.pathname.startsWith('/api/'))return
  event.respondWith(fetch(request).catch(async()=>await (await caches.open(CACHE)).match(OFFLINE)||Response.error()))
})
self.addEventListener('push',event=>{
  let id
  try{id=event.data?.json()?.id}catch{}
  event.waitUntil(self.registration.showNotification('Matilha Prado',{body:'Você tem uma atualização na sua conta.',icon:'/icons/matilha-192.png',tag:typeof id==='string'?id.slice(0,100):undefined}))
})
self.addEventListener('notificationclick',event=>{event.notification.close();event.waitUntil(self.clients.openWindow('/#pets'))})
