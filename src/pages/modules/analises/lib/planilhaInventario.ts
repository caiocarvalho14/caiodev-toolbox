// src/pages/modules/analises/lib/planilhaInventario.ts
// Monta o .xlsx do cruzamento Inventário × Divergência no mesmo layout da planilha de referência:
// aba "Cruzamento" (uma linha por código, diferenças e situação como fórmulas) e aba "Resumo".
import type { RelatorioAjustes } from './winthorAjustes'
import { conferirTotais } from './winthorAjustes'
import { SITUACOES, type LinhaInventario } from './inventarioDivergencia'
import { gerarXlsx, type AbaXlsx, type CelulaXlsx } from './xlsx'

export interface OrigemRelatorio {
  arquivo: string
  relatorio: RelatorioAjustes
}

const codigoCelula = (c: string): CelulaXlsx => (/^\d{1,15}$/.test(c) ? Number(c) : c)

export function gerarPlanilhaInventario(linhas: LinhaInventario[], retirada: OrigemRelatorio, encontrada: OrigemRelatorio): Blob {
  const inteiras = linhas.every((l) => Number.isInteger(l.qtdeRetirada) && Number.isInteger(l.qtdeEncontrada))
  const fmtQtde = inteiras ? 'inteiro' : 'decimal'

  const cruzamento: AbaXlsx = {
    nome: 'Cruzamento',
    filtro: true,
    congelarLinhas: 1,
    congelarColunas: 2,
    colunas: [
      { titulo: 'Código', largura: 10, formato: 'texto' },
      { titulo: 'Produto', largura: 50, formato: 'texto' },
      { titulo: 'Custo unit. (R$)', largura: 14, formato: 'moeda' },
      { titulo: 'Qtde retirada', largura: 12, formato: fmtQtde },
      { titulo: 'Qtde encontrada', largura: 12, formato: fmtQtde },
      { titulo: 'Valor retirado (R$)', largura: 16, formato: 'moeda' },
      { titulo: 'Valor encontrado (R$)', largura: 16, formato: 'moeda' },
      { titulo: 'Diferença qtde', largura: 12, formato: fmtQtde },
      { titulo: 'Diferença valor (R$)', largura: 16, formato: 'moeda' },
      { titulo: 'Situação', largura: 26, formato: 'texto' },
    ],
    linhas: linhas.map((l, i) => {
      const r = i + 2
      return [
        codigoCelula(l.codigo),
        l.produto,
        l.custo,
        l.qtdeRetirada,
        l.qtdeEncontrada,
        l.valorRetirado,
        l.valorEncontrado,
        { formula: `E${r}-D${r}`, valor: l.difQtde },
        { formula: `G${r}-F${r}`, valor: l.difValor },
        {
          formula: `IF(E${r}=0,"Não encontrado",IF(D${r}=0,"Encontrado sem retirada",IF(E${r}=D${r},"Encontrado total",IF(E${r}<D${r},"Encontrado parcial","Encontrado a mais"))))`,
          valor: l.situacao,
        },
      ]
    }),
  }

  // ---------- Resumo: por situação (fórmulas sobre a aba Cruzamento) + origem dos dados ----------
  const intervalo = (col: string) => `Cruzamento!$${col}$2:$${col}$${linhas.length + 1}`
  const somaSe = (r: number, col: string, ls: LinhaInventario[], campo: keyof LinhaInventario) => ({
    formula: `SUMIF(${intervalo('J')},A${r},${intervalo(col)})`,
    valor: Math.round(ls.reduce((s, l) => s + (l[campo] as number), 0) * 100) / 100,
  })
  const linhasResumo: CelulaXlsx[][] = SITUACOES.map((s, i) => {
    const r = i + 2
    const ls = linhas.filter((l) => l.situacao === s)
    return [
      s,
      { formula: `COUNTIF(${intervalo('J')},A${r})`, valor: ls.length },
      somaSe(r, 'D', ls, 'qtdeRetirada'),
      somaSe(r, 'E', ls, 'qtdeEncontrada'),
      somaSe(r, 'F', ls, 'valorRetirado'),
      somaSe(r, 'G', ls, 'valorEncontrado'),
      somaSe(r, 'I', ls, 'difValor'),
    ]
  })
  const ultima = SITUACOES.length + 1
  const soma = (col: string, f: (l: LinhaInventario) => number) => ({
    formula: `SUM(${col}2:${col}${ultima})`,
    valor: Math.round(linhas.reduce((s, l) => s + f(l), 0) * 100) / 100,
  })
  linhasResumo.push([
    'Total',
    { formula: `SUM(B2:B${ultima})`, valor: linhas.length },
    soma('C', (l) => l.qtdeRetirada),
    soma('D', (l) => l.qtdeEncontrada),
    soma('E', (l) => l.valorRetirado),
    soma('F', (l) => l.valorEncontrado),
    soma('G', (l) => l.difValor),
  ])

  const origem = (titulo: string, o: OrigemRelatorio): CelulaXlsx[][] => {
    const c = conferirTotais(o.relatorio)
    return [
      [titulo, o.arquivo],
      ['  Operação', o.relatorio.operacao ?? '—'],
      ['  Usuário', o.relatorio.usuario ?? '—'],
      ['  Período', o.relatorio.periodo ?? '—'],
      ['  Departamento', o.relatorio.departamento ?? '—'],
      ['  Produtos lidos', `${c.linhas}${o.relatorio.produtosListados != null ? ` de ${o.relatorio.produtosListados}` : ''}`],
      [
        '  Conferência com o TOTAL GERAL',
        c.ok
          ? 'OK — quantidade e valor batem com o relatório'
          : `Atenção — lido: qtde ${c.qtde}, valor ${c.valor}; relatório: qtde ${o.relatorio.totalQtde}, valor ${o.relatorio.totalValor}`,
      ],
    ]
  }
  const indiceTotal = linhasResumo.length - 1
  linhasResumo.push(
    [],
    ...origem('Itens retirados (inventário)', retirada),
    [],
    ...origem('Divergência (conferência)', encontrada),
    [],
    ['Gerado em', new Date().toLocaleString('pt-BR')]
  )

  const resumo: AbaXlsx = {
    nome: 'Resumo',
    congelarLinhas: 1,
    negrito: [indiceTotal],
    colunas: [
      { titulo: 'Situação', largura: 32, formato: 'texto' },
      { titulo: 'Itens', largura: 10, formato: 'inteiro' },
      { titulo: 'Qtde retirada', largura: 14, formato: fmtQtde },
      { titulo: 'Qtde encontrada', largura: 14, formato: fmtQtde },
      { titulo: 'Valor retirado (R$)', largura: 18, formato: 'moeda' },
      { titulo: 'Valor encontrado (R$)', largura: 18, formato: 'moeda' },
      { titulo: 'Diferença valor (R$)', largura: 18, formato: 'moeda' },
    ],
    linhas: linhasResumo,
  }

  return gerarXlsx([cruzamento, resumo])
}
