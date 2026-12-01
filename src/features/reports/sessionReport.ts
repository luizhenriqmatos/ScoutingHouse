import { finishingRates, formatPct, gameRates, sumFinishing, sumGame } from '../../lib/metrics'
import { formatDate, formatDayMonth } from '../../shared/lib/dates'
import { legLabels, type SessionRecord } from '../../types'
import { GAME_METRICS } from '../scout/gameMetrics'

export function makePdf(text: string) {
  // O PDF usa Helvetica Type1; normalizamos os acentos para manter o stream ASCII
  // compatível com leitores simples e calculamos o conteúdo em bytes.
  const safeText = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7E\n]/g, '?')
  const lines = safeText.split('\n').slice(0, 34).map((line) => line.replace(/[\\()]/g, '\\$&').slice(0, 104))
  const content = ['BT', '/F1 12 Tf', '50 760 Td', ...lines.map((line, index) => `(${line}) Tj${index < lines.length - 1 ? ' 0 -20 Td' : ''}`), 'ET'].join('\n')
  const byteLength = new TextEncoder().encode(content).byteLength
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${byteLength} >>\nstream\n${content}\nendstream`,
  ]
  let pdf = '%PDF-1.4\n'
  const offsets = [0]
  objects.forEach((object, index) => {
    offsets.push(pdf.length)
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`
  })
  const xref = pdf.length
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  offsets.slice(1).forEach((offset) => { pdf += `${String(offset).padStart(10, '0')} 00000 n \n` })
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`
  return new Blob([pdf], { type: 'application/pdf' })
}

export function reportTitle(session: SessionRecord) {
  const kind = session.mode === 'game' ? 'Jogo' : 'Treino'
  const tag = session.periodizationTag || 'Sessão avulsa'
  return `Relatório de ${kind} - ${session.category} - ${tag} (${formatDayMonth(session.calendarDate)})`
}

export function reportText(session: SessionRecord) {
  const lines = [reportTitle(session), `Atleta: ${session.athleteName}`, `Data registrada: ${formatDate(session.calendarDate)}`, session.eventTitle ? `Compromisso: ${session.eventTitle}` : '', '']
  if (session.mode === 'game') {
    lines.push('AÇÕES DE JOGO')
    GAME_METRICS.forEach(({ key, label }) => lines.push(`${label}: ${session.stats.game[key]}`))
    lines.push(`Passes (total): ${session.stats.game.accuratePasses + session.stats.game.wrongPasses}`)
    lines.push('', 'INDICADORES')
    gameRates(sumGame([session])).forEach((rate) => lines.push(`${rate.label}: ${formatPct(rate.value)} (${rate.numerator}/${rate.denominator})`))
  } else {
    const f = session.stats.finishing
    const legs = legLabels(session.dominantFootSnapshot)
    lines.push('FINALIZAÇÃO')
    lines.push(`${legs.dominant} · finalizações ${f.dominantFinishes} · no gol ${f.dominantOnTarget} · gols ${f.dominantGoals}`)
    lines.push(`${legs.nonDominant} · finalizações ${f.nonDominantFinishes} · no gol ${f.nonDominantOnTarget} · gols ${f.nonDominantGoals}`)
    lines.push(`Total · finalizações ${f.dominantFinishes + f.nonDominantFinishes} · no gol ${f.dominantOnTarget + f.nonDominantOnTarget} · gols ${f.dominantGoals + f.nonDominantGoals}`)
    lines.push('', 'INDICADORES')
    finishingRates(sumFinishing([session]), session.dominantFootSnapshot === 'Ambidestro').forEach((rate) => lines.push(`${rate.label}: ${formatPct(rate.value)} (${rate.numerator}/${rate.denominator})`))
  }
  return lines.filter(Boolean).join('\n')
}
