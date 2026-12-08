import type { Position } from './types'

export const POSITIONS: { value: Position; label: string; plural: string; short: string }[] = [
  { value: 'guarda_redes', label: 'Guarda-redes', plural: 'Guarda-redes', short: 'GR' },
  { value: 'defesa', label: 'Defesa', plural: 'Defesas', short: 'DEF' },
  { value: 'medio', label: 'Médio', plural: 'Médios', short: 'MED' },
  { value: 'avancado', label: 'Avançado', plural: 'Avançados', short: 'AV' },
]

export function positionLabel(p: Position | null) {
  return POSITIONS.find((x) => x.value === p)?.label ?? 'Sem posição'
}
