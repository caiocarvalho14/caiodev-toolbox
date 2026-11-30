// src/pages/modules/analises/lib/inventarioDivergencia.ts
// Cruzamento "Inventário × Conferência de divergência" a partir de dois relatórios 1165 do WinThor:
//  - retirada: ajustes de SAÍDA lançados pela equipe de inventário (itens retirados do estoque)
//  - encontrada: ajustes de ENTRADA lançados pela equipe de conferência de divergência (itens encontrados)
// Uma linha por código, com o que foi retirado, o que foi encontrado, as diferenças e a situação.
import type { RelatorioAjustes } from './winthorAjustes'

export type Situacao = 'Não encontrado' | 'Encontrado sem retirada' | 'Encontrado total' | 'Encontrado parcial' | 'Encontrado a mais'

export const SITUACOES: Situacao[] = [
  'Não encontrado',
  'Encontrado parcial',
  'Encontrado total',
  'Encontrado a mais',
  'Encontrado sem retirada',
]

export interface LinhaInventario {
  codigo: string
  produto: string
  custo: number | null
  qtdeRetirada: number
  qtdeEncontrada: number
  valorRetirado: number
  valorEncontrado: number
  difQtde: number // encontrada − retirada
  difValor: number // valor encontrado − valor retirado
  situacao: Situacao
}

const r2 = (n: number) => Math.round(n * 100) / 100
const r6 = (n: number) => Math.round(n * 1e6) / 1e6

/** Mesma regra da planilha de referência: =SE(E=0;"Não encontrado";SE(D=0;"Encontrado sem retirada";...)) */
export function situacaoDe(retirada: number, encontrada: number): Situacao {
  if (encontrada === 0) return 'Não encontrado'
  if (retirada === 0) return 'Encontrado sem retirada'
  if (encontrada === retirada) return 'Encontrado total'
  if (encontrada < retirada) return 'Encontrado parcial'
  return 'Encontrado a mais'
}

interface Acumulado {
  produto: string
  custo: number | null
  qtde: number
  valor: number
}

/** soma por código (o mesmo produto pode aparecer em mais de um acerto); usa valores absolutos */
function porCodigo(r: RelatorioAjustes) {
  const m = new Map<string, Acumulado>()
  for (const l of r.linhas) {
    const a = m.get(l.codigo) ?? { produto: l.produto, custo: l.custo, qtde: 0, valor: 0 }
    a.qtde += Math.abs(l.qtde)
    a.valor += Math.abs(l.valor ?? (l.custo ?? 0) * l.qtde)
    if (a.custo == null) a.custo = l.custo
    m.set(l.codigo, a)
  }
  return m
}

export function cruzarInventario(retirada: RelatorioAjustes, encontrada: RelatorioAjustes): LinhaInventario[] {
  const ret = porCodigo(retirada)
  const enc = porCodigo(encontrada)
  const codigos = new Set([...ret.keys(), ...enc.keys()])
  const linhas: LinhaInventario[] = []
  for (const codigo of codigos) {
    const a = ret.get(codigo)
    const b = enc.get(codigo)
    const qtdeRetirada = r6(a?.qtde ?? 0)
    const qtdeEncontrada = r6(b?.qtde ?? 0)
    const valorRetirado = r2(a?.valor ?? 0)
    const valorEncontrado = r2(b?.valor ?? 0)
    linhas.push({
      codigo,
      produto: a?.produto ?? b!.produto,
      custo: a?.custo ?? b?.custo ?? null,
      qtdeRetirada,
      qtdeEncontrada,
      valorRetirado,
      valorEncontrado,
      difQtde: r6(qtdeEncontrada - qtdeRetirada),
      difValor: r2(valorEncontrado - valorRetirado),
      situacao: situacaoDe(qtdeRetirada, qtdeEncontrada),
    })
  }
  // maiores valores retirados primeiro; itens só encontrados (sem retirada) no fim, pelo valor encontrado
  return linhas.sort(
    (x, y) =>
      Number(y.valorRetirado > 0) - Number(x.valorRetirado > 0) ||
      y.valorRetirado - x.valorRetirado ||
      y.valorEncontrado - x.valorEncontrado ||
      x.produto.localeCompare(y.produto, 'pt-BR')
  )
}

export interface ResumoSituacao {
  situacao: Situacao
  itens: number
  qtdeRetirada: number
  qtdeEncontrada: number
  valorRetirado: number
  valorEncontrado: number
  difValor: number
}

export function resumirInventario(linhas: LinhaInventario[]) {
  const porSituacao = SITUACOES.map<ResumoSituacao>((situacao) => {
    const ls = linhas.filter((l) => l.situacao === situacao)
    const soma = (f: (l: LinhaInventario) => number) => r2(ls.reduce((s, l) => s + f(l), 0))
    return {
      situacao,
      itens: ls.length,
      qtdeRetirada: soma((l) => l.qtdeRetirada),
      qtdeEncontrada: soma((l) => l.qtdeEncontrada),
      valorRetirado: soma((l) => l.valorRetirado),
      valorEncontrado: soma((l) => l.valorEncontrado),
      difValor: soma((l) => l.difValor),
    }
  })
  const soma = (f: (l: LinhaInventario) => number) => r2(linhas.reduce((s, l) => s + f(l), 0))
  return {
    porSituacao,
    total: {
      itens: linhas.length,
      qtdeRetirada: soma((l) => l.qtdeRetirada),
      qtdeEncontrada: soma((l) => l.qtdeEncontrada),
      valorRetirado: soma((l) => l.valorRetirado),
      valorEncontrado: soma((l) => l.valorEncontrado),
      difValor: soma((l) => l.difValor),
    },
  }
}
