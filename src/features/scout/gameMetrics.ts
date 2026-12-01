import { Activity, Check, Crosshair, Goal, RotateCcw, Shield, Swords, Target, Trophy, X, Zap } from 'lucide-react'
import type { GameMetric } from '../../types'

export const GAME_METRICS: Array<{ key: GameMetric; label: string; icon: typeof Activity; tone: string }> = [
  { key: 'goals', label: 'Gols', icon: Goal, tone: 'yellow' },
  { key: 'assists', label: 'Assistências', icon: Trophy, tone: 'yellow' },
  { key: 'shots', label: 'Finalizações', icon: Crosshair, tone: 'blue' },
  { key: 'shotsOnTarget', label: 'Finalizações no gol', icon: Target, tone: 'green' },
  { key: 'accuratePasses', label: 'Passes certos', icon: Check, tone: 'green' },
  { key: 'wrongPasses', label: 'Passes errados', icon: X, tone: 'red' },
  { key: 'tackles', label: 'Desarmes', icon: Shield, tone: 'purple' },
  { key: 'possessionLoss', label: 'Perdas da posse', icon: RotateCcw, tone: 'orange' },
  { key: 'foulsCommitted', label: 'Faltas cometidas', icon: Swords, tone: 'red' },
  { key: 'foulsSuffered', label: 'Faltas sofridas', icon: Zap, tone: 'green' },
  { key: 'interceptions', label: 'Interceptações', icon: Activity, tone: 'purple' },
]
