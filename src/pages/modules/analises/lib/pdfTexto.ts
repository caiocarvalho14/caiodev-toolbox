// src/pages/modules/analises/lib/pdfTexto.ts
// Extrai os textos posicionados de um PDF no navegador com PDF.js (carregado só quando necessário).
import type { ItemTexto } from './winthorAjustes'

export async function extrairTextosPdf(arquivo: File): Promise<ItemTexto[]> {
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')])
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default

  const tarefa = pdfjs.getDocument({ data: new Uint8Array(await arquivo.arrayBuffer()) })
  const doc = await tarefa.promise
  try {
    const itens: ItemTexto[] = []
    for (let p = 1; p <= doc.numPages; p++) {
      const pagina = await doc.getPage(p)
      const conteudo = await pagina.getTextContent()
      for (const it of conteudo.items) {
        if (!('str' in it) || !it.str) continue
        itens.push({ str: it.str, x: it.transform[4], y: it.transform[5], pagina: p })
      }
      pagina.cleanup()
    }
    return itens
  } finally {
    void tarefa.destroy()
  }
}
