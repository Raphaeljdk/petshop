import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import sharp from 'sharp'
import type { PetCard } from './pet-card'
import { cardQr } from './pet-card-format'

export async function renderCardPdf(card: PetCard) {
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold)
  const glyphs = new Set(font.getCharacterSet())
  let page = doc.addPage([420,595]), y = 552
  function write(value: string, heading = false) {
    const face=heading?bold:font, size=heading?15:11
    let line=''
    function draw() {
      if (y < 40) { page=doc.addPage([420,595]); y=552 }
      page.drawText(line,{x:30,y,font:face,size,color:heading?rgb(.55,.22,.03):rgb(.06,.11,.16)})
      y -= size+6; line=''
    }
    for (const word of value.normalize('NFC').split(/\s+/)) {
      const printable=Array.from(word,c=>glyphs.has(c.codePointAt(0)!)?c:' ').join('')
      if(line && face.widthOfTextAtSize(line+' '+printable,size)>360) draw()
      if(line) line+=' '
      for(const c of printable){ if(face.widthOfTextAtSize(line+c,size)>360) draw(); line+=c }
    }
    if(line) draw()
  }
  doc.setTitle('Carteirinha do pet | Matilha Prado')
  write('Matilha Prado',true); write('Carteirinha digital do pet')
  const qr=cardQr(card.key), count=qr.getModuleCount(), unit=92/(count+8)
  for(let row=0;row<count;row++) for(let col=0;col<count;col++) if(qr.isDark(row,col))
    page.drawRectangle({x:30+(col+4)*unit,y:y-(row+5)*unit,width:unit,height:unit,color:rgb(0,0,0)})
  if(card.photo){
    try{
      const bytes=await sharp(Buffer.from(card.photo.split(',')[1],'base64'),{limitInputPixels:12000000}).rotate().resize(180,180,{fit:'cover'}).png().toBuffer()
      page.drawImage(await doc.embedPng(bytes),{x:148,y:y-92,width:92,height:92})
    } catch { /* Fotos antigas ilegíveis podem ser atualizadas no perfil. */ }
  }
  y-=113; write(card.name,true); write('Tutor(a): '+card.owner)
  for(const {label,value} of card.rows)write(label+': '+value)
  for(const [title,items] of [['Últimos atendimentos',card.services],['Vacinas informadas pelo tutor',card.vaccines]] as const){
    y-=5;write(title,true)
    for(const item of items.length?items:['Nenhum registro disponível.'])write(item)
  }
  return doc.save()
}
