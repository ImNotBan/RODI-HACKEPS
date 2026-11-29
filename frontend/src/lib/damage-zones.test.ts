import { describe, expect, it } from 'vitest'
import { damageTypeLabel, damageZoneLabel, joinCatalan, resolveDamageZone, undamagedAreas } from './damage-zones'

const zoneKey = (text: string) => resolveDamageZone(text)?.key ?? null

describe('resolveDamageZone', () => {
  it('reconeix les claus del mock', () => {
    expect(zoneKey('front_bumper')).toBe('front_bumper')
    expect(zoneKey('rear_right_door')).toBe('rear_right_door')
  })

  it('situa el text lliure en català de Gemini', () => {
    expect(zoneKey('Para-xocs davanter')).toBe('front_bumper')
    expect(zoneKey('para-xocs del darrere')).toBe('rear_bumper')
    expect(zoneKey('Porta del darrere dreta')).toBe('rear_right_door')
    expect(zoneKey('porta davantera esquerra, a prop de la maneta')).toBe('front_left_door')
    expect(zoneKey('Aleta posterior dreta')).toBe('rear_right_fender')
    expect(zoneKey('Llanta davantera dreta')).toBe('front_right_wheel')
    expect(zoneKey('Retrovisor esquerre')).toBe('left_mirror')
    expect(zoneKey('Capó')).toBe('hood')
    expect(zoneKey('Porta del maleter')).toBe('trunk')
    expect(zoneKey('Far dret')).toBe('front_right_light')
  })

  it('també castellà i anglès', () => {
    expect(zoneKey('Puerta trasera izquierda')).toBe('rear_left_door')
    expect(zoneKey('front left fender')).toBe('front_left_fender')
  })

  it('amb només el costat, marca el lateral; sense res reconeixible, cap marcador', () => {
    expect(zoneKey('lateral dret')).toBe('right_side')
    expect(zoneKey('porta dreta')).toBe('right_side')
    expect(resolveDamageZone('zona no identificada')).toBeNull()
    expect(resolveDamageZone('para-xocs')).toBeNull()
  })
})

describe('etiquetes', () => {
  it('les claus surten amb el nom del catàleg i les frases es conserven', () => {
    expect(damageZoneLabel('front_bumper')).toBe('Para-xocs davanter')
    expect(damageZoneLabel('porta davantera esquerra, a prop de la maneta')).toBe('Porta davantera esquerra, a prop de la maneta')
    expect(damageZoneLabel('unknown_zone')).toBe('Unknown zone')
  })

  it('Gemini en anglès: tradueix i, si falta el costat, no situa però dona el nom de la peça', () => {
    // Cas real de la demo: «Rear bumper», «Rear side panel», «Front wheel».
    expect(zoneKey('Rear bumper')).toBe('rear_bumper')
    expect(damageZoneLabel('Rear bumper')).toBe('Para-xocs posterior')
    expect(resolveDamageZone('Rear side panel')).toBeNull()
    expect(damageZoneLabel('Rear side panel')).toBe('Lateral posterior')
    expect(resolveDamageZone('Front wheel')).toBeNull()
    expect(damageZoneLabel('Front wheel')).toBe('Roda davantera')
    // Amb el costat sí que se situen.
    expect(zoneKey('Rear right side panel')).toBe('right_side')
    expect(zoneKey('front left wheel rim')).toBe('front_left_wheel')
    expect(zoneKey('rear left quarter panel')).toBe('rear_left_fender')
    expect(damageZoneLabel('front left wheel rim')).toBe('Roda davantera esquerra')
  })

  it('tipus en anglès: rascada de llanta i dany genèric', () => {
    expect(damageTypeLabel('Wheel rim damage')).toBe('Rascada')
    expect(damageTypeLabel('curb rash')).toBe('Rascada')
    expect(damageTypeLabel('paint damage')).toBe('Dany')
  })

  it('tradueix el tipus de dany', () => {
    expect(damageTypeLabel('scratch')).toBe('Ratllada')
    expect(damageTypeLabel('Ratllada superficial')).toBe('Ratllada')
    expect(damageTypeLabel('rascada de llanta')).toBe('Rascada')
    expect(damageTypeLabel('Cop amb bony')).toBe('Cop')
    expect(damageTypeLabel('dent')).toBe('Cop')
    expect(damageTypeLabel('Esquerda al far')).toBe('Esquerda')
    expect(damageTypeLabel('rust')).toBe('Rust')
  })

  it('zones sense danys: prudent amb els danys sense costat i sense afirmar res si no es reconeix', () => {
    // Referència del vídeo del Toyota: danys darrere a la dreta, maleter i llanta davantera dreta.
    expect(
      undamagedAreas(['para-xocs posterior, cantonada dreta', 'Aleta posterior dreta', "porta del maleter, a l'esquerra del logotip", 'Llanta davantera dreta']),
    ).toEqual(['frontal', 'capó', 'lateral esquerre', 'sostre', 'llunes'])
    expect(undamagedAreas(['Front wheel'])).toEqual(['frontal', 'capó', 'sostre', 'llunes', 'part posterior'])
    expect(undamagedAreas(['zona no identificada'])).toBeNull()
    expect(undamagedAreas([])).toHaveLength(7)
    expect(joinCatalan(['frontal', 'capó', 'sostre'])).toBe('frontal, capó i sostre')
  })
})
