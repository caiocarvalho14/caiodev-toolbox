// src/components/Rodape.tsx
// Faixa preta com o crédito, no fim de todas as páginas. Fica sempre depois de uma tela inteira de
// conteúdo (o conteúdo acima ocupa no mínimo a altura da tela), então só aparece ao rolar até o fim.
export function Rodape() {
  return (
    <footer className="bg-black text-slate-300 text-xs sm:text-sm text-center px-4 py-4">
      Desenvolvido por <span className="font-medium text-white">Caio Carvalho</span>
    </footer>
  )
}
