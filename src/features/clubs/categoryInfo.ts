import type { CategoryId } from '../../types'

export const CATEGORY_INFO: Record<CategoryId, { tone: string; detail: string; accent: string }> = {
  'Sub-15': { tone: 'Formação', detail: 'Base e fundamentos', accent: 'blue' },
  'Sub-16': { tone: 'Desenvolvimento', detail: 'Intensidade e leitura', accent: 'green' },
  'Sub-17': { tone: 'Competição', detail: 'Performance de jogo', accent: 'orange' },
  'Sub-20': { tone: 'Transição', detail: 'Alto rendimento', accent: 'purple' },
}
