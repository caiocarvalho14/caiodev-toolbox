// src/pages/modules/analises/components/InventarioDivergenciaManager.tsx
// Aba "Inventário × Divergência": recebe dois PDFs do WinThor (1165 - Relatório Ajustes de Estoque)
//  1. itens RETIRADOS pela equipe de inventário (Saídas)
//  2. itens ENCONTRADOS pela equipe de conferência de divergência (Entradas)
// e gera o cruzamento em .xlsx (uma linha por código, com diferenças e situação).
import { useMemo, useRef, useState } from 'react'
import { ArrowDownUp, CheckCircle2, FileSpreadsheet, FileText, Loader2, TriangleAlert, Upload, X } from 'lucide-react'
import { extrairTextosPdf } from '../lib/pdfTexto'
import { conferirTotais, interpretarAjustes, type RelatorioAjustes } from '../lib/winthorAjustes'
import { cruzarInventario, resumirInventario, type Situacao } from '../lib/inventarioDivergencia'
import { gerarPlanilhaInventario } from '../lib/planilhaInventario'
import { baixarArquivo } from '../lib/xlsx'

interface Entrada {
  arquivo: string
  relatorio: RelatorioAjustes
}

type Lado = 'retirada' | 'encontrada'

const LADOS: Record<Lado, { titulo: string; descricao: string; operacaoEsperada: string }> = {
  retirada: {
    titulo: '1. Itens retirados',
    descricao: 'Ajustes de saída lançados pela equipe de inventário.',
    operacaoEsperada: 'Saídas',
  },
  encontrada: {
    titulo: '2. Divergência',
    descricao: 'Ajustes de entrada lançados pela conferência de divergência.',
    operacaoEsperada: 'Entradas',
  },
}

const COR_SITUACAO: Record<Situacao, string> = {
  'Não encontrado': 'bg-red-50 text-red-800',
  'Encontrado parcial': 'bg-amber-50 text-amber-800',
  'Encontrado total': 'bg-emerald-50 text-emerald-800',
  'Encontrado a mais': 'bg-blue-50 text-blue-800',
  'Encontrado sem retirada': 'bg-violet-50 text-violet-800',
}

const reais = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const num = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 3 })

export default function InventarioDivergenciaManager() {
  const [entradas, setEntradas] = useState<Record<Lado, Entrada | null>>({ retirada: null, encontrada: null })
  const [lendo, setLendo] = useState<Lado | null>(null)
  const [erros, setErros] = useState<Record<Lado, string | null>>({ retirada: null, encontrada: null })

  const carregar = async (lado: Lado, arquivo: File) => {
    setErros((e) => ({ ...e, [lado]: null }))
    if (!/\.pdf$/i.test(arquivo.name)) {
      setErros((e) => ({ ...e, [lado]: 'Envie o PDF do relatório 1165 exportado do WinThor.' }))
      return
    }
    setLendo(lado)
    try {
      const relatorio = interpretarAjustes(await extrairTextosPdf(arquivo))
      if (relatorio.linhas.length === 0) {
        throw new Error('Nenhum item encontrado. Confira se é o "1165 - Relatório Ajustes de Estoque" em modo Analítico.')
      }
      setEntradas((e) => ({ ...e, [lado]: { arquivo: arquivo.name, relatorio } }))
    } catch (err) {
      setErros((e) => ({ ...e, [lado]: err instanceof Error ? err.message : 'Não foi possível ler o PDF.' }))
    } finally {
      setLendo(null)
    }
  }

  const { retirada, encontrada } = entradas
  const linhas = useMemo(
    () => (retirada && encontrada ? cruzarInventario(retirada.relatorio, encontrada.relatorio) : null),
    [retirada, encontrada]
  )
  const resumo = useMemo(() => (linhas ? resumirInventario(linhas) : null), [linhas])

  const baixar = () => {
    if (!linhas || !retirada || !encontrada) return
    const base = (retirada.relatorio.departamento ?? '').match(/^\d+/)?.[0]
    const data = new Date().toLocaleDateString('pt-BR').replace(/\//g, '-')
    baixarArquivo(gerarPlanilhaInventario(linhas, retirada, encontrada), `cruzamento_inventario${base ? `_DP${base}` : ''}_${data}.xlsx`)
  }

  return (
    <div className="space-y-6 min-w-0">
      <div>
        <h2 className="text-2xl font-semibold text-slate-900">Inventário × Divergência</h2>
        <p className="text-sm text-slate-600 mt-0.5">
          Envie os dois PDFs do WinThor (relatório 1165 – Ajustes de Estoque, analítico) e baixe o cruzamento em Excel. Os arquivos
          são lidos neste aparelho e não são enviados para nenhum servidor.
        </p>
      </div>

      <div className="grid md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-3 items-stretch">
        <CartaoPdf lado="retirada" entrada={retirada} lendo={lendo === 'retirada'} erro={erros.retirada} onArquivo={(f) => carregar('retirada', f)} onLimpar={() => setEntradas((e) => ({ ...e, retirada: null }))} />
        <button
          type="button"
          onClick={() => setEntradas((e) => ({ retirada: e.encontrada, encontrada: e.retirada }))}
          disabled={!retirada && !encontrada}
          title="Trocar os relatórios de lugar"
          aria-label="Trocar os relatórios de lugar"
          className="self-center justify-self-center p-2.5 rounded-xl border border-slate-200 text-slate-600 hover:border-slate-300 hover:text-slate-900 disabled:opacity-40 md:rotate-90"
        >
          <ArrowDownUp className="w-4 h-4" />
        </button>
        <CartaoPdf lado="encontrada" entrada={encontrada} lendo={lendo === 'encontrada'} erro={erros.encontrada} onArquivo={(f) => carregar('encontrada', f)} onLimpar={() => setEntradas((e) => ({ ...e, encontrada: null }))} />
      </div>

      {!linhas || !resumo ? (
        <div className="text-center py-14 border border-dashed border-slate-200 rounded-2xl bg-white px-4">
          <FileSpreadsheet className="w-10 h-10 mx-auto text-slate-300 mb-3" />
          <p className="text-slate-600 text-sm">Envie os dois relatórios para gerar o cruzamento.</p>
        </div>
      ) : (
        <>
          <section className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Cruzamento</h3>
                <p className="text-sm text-slate-600">
                  {resumo.total.itens.toLocaleString('pt-BR')} itens · retirado {reais(resumo.total.valorRetirado)} · encontrado{' '}
                  {reais(resumo.total.valorEncontrado)} · diferença{' '}
                  <span className={resumo.total.difValor < 0 ? 'text-red-700 font-medium' : 'text-slate-900 font-medium'}>
                    {reais(resumo.total.difValor)}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={baixar}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800"
              >
                <FileSpreadsheet className="w-4 h-4" />
                Baixar Excel (.xlsx)
              </button>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-5 gap-2">
              {resumo.porSituacao.map((s) => (
                <div key={s.situacao} className={`rounded-xl px-3 py-2.5 ${COR_SITUACAO[s.situacao]}`}>
                  <span className="block text-xs font-medium">{s.situacao}</span>
                  <span className="block text-lg font-semibold tabular-nums">{s.itens.toLocaleString('pt-BR')}</span>
                  <span className="block text-xs tabular-nums opacity-80">
                    {s.situacao === 'Encontrado sem retirada' ? `+${reais(s.valorEncontrado)}` : `${reais(s.difValor)}`}
                  </span>
                </div>
              ))}
            </div>
          </section>

        </>
      )}
    </div>
  )
}

function CartaoPdf({
  lado,
  entrada,
  lendo,
  erro,
  onArquivo,
  onLimpar,
}: {
  lado: Lado
  entrada: Entrada | null
  lendo: boolean
  erro: string | null
  onArquivo: (f: File) => void
  onLimpar: () => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [arrastando, setArrastando] = useState(false)
  const info = LADOS[lado]
  const conf = entrada ? conferirTotais(entrada.relatorio) : null
  const operacaoTrocada = entrada?.relatorio.operacao && entrada.relatorio.operacao !== info.operacaoEsperada

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 min-w-0 flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{info.titulo}</h3>
          <p className="text-xs text-slate-600">{info.descricao}</p>
        </div>
        {entrada && (
          <button type="button" onClick={onLimpar} aria-label="Remover relatório" className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100">
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setArrastando(true)
        }}
        onDragLeave={() => setArrastando(false)}
        onDrop={(e) => {
          e.preventDefault()
          setArrastando(false)
          const f = e.dataTransfer.files?.[0]
          if (f) onArquivo(f)
        }}
        className={`flex items-center gap-3 rounded-xl border-2 border-dashed px-3 py-3 text-left transition-colors ${
          arrastando ? 'border-slate-900 bg-slate-50' : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
        }`}
      >
        {lendo ? (
          <Loader2 className="w-5 h-5 text-slate-500 animate-spin shrink-0" />
        ) : entrada ? (
          <FileText className="w-5 h-5 text-red-600 shrink-0" />
        ) : (
          <Upload className="w-5 h-5 text-slate-500 shrink-0" />
        )}
        <span className="min-w-0">
          <span className="block text-sm font-medium text-slate-900 truncate">
            {lendo ? 'Lendo PDF…' : entrada ? entrada.arquivo : 'Enviar PDF'}
          </span>
          <span className="block text-xs text-slate-500">{entrada ? 'Toque para trocar' : 'Arraste ou toque para escolher (.pdf)'}</span>
        </span>
      </button>
      <input
        ref={input}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) onArquivo(f)
          e.target.value = ''
        }}
      />

      {erro && <p className="text-sm text-red-700 bg-red-50 rounded-lg px-3 py-2">{erro}</p>}

      {entrada && conf && (
        <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
          <dt className="text-slate-500">Operação</dt>
          <dd className={`text-right font-medium ${operacaoTrocada ? 'text-amber-700' : 'text-slate-900'}`}>{entrada.relatorio.operacao ?? '—'}</dd>
          <dt className="text-slate-500">Usuário</dt>
          <dd className="text-right text-slate-900 truncate" title={entrada.relatorio.usuario ?? ''}>
            {entrada.relatorio.usuario ?? '—'}
          </dd>
          <dt className="text-slate-500">Período</dt>
          <dd className="text-right text-slate-900">{entrada.relatorio.periodo ?? '—'}</dd>
          <dt className="text-slate-500">Produtos</dt>
          <dd className="text-right text-slate-900 tabular-nums">{conf.linhas.toLocaleString('pt-BR')}</dd>
          <dt className="text-slate-500">Qtde / valor</dt>
          <dd className="text-right text-slate-900 tabular-nums">
            {num(conf.qtde)} / {reais(conf.valor)}
          </dd>
        </dl>
      )}
      {entrada && conf && (
        <p
          className={`flex items-start gap-1.5 text-xs rounded-lg px-2.5 py-2 ${
            conf.ok && !operacaoTrocada ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900'
          }`}
        >
          {conf.ok && !operacaoTrocada ? <CheckCircle2 className="w-3.5 h-3.5 mt-px shrink-0" /> : <TriangleAlert className="w-3.5 h-3.5 mt-px shrink-0" />}
          {operacaoTrocada
            ? `Este relatório é de ${entrada.relatorio.operacao}; aqui se espera ${info.operacaoEsperada}. Use o botão de trocar se estiverem invertidos.`
            : conf.ok
              ? 'Leitura conferida com o TOTAL GERAL do relatório.'
              : `A leitura não bateu com o TOTAL GERAL (relatório: ${entrada.relatorio.produtosListados ?? '?'} produtos, qtde ${
                  entrada.relatorio.totalQtde ?? '?'
                }). Confira o PDF.`}
        </p>
      )}
    </div>
  )
}
