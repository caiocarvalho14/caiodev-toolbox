// src/pages/modules/Analises.tsx
// Módulo de análises de relatórios: cada aba cruza relatórios específicos (ex.: PDFs do WinThor) e gera um
// relatório final. Novos cruzamentos entram como novas abas na lista `tabs`.
import { Combine, ClipboardCheck } from 'lucide-react'
import PageLayout, { type TabItem } from '../PageLayouts'
import InventarioDivergenciaManager from './analises/components/InventarioDivergenciaManager'

const tabs: TabItem[] = [
  { id: 'inventario', label: 'Inventário × Divergência', icon: ClipboardCheck, component: InventarioDivergenciaManager },
]

export default function AnalisesPage() {
  return (
    <PageLayout
      title="Análises"
      description="Cruzamento de relatórios do WinThor em Excel"
      icon={Combine}
      gradient="from-emerald-500 to-teal-600"
      activeTabClassName="border-emerald-500 text-emerald-700"
      backTo="/"
      tabs={tabs}
      defaultTabId="inventario"
    />
  )
}
