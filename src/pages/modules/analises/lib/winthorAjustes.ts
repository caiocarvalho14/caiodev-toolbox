// src/pages/modules/analises/lib/winthorAjustes.ts
// Interpreta o PDF do WinThor "1165 - Relatório Ajustes de Estoque" (modo Analítico) a partir dos textos
// posicionados de cada página. Colunas: Rua | Cod. Produto | Embalagem | Oper. | Motivo 1 | Motivo 2 |
// Num. Lote | ICMS | Qtde | P.Custo | Vl.Ajuste | Num.Doc. | Funcionário.
// Funções puras (sem PDF.js aqui): a extração dos textos fica em pdfTexto.ts.

export interface ItemTexto {
  str: string
  x: number
  y: number // em PDF o y cresce para cima
  pagina: number
}

export interface AjusteLinha {
  codigo: string
  produto: string
  embalagem: string | null
  operacao: string | null // ex.: SI (saída inventário), EI (entrada inventário)
  qtde: number // com sinal, como no relatório
  custo: number | null
  valor: number | null // Vl.Ajuste, com sinal
  documento: string | null
  data: string | null // DATA DO ACERTO
}

export interface RelatorioAjustes {
  titulo: string | null
  operacao: string | null // "Entradas" / "Saídas"
  usuario: string | null
  periodo: string | null
  departamento: string | null
  linhas: AjusteLinha[]
  /** totais impressos no fim do relatório (TOTAL GERAL), para conferir a leitura */
  totalQtde: number | null
  totalValor: number | null
  produtosListados: number | null
}

const RE_QTDE = /^-?\d{1,3}(\.\d{3})*,\d{6}$|^-?\d+,\d{6}$/
const RE_DUAS = /^-?\d{1,3}(\.\d{3})*,\d{2}$|^-?\d+,\d{2}$/
const RE_PRODUTO = /^(\d{1,9})\s+(\S.*)$/
const RE_EMBALAGEM_NO_FIM = /\s+((?:UN|UND|CX|PC|PCA|PCT|PT|RL|KG|MT|M|JG|SC|GL|LT|PAR|CJ|DZ|TB|FD|BD|CTL|CXT|KIT|BL|FR|GR)(?:\/[\w.,-]+)?)$/

export const numeroBr = (s: string) => Number(s.replace(/\./g, '').replace(',', '.'))

interface Linha {
  pagina: number
  y: number
  itens: ItemTexto[] // ordenados por x
}

function agruparLinhas(itens: ItemTexto[]): Linha[] {
  const mapa = new Map<string, Linha>()
  for (const it of itens) {
    if (!it.str.trim()) continue
    const y = Math.round(it.y)
    const k = `${it.pagina}:${y}`
    const l = mapa.get(k) ?? { pagina: it.pagina, y, itens: [] }
    l.itens.push({ ...it, str: it.str.trim() })
    mapa.set(k, l)
  }
  const linhas = [...mapa.values()]
  for (const l of linhas) l.itens.sort((a, b) => a.x - b.x)
  // ordem de leitura: página, de cima para baixo
  return linhas.sort((a, b) => a.pagina - b.pagina || b.y - a.y)
}

/** Valor de um campo do cabeçalho: o texto mais à esquerda à direita do rótulo, na mesma altura (±2). */
function campoCabecalho(linhas: Linha[], rotulo: string): string | null {
  for (const l of linhas) {
    const r = l.itens.find((i) => i.str === rotulo)
    if (!r) continue
    const candidatos = linhas
      .filter((o) => o.pagina === l.pagina && Math.abs(o.y - l.y) <= 2)
      .flatMap((o) => o.itens)
      .filter((i) => i.x > r.x && !i.str.endsWith(':'))
      .sort((a, b) => a.x - b.x)
    return candidatos[0]?.str ?? null
  }
  return null
}

interface Colunas {
  embalagem: number
  operacao: number
  divisaoCustoValor: number // x que separa P.Custo de Vl.Ajuste
  documento: number
}

export function interpretarAjustes(itens: ItemTexto[]): RelatorioAjustes {
  const linhas = agruparLinhas(itens)
  const primeira = linhas.filter((l) => l.pagina === 1)

  const relatorio: RelatorioAjustes = {
    titulo: primeira.flatMap((l) => l.itens).find((i) => /Relat[óo]rio Ajustes de Estoque/i.test(i.str))?.str ?? null,
    operacao: campoCabecalho(primeira, 'Operação:'),
    usuario: campoCabecalho(primeira, 'Usuário:'),
    periodo: campoCabecalho(primeira, 'Período acerto:'),
    departamento: campoCabecalho(primeira, 'Departamento:'),
    linhas: [],
    totalQtde: null,
    totalValor: null,
    produtosListados: null,
  }

  let col: Colunas | null = null
  let data: string | null = null
  const consumidos = new Set<ItemTexto>()

  for (let i = 0; i < linhas.length; i++) {
    const l = linhas[i]
    const textos = l.itens.map((t) => t.str)

    // cabeçalho da tabela (repete em cada página / data)
    if (textos.includes('Qtde') && textos.includes('Vl.Ajuste')) {
      const x = (nome: string) => l.itens.find((t) => t.str === nome)?.x
      const custo = x('P.Custo') ?? 670
      const valor = x('Vl.Ajuste') ?? 729
      col = {
        embalagem: x('Embalagem') ?? 215,
        operacao: x('Oper.') ?? 262,
        divisaoCustoValor: (custo + valor) / 2,
        documento: x('Num.Doc.') ?? 769,
      }
      continue
    }

    const m = textos.join(' ').match(/DATA DO ACERTO:\s*(\d{2}\/\d{2}\/\d{4})/)
    if (m) {
      data = m[1]
      continue
    }

    // total geral: "969 Produtos Listados  TOTAL GERAL:  -5.121,00  -74.108,30" (os números podem cair na linha de baixo)
    if (textos.some((t) => t.includes('TOTAL GERAL'))) {
      const n = textos.join(' ').match(/(\d+)\s+Produtos Listados/)
      if (n) relatorio.produtosListados = Number(n[1])
      let nums = l.itens.filter((t) => RE_DUAS.test(t.str))
      const abaixo = linhas[i + 1]
      if (nums.length < 2 && abaixo && abaixo.pagina === l.pagina && l.y - abaixo.y <= 3) {
        nums = [...nums, ...abaixo.itens.filter((t) => RE_DUAS.test(t.str))]
      }
      nums.sort((a, b) => a.x - b.x)
      if (nums[0]) relatorio.totalQtde = numeroBr(nums[0].str)
      if (nums[1]) relatorio.totalValor = numeroBr(nums[1].str)
      continue
    }

    if (!col) continue
    const prod = l.itens.find((t) => t.x < col!.embalagem && RE_PRODUTO.test(t.str) && !/Produtos Listados/.test(t.str))
    const qtdeItem = l.itens.find((t) => RE_QTDE.test(t.str))
    if (!prod || !qtdeItem) continue

    const [, codigo, nome] = prod.str.match(RE_PRODUTO)!
    const duas = l.itens.filter((t) => RE_DUAS.test(t.str) && !consumidos.has(t))
    const custoItem = duas.find((t) => t.x < col!.divisaoCustoValor)
    let valorItem = duas.find((t) => t.x >= col!.divisaoCustoValor)
    // Vl.Ajuste que não coube na linha é impresso logo abaixo (1 ponto mais baixo)
    if (!valorItem) {
      const abaixo = linhas[i + 1]
      if (abaixo && abaixo.pagina === l.pagina && l.y - abaixo.y <= 3) {
        valorItem = abaixo.itens.find((t) => RE_DUAS.test(t.str) && t.x >= col!.divisaoCustoValor && !consumidos.has(t))
      }
    }
    if (valorItem) consumidos.add(valorItem)

    let embalagem = l.itens.find((t) => t !== prod && t.x >= col!.embalagem - 15 && t.x < col!.operacao - 2)?.str ?? null
    let produto = nome.trim()
    // às vezes o PDF junta a embalagem no fim do nome ("CONEXAO ... DN50 UN"): separa quando é uma unidade conhecida
    if (!embalagem) {
      const fim = produto.match(RE_EMBALAGEM_NO_FIM)
      if (fim && fim.index! > 0) {
        embalagem = fim[1]
        produto = produto.slice(0, fim.index).trim()
      }
    }
    const operacao = l.itens.find((t) => Math.abs(t.x - col!.operacao) <= 15 && /^[A-Z]{1,3}$/.test(t.str))?.str ?? null
    const documento = l.itens.find((t) => t.x >= col!.documento - 20 && /^\d{4,}$/.test(t.str))?.str ?? null

    relatorio.linhas.push({
      codigo,
      produto,
      embalagem,
      operacao,
      qtde: numeroBr(qtdeItem.str),
      custo: custoItem ? numeroBr(custoItem.str) : null,
      valor: valorItem ? numeroBr(valorItem.str) : null,
      documento,
      data,
    })
  }

  return relatorio
}

/** Confere a leitura com o TOTAL GERAL impresso no relatório. */
export function conferirTotais(r: RelatorioAjustes) {
  const soma = (f: (l: AjusteLinha) => number) => Math.round(r.linhas.reduce((s, l) => s + f(l), 0) * 100) / 100
  const qtde = soma((l) => l.qtde)
  const valor = soma((l) => l.valor ?? 0)
  const okQtde = r.totalQtde == null || Math.abs(qtde - r.totalQtde) < 0.01
  // o valor impresso por linha é arredondado: tolera alguns centavos de diferença no total
  const okValor = r.totalValor == null || Math.abs(valor - r.totalValor) <= Math.max(0.05, r.linhas.length * 0.005)
  const okLinhas = r.produtosListados == null || r.linhas.length === r.produtosListados
  return { qtde, valor, linhas: r.linhas.length, ok: okQtde && okValor && okLinhas, okQtde, okValor, okLinhas }
}
