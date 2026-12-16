import data from './data/pr-st-mva-1245-2025.json'

export interface ParanaStMvaRow {
  id: string; article: number; item: string; segment: string
  cest: string; ncmPrefixes: readonly string[]; description: string; originalMvaPercent: string
}
export interface ParanaStMvaCatalog {
  id: string; version: number; validFrom: string; verifiedThrough: string
  supportedThrough?: string
  legalBasis: string; sourceUrl: string; sourceSha256?: string; rows: readonly ParanaStMvaRow[]
}
export const PARANA_ST_MVA_CATALOG: ParanaStMvaCatalog = data
const SCISSORS_CATALOG: ParanaStMvaCatalog = {
  id: 'pr-st-mva-571-2019-scissors', version: 1, validFrom: '2026-04-01', verifiedThrough: '2026-12-15', supportedThrough: '2027-12-31',
  legalBasis: 'Resolução SEFA/PR 571/2019, art. 13, item 18; RICMS/PR, Anexo IX, arts. 13 e 99',
  sourceUrl: 'https://www.sefanet.pr.gov.br/dados/SEFADOCUMENTOS/101201900571.pdf#page=119',
  rows: [{ id: 'pr-571-art-13-item-18', article: 13, item: '18', segment: 'TOOLS', cest: '0801800',
    ncmPrefixes: ['8213'], description: 'Tesouras e suas lâminas', originalMvaPercent: '68' }],
}

/** Candidatas para revisão humana; não substituem o CEST declarado nem comprovam incidência. */
export function paranaStMvaCandidates(operationDate?: string, ncm?: string,
  catalog: ParanaStMvaCatalog = ncm?.startsWith('8213') ? SCISSORS_CATALOG : PARANA_ST_MVA_CATALOG): readonly ParanaStMvaRow[] {
  if (!ncm || !/^\d{8}$/.test(ncm) || !operationDate || !/^\d{4}-\d{2}-\d{2}$/.test(operationDate)
    || !Number.isFinite(Date.parse(operationDate)) || new Date(operationDate).toISOString().slice(0, 10) !== operationDate
    || operationDate < catalog.validFrom || operationDate > (catalog.supportedThrough ?? catalog.verifiedThrough)) return []
  return catalog.rows.filter(row => row.ncmPrefixes.some(prefix => ncm.startsWith(prefix)))
}

export type ParanaStMvaSelection =
  | { status: 'FOUND'; row: ParanaStMvaRow; catalog: ParanaStMvaCatalog }
  | { status: 'MISSING_CLASSIFICATION' | 'INVALID_DATE' | 'OUTSIDE_COVERAGE' | 'NO_MATCH' | 'CLASSIFICATION_CONFLICT' | 'AMBIGUOUS'; reason: string }

/** Consulta a MVA; a incidência e a descrição legal do produto exigem confirmação. */
export function selectParanaStMva(input: { operationDate?: string | undefined; ncm?: string | undefined; cest?: string | undefined },
  catalog: ParanaStMvaCatalog = input.cest === '0801800' ? SCISSORS_CATALOG : PARANA_ST_MVA_CATALOG): ParanaStMvaSelection {
  const date = input.operationDate
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date))
    || new Date(date).toISOString().slice(0, 10) !== date) return { status: 'INVALID_DATE', reason: 'Data da operação ausente ou inválida para consultar a MVA.' }
  const supportedThrough = catalog.supportedThrough ?? catalog.verifiedThrough
  if (date < catalog.validFrom || date > supportedThrough) return { status: 'OUTSIDE_COVERAGE',
    reason: `O aplicativo cobre este catálogo de MVA para operações de ${catalog.validFrom} a ${supportedThrough}. Para outra data, confira a MVA aplicável.` }
  if (!input.ncm || !/^\d{8}$/.test(input.ncm) || !input.cest || !/^\d{7}$/.test(input.cest)) return {
    status: 'MISSING_CLASSIFICATION', reason: 'A consulta da MVA exige NCM com oito dígitos e CEST com sete dígitos no XML.' }
  const cestRows = catalog.rows.filter(row => row.cest === input.cest)
  if (!cestRows.length) return { status: 'NO_MATCH', reason: paranaStMvaCandidates(date,input.ncm,catalog).length ? 'O CEST do XML não foi localizado neste catálogo, mas há referências pelo NCM. Confira a descrição e confirme a classificação revisada, preservando o XML.' : 'Sem MVA neste catálogo para a classificação informada. Confira o segmento e a regra vigente; isso não comprova ausência de ST. É possível informar uma MVA final conferida.' }
  const matches = cestRows.filter(row => row.ncmPrefixes.some(prefix => input.ncm!.startsWith(prefix)))
  if (!matches.length) return { status: 'CLASSIFICATION_CONFLICT', reason: 'O NCM não corresponde ao CEST nas tabelas consultadas. Revise a classificação antes de usar a MVA do catálogo.' }
  if (matches.length > 1) return { status: 'AMBIGUOUS', reason: 'Mais de uma MVA corresponde à classificação e à data. A seleção fiscal precisa de revisão.' }
  return { status: 'FOUND', row: matches[0]!, catalog }
}
