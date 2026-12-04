import { zipSync, strToU8 } from 'fflate'
import { PDFDocument, StandardFonts } from 'pdf-lib'
import type { Report } from './management-policy'
const xml = (v: string) =>
  v
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
function col(i: number) {
  let s = ''
  for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s
  return s
}
export function writeExcel(r: Report) {
  const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main',
    rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
    pack = 'http://schemas.openxmlformats.org/package/2006/relationships'
  const cells = [r.columns, ...r.rows]
    .map(
      (row, i) =>
        '<row r="' +
        (i + 1) +
        '">' +
        row
          .map((v, j) => {
            const ref = col(j) + (i + 1)
            return typeof v === 'number' && Number.isFinite(v)
              ? '<c r="' + ref + '"><v>' + v + '</v></c>'
              : '<c r="' +
                  ref +
                  '" t="inlineStr"><is><t xml:space="preserve">' +
                  xml(String(v ?? '')) +
                  '</t></is></c>'
          })
          .join('') +
        '</row>',
    )
    .join('')
  const files = {
    '[Content_Types].xml':
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    '_rels/.rels':
      '<Relationships xmlns="' +
      pack +
      '"><Relationship Id="rId1" Type="' +
      rel +
      '/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml':
      '<workbook xmlns="' +
      main +
      '" xmlns:r="' +
      rel +
      '"><sheets><sheet name="Matilha Prado" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels':
      '<Relationships xmlns="' +
      pack +
      '"><Relationship Id="rId1" Type="' +
      rel +
      '/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/worksheets/sheet1.xml':
      '<worksheet xmlns="' +
      main +
      '"><cols>' +
      r.columns
        .map(
          (_, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="26" customWidth="1"/>',
        )
        .join('') +
      '</cols><sheetData>' +
      cells +
      '</sheetData></worksheet>',
  }
  return zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])))
}
export async function writePdf(r: Report, title: string) {
  const doc = await PDFDocument.create(),
    font = await doc.embedFont(StandardFonts.Helvetica),
    bold = await doc.embedFont(StandardFonts.HelveticaBold),
    chars = new Set(font.getCharacterSet())
  let page = doc.addPage([842, 595]),
    y = 554
  function line(s: string, heading = false) {
    if (y < 38) {
      page = doc.addPage([842, 595])
      y = 554
    }
    page.drawText(s, { x: 32, y, size: 10, font: heading ? bold : font })
    y -= 15
  }
  line('Matilha Prado | ' + title, true)
  y -= 6
  if (!r.rows.length) line('Nenhum registro no período.')
  for (const row of r.rows) {
    let buffer = ''
    const full = row.map((v, i) => r.columns[i] + ' = ' + (v ?? '—')).join('  |  ')
    for (const word of Array.from(full, (c) => (chars.has(c.codePointAt(0)!) ? c : ' '))
      .join('')
      .match(/\S{1,80}/g) || []) {
      if (buffer && font.widthOfTextAtSize(buffer + ' ' + word, 10) > 770) {
        line(buffer)
        buffer = ''
      }
      buffer += (buffer ? ' ' : '') + word
    }
    if (buffer) line(buffer)
    y -= 4
  }
  return doc.save()
}
