import type { NormalizedNfeItem } from '@motor/domain'
import { paranaStMvaCandidates } from '@motor/tax-engine'

export const normalizedProductDescription = (value?: string) => (value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]+/g,' ').trim()
/** Família estreita para a revisão dos lábios; demais produtos exigem descrição idêntica. */
export function classificationProductFamily(item: NormalizedNfeItem): string {
  const description = normalizedProductDescription(item.description)
  if (item.ncm === '33041000' && /\b(GLOSS|BATOM|LIP)\b|BRILHO LABIAL/.test(description)) return 'MAKEUP_LIPS'
  return description
}
export function classificationCandidates(date: string | undefined, item: NormalizedNfeItem) {
  return paranaStMvaCandidates(date,item.ncm).map(row=>({...row,suggested:row.cest==='2000900' && classificationProductFamily(item)==='MAKEUP_LIPS'}))
    .sort((a,b)=>Number(b.suggested)-Number(a.suggested))
}

/** Hipóteses de classificação para uma estimativa, limitadas a descrições comerciais identificáveis. */
export function estimatedProductClassification(item: NormalizedNfeItem) {
  const description = normalizedProductDescription(item.description)
  if (classificationProductFamily(item) === 'MAKEUP_LIPS') return { ncm: '33041000', cest: '2000900' }
  if (item.ncm === '33049990' && /\b(?:BASE CORRET|BASE LIQUIDA|CORRETIVO MATTE)\b/.test(description))
    return { ncm: item.ncm, cest: '2001500' }
  if (!['33059000', '33049910'].includes(item.ncm ?? '')) return undefined
  if (/^(?:SHAMPOO|XAMPU)\b/.test(description)) return { ncm: '33051000', cest: '2001700' }
  if (/^KIT ALISAMENTO\b/.test(description)) return { ncm: '33052000', cest: '2001800' }
  if (/^CONDICIONADOR\b/.test(description)) return { ncm: '33059000', cest: '2002100' }
  if (/^(?:MASCARA (?:REPARADORA|MATIZADORA)|TEXTURIZADOR (?:CAPILAR|ESCOVA)|BOTOX NCTOX|ESCOVA DE UVA CAUTERIZACAO|OLEO DE ARGAN)\b/.test(description))
    return { ncm: '33059000', cest: '2002000' }
  return undefined
}
