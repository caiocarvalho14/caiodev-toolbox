// src/pages/modules/analises/lib/xlsx.ts
// Gerador mínimo de planilhas .xlsx (Office Open XML) no navegador: várias abas, cabeçalho estilizado,
// formatos numéricos, fórmulas (com valor já calculado, para aparecer mesmo em visualizadores que
// não recalculam), linha/colunas congeladas e filtro. Compactação com fflate.
import { zipSync, strToU8 } from 'fflate'

export type Formato = 'texto' | 'inteiro' | 'decimal' | 'moeda'

export interface ColunaXlsx {
  titulo: string
  largura: number // em caracteres
  formato: Formato
}

export interface Formula {
  formula: string // em inglês e com vírgulas, como no arquivo (ex.: IF(E2=0,"x",D2))
  valor: string | number | null // resultado já calculado
}

export type CelulaXlsx = string | number | null | Formula

export interface AbaXlsx {
  nome: string
  colunas: ColunaXlsx[]
  linhas: CelulaXlsx[][]
  filtro?: boolean
  congelarLinhas?: number // linhas fixas no topo (padrão: 1, o cabeçalho)
  congelarColunas?: number
  /** índices (0 = primeira linha de dados) das linhas em negrito, ex.: total */
  negrito?: number[]
}

// estilos (cellXfs): 0 padrão | 1 cabeçalho | 2..5 texto/inteiro/decimal/moeda | 6..9 os mesmos em negrito
const ESTILO: Record<Formato, number> = { texto: 2, inteiro: 3, decimal: 4, moeda: 5 }

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="3"><numFmt numFmtId="164" formatCode="#,##0;(#,##0);-"/><numFmt numFmtId="165" formatCode="#,##0.000;(#,##0.000);-"/><numFmt numFmtId="166" formatCode="#,##0.00;(#,##0.00);-"/></numFmts>
<fonts count="4"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Arial"/><family val="2"/></font><font><sz val="10"/><name val="Arial"/><family val="2"/></font><font><b/><sz val="10"/><name val="Arial"/><family val="2"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1F4E78"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="10">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="164" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyNumberFormat="1"/>
<xf numFmtId="165" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyNumberFormat="1"/>
<xf numFmtId="166" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyNumberFormat="1"/>
<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="164" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyNumberFormat="1"/>
<xf numFmtId="165" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyNumberFormat="1"/>
<xf numFmtId="166" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyNumberFormat="1"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`

const esc = (s: string) =>
  s
    // caracteres de controle não são permitidos em XML
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

/** 0 → A, 25 → Z, 26 → AA */
export function letraColuna(i: number) {
  let s = ''
  let n = i + 1
  while (n > 0) {
    const r = (n - 1) % 26
    s = String.fromCharCode(65 + r) + s
    n = Math.floor((n - 1) / 26)
  }
  return s
}

const nomeAbaSeguro = (nome: string) => nome.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Planilha'

function celula(ref: string, v: CelulaXlsx, estilo: number): string {
  if (v == null || v === '') return `<c r="${ref}" s="${estilo}"/>`
  if (typeof v === 'number') return Number.isFinite(v) ? `<c r="${ref}" s="${estilo}"><v>${v}</v></c>` : `<c r="${ref}" s="${estilo}"/>`
  if (typeof v === 'string') return `<c r="${ref}" s="${estilo}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`
  const f = `<f>${esc(v.formula)}</f>`
  if (typeof v.valor === 'string') return `<c r="${ref}" s="${estilo}" t="str">${f}<v>${esc(v.valor)}</v></c>`
  if (typeof v.valor === 'number' && Number.isFinite(v.valor)) return `<c r="${ref}" s="${estilo}">${f}<v>${v.valor}</v></c>`
  return `<c r="${ref}" s="${estilo}">${f}</c>`
}

function planilha(aba: AbaXlsx): string {
  const linhasFixas = aba.congelarLinhas ?? 1
  const colunasFixas = aba.congelarColunas ?? 0
  const negrito = new Set(aba.negrito ?? [])
  let pane = ''
  if (linhasFixas > 0 || colunasFixas > 0) {
    const topLeft = `${letraColuna(colunasFixas)}${linhasFixas + 1}`
    const ativo = linhasFixas > 0 && colunasFixas > 0 ? 'bottomRight' : linhasFixas > 0 ? 'bottomLeft' : 'topRight'
    pane = `<pane${colunasFixas ? ` xSplit="${colunasFixas}"` : ''}${linhasFixas ? ` ySplit="${linhasFixas}"` : ''} topLeftCell="${topLeft}" activePane="${ativo}" state="frozen"/><selection pane="${ativo}" activeCell="${topLeft}" sqref="${topLeft}"/>`
  }
  const cols = aba.colunas.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.largura}" customWidth="1"/>`).join('')
  const cab = `<row r="1" ht="30" customHeight="1">${aba.colunas.map((c, i) => celula(`${letraColuna(i)}1`, c.titulo, 1)).join('')}</row>`
  const corpo = aba.linhas
    .map((l, li) => {
      const r = li + 2
      const extra = negrito.has(li) ? 4 : 0
      return `<row r="${r}">${l.map((v, ci) => celula(`${letraColuna(ci)}${r}`, v, ESTILO[aba.colunas[ci]?.formato ?? 'texto'] + extra)).join('')}</row>`
    })
    .join('')
  const ultimaRef = `${letraColuna(aba.colunas.length - 1)}${aba.linhas.length + 1}`
  const filtro = aba.filtro && aba.linhas.length > 0 ? `<autoFilter ref="A1:${ultimaRef}"/>` : ''
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><dimension ref="A1:${ultimaRef}"/><sheetViews><sheetView workbookViewId="0">${pane}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${cols}</cols><sheetData>${cab}${corpo}</sheetData>${filtro}</worksheet>`
}

export function gerarXlsx(abas: AbaXlsx[]): Blob {
  const nomes = abas.map((a) => nomeAbaSeguro(a.nome))
  const arquivos: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${abas
        .map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)
        .join('')}</Types>`
    ),
    '_rels/.rels': strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`
    ),
    'xl/workbook.xml': strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>${nomes
        .map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
        .join('')}</sheets><definedNames>${abas
        .map((a, i) =>
          a.filtro && a.linhas.length > 0
            ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${esc(nomes[i])}'!$A$1:$${letraColuna(a.colunas.length - 1)}$${a.linhas.length + 1}</definedName>`
            : ''
        )
        .join('')}</definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${abas
        .map(
          (_, i) =>
            `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
        )
        .join('')}<Relationship Id="rId${abas.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`
    ),
    'xl/styles.xml': strToU8(STYLES),
  }
  abas.forEach((a, i) => {
    arquivos[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(planilha(a))
  })
  const zip = zipSync(arquivos, { level: 6 })
  return new Blob([zip], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
}

export function baixarArquivo(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nome
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
