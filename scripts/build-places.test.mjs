import { describe, expect, it } from 'vitest'
import { buildPlaces, parseCsv } from './build-places.mjs'

const HEADER = 'code,name,full_name,level,category,category_name,parent_code,region_code,raion_code,hromada_code,koatuu,lat,lon,area_km2,osm_id,osm_type,match'
const csv = [
  HEADER,
  'O1,Одеська,Одеська область,1,O,область,,O1,,,,46.6,30.0,1,1,R,code',
  'P1,Березівський,Березівський район,2,P,район,O1,O1,P1,,,47.2,30.9,1,1,R,code',
  'H1,Громада,Громада,3,H,громада,P1,O1,P1,H1,,47.2,30.9,1,1,R,code',
  'C1,Іванівка,Іванівка,4,C,село,H1,O1,P1,H1,,47.12345,30.98765,0,1,N,code',
  'C3,Іванівка,Іванівка,4,C,село,H2,O1,P1,H2,,47.3,30.7,0,1,N,code',
  'H2,Друга,Друга,3,H,громада,P1,O1,P1,H2,,47.3,30.7,1,1,R,code',
  'M1,Березівка,Березівка,4,M,місто,H1,O1,P1,H1,,47.2,30.9,1,1,R,code',
  'C2,Без координат,Без координат,4,C,село,H1,O1,P1,H1,,,,0,,,none',
  'K1,Київ,Київ,1,K,місто зі спеціальним статусом,,K1,,,,50.4,30.6,1,1,R,code',
  'B1,Район у місті,Район у місті,5,B,район у місті,M1,O1,P1,H1,,47.2,30.9,1,1,R,code'
].join('\n')

describe('buildPlaces', () => {
  it('keeps settlements with coordinates, cities first, with oblast and raion names', () => {
    const { oblasts, raions, hromadas, places, skippedNoCoordinates } = buildPlaces(parseCsv(csv))
    expect(skippedNoCoordinates).toBe(1)
    expect(places.map(place => place[0])).toEqual(['Березівка', 'Київ', 'Іванівка', 'Іванівка'])
    const village = places.find(place => place[4] === 47.1235)
    expect(village).toEqual(['Іванівка', 'C', 0, 0, 47.1235, 30.9877, 0])
    expect(hromadas[village[6]]).toBe('Громада')
    expect(oblasts[village[2]]).toBe('Одеська')
    expect(raions[village[3]]).toBe('Березівський')
    expect(places[1][3]).toBe(-1) // Kyiv has no raion
    expect(places[0]).toHaveLength(6) // a unique name in its raion needs no hromada
  })

  it('rejects quoted CSV and coordinates outside Ukraine', () => {
    expect(() => parseCsv(`${HEADER}\n"a",b`)).toThrow(/Quoted/)
    const outside = csv.replace('47.12345,30.98765', '10,10')
    expect(() => buildPlaces(parseCsv(outside))).toThrow(/outside Ukraine/)
  })
})
