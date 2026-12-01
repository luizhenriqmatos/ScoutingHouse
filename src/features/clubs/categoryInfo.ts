import type { CategoryId } from '../../types'

export const CATEGORY_INFO: Record<CategoryId, { tone: string; detail: string; accent: string }> = {
  'Sub-9': { tone: 'Iniciação', detail: 'Jogo e coordenação', accent: 'green' },
  'Sub-11': { tone: 'Fundamentos', detail: 'Técnica e diversão', accent: 'blue' },
  'Sub-13': { tone: 'Aprendizado', detail: 'Base tática', accent: 'orange' },
  'Sub-14': { tone: 'Transição', detail: 'Entrada na base', accent: 'purple' },
  'Sub-15': { tone: 'Formação', detail: 'Base e fundamentos', accent: 'blue' },
  'Sub-16': { tone: 'Desenvolvimento', detail: 'Intensidade e leitura', accent: 'green' },
  'Sub-17': { tone: 'Competição', detail: 'Performance de jogo', accent: 'orange' },
  'Sub-20': { tone: 'Transição', detail: 'Alto rendimento', accent: 'purple' },
  Profissional: { tone: 'Elite', detail: 'Elenco principal', accent: 'orange' },
}
