import {describe,it,expect} from 'vitest'
import {readFileSync} from 'node:fs'
import {normalizeNfeXml} from '@motor/nfe-parser'
import {paranaInterstateEntryExclusionReason} from '@motor/domain'
import {calculateAutomaticInterstateEntry} from '../src/main/modules/fiscal/domain/automatic-interstate-entry'
import {calculateAutomaticItem} from '../src/main/modules/fiscal/domain/automatic-xml-calculation'
const original=normalizeNfeXml(readFileSync(new URL('./fixtures/revisao-resolucao-1245.xml',import.meta.url),'utf8'))
const note={...original,issuer:{...original.issuer,state:'SP'},destinationIndicator:'2'}
const product={...note.items[0]!,cfop:'6102',productAmount:'100.00',declaredIcms:{group:'ICMS00',cst:'00',originCode:'0',baseMode:'3',baseAmount:'100.00',rate:'12.0000',amount:'12.00'}}
const calculate=(n=note,i=product)=>calculateAutomaticInterstateEntry(n,i,n.recipient?.taxId)
describe('ST automática de compras interestaduais para PR',()=>{
 it('calcula pela MVA ajustada e separa o FCP sem usar o ICMS próprio como resultado da entrada',()=>{
  const result=calculate()!
  expect(result.status).toBe('CALCULATED')
  expect(result.result).toMatchObject({component:'ICMS_ST',amount:'27.88',rate:'23'})
  expect(result.additionalComponents?.[0]?.result?.amount).toBe('3.47')
  expect(result.inputs.find(i=>i.name==='entryCalculationAssumptions')?.value).toContain('NOT_VERIFIED')
  expect(result.inputs.some(i=>i.source==='USER/current_item')).toBe(false)
 })
 it('exclui operações internas, empresa vendedora e UF/CFOP incompatíveis',()=>{
  expect(calculate(original)).toBeUndefined()
  expect(paranaInterstateEntryExclusionReason(original,'5403',original.recipient?.taxId)).toContain('outro estado')
  expect(calculateAutomaticInterstateEntry(note,product,note.issuer.taxId)).toBeUndefined()
  expect(calculate(note,{...product,cfop:'5102'})).toBeUndefined()
  expect(calculateAutomaticItem(original,product,original.recipient?.taxId)?.status).toBe('UNSUPPORTED')
 })
 it.each(['2026-10-13', '2027-01-01', '2027-12-31'])('calcula MVA e FCP-ST na data %s', date => {
  const result = calculate({ ...note, issuedAt: `${date}T12:00:00-03:00` })
  expect(result?.status).toBe('CALCULATED')
  expect(result?.result?.amount).toBe('27.88')
  expect(result?.additionalComponents?.[0]?.result?.amount).toBe('3.47')
  expect(result?.inputs.find(input => input.name === 'mvaCatalogRow')?.value).toContain('"verifiedThrough":"2026-12-15","supportedThrough":"2027-12-31"')
 })
 it('indica a cobertura do aplicativo para operações após 2027', () => {
  const result = calculate({ ...note, issuedAt: '2028-01-01T12:00:00-03:00' })
  expect(result).toMatchObject({ status: 'PENDING_RULE', reason: expect.stringContaining('2027-12-31') })
 })
 it('estima remessa em revenda após a confirmação e preserva o CFOP do XML', () => {
  const remittance = { ...product, cfop: '6910' }
  expect(calculate(note, remittance)?.status).toBe('PENDING_RULE')
  const estimate = calculateAutomaticInterstateEntry(note, remittance, note.recipient?.taxId, true)
  expect(estimate?.status).toBe('CALCULATED')
  expect(estimate?.result).toEqual(calculate()?.result)
  expect(estimate?.inputs).toEqual(expect.arrayContaining([expect.objectContaining({ name: 'estimateOperation', value: expect.stringContaining('6.910') })]))
  expect(remittance.cfop).toBe('6910')
 })
 it('usa a classificação estimada do xampu para calcular a MVA sem FCP-ST', () => {
  const shampoo = { ...product, ncm: '33059000', cest: '2805600', description: 'Shampoo manutenção' }
  const estimate = calculateAutomaticInterstateEntry(note, shampoo, note.recipient?.taxId, true)
  expect(estimate?.status).toBe('CALCULATED')
  expect(estimate?.additionalComponents).toBeUndefined()
  expect(estimate?.inputs).toEqual(expect.arrayContaining([
    expect.objectContaining({ name: 'originalXmlNcm', value: '33059000' }),
    expect.objectContaining({ name: 'assumedNcm', value: '33051000' }),
    expect.objectContaining({ name: 'assumedCest', value: '2001700' }),
  ]))
 })
 it('distingue a revogação da ST de uma estimativa por MVA', () => {
  const television = { ...product, ncm: '85287200', cest: '2107000', description: 'Televisor' }
  expect(calculate({ ...note, issuedAt: '2026-02-28T12:00:00-03:00' }, television)?.status).toBe('PENDING_RULE')
  expect(calculate(note, television)).toMatchObject({
    status: 'CALCULATED', rule: { id: 'PR_ST_ELECTRONICS_REVOKED' }, result: { component: 'ICMS_ST', amount: '0.00' },
  })
 })
 it('estima a fita importada do Simples somente após confirmar revenda', () => {
  const purchase = { ...note, issuer: { ...note.issuer, taxRegimeCode: '1' }, finalConsumerIndicator: '1' }
  const tape = { ...product, cfop: '6106', ncm: '39269090', cest: undefined, description: 'Fita de vedação de PVC flexível',
    productAmount: '39.14', declaredIcms: { group: 'ICMSSN102', csosn: '102', originCode: '1' } }
  expect(calculateAutomaticItem(purchase, tape, purchase.recipient?.taxId)?.status).toBe('PENDING_DATA')
  const result = calculateAutomaticItem(purchase, tape, purchase.recipient?.taxId, true)
  expect(result?.result).toMatchObject({ component: 'ICMS_ST', amount: '11.95' })
  expect(result?.inputs).toContainEqual(expect.objectContaining({ name: 'estimatePremise', value: expect.stringContaining('4%') }))
 })
 it('estima equalização de lençol importado sem lançar ICMS-ST', () => {
  const sheet = { ...product, ncm: '63023200', cest: undefined, description: 'Lençol com elástico', productAmount: '1028.47',
    declaredIcms: { ...product.declaredIcms, originCode: '1', baseAmount: '1028.47', rate: '4', amount: '41.14' } }
  const result = calculateAutomaticItem(note, sheet, note.recipient?.taxId, true)
  expect(result?.result).toMatchObject({ component: 'ICMS_ENTRY', amount: '82.28' })
  expect(result?.inputs).toContainEqual(expect.objectContaining({ name: 'calculationPurpose', value: 'INTERSTATE_ENTRY_RATE_ESTIMATE' }))
 })
 it('confere ICMS próprio da bandeja sem usar CEST de maquiagem', () => {
  const tray = { ...product, cfop: '6910', ncm: '39239090', cest: '2001500', description: 'Bandeja expositora', productAmount: '6.80',
    declaredIcms: { ...product.declaredIcms, baseAmount: '6.80', amount: '0.82' } }
  const result = calculateAutomaticItem(note, tray, note.recipient?.taxId, true)
  expect(result?.result).toMatchObject({ component: 'ICMS', amount: '0.82' })
  expect(result?.inputs).toContainEqual(expect.objectContaining({ name: 'calculationPurpose', value: 'XML_OWN_ICMS_REVIEW' }))
 })
 it('reconhece a entrada CFOP 2 emitida pela compradora sem converter o CFOP do fornecedor',()=>{
  const ownNote={...note,operationDirection:'0',issuer:{...note.recipient!,taxRegimeCode:'3'},recipient:{...note.issuer}}
  const result=calculateAutomaticInterstateEntry(ownNote,{...product,cfop:'2102'},ownNote.issuer.taxId)
  expect(result?.status).toBe('CALCULATED')
  expect(result?.result?.amount).toBe('27.88')
 })
 it('considera desconto incondicional somente quando base e ICMS do XML reconciliam',()=>{
  const item={...product,discountAmount:'10.00',declaredIcms:{...product.declaredIcms,baseAmount:'90.00',amount:'10.80'}}
  expect(calculate(note,item)?.result?.amount).toBe('25.09')
  expect(calculate(note,{...item,declaredIcms:{...item.declaredIcms,baseAmount:'95.00'}})?.status).toBe('PENDING_DATA')
 })
 it('não inventa MVA, ICMS próprio ausente ou nova retenção sobre ST anterior',()=>{
  expect(calculate(note,{...product,cest:'9999999'})?.status).toBe('PENDING_RULE')
  const {amount,...tax}=product.declaredIcms
  expect(calculate(note,{...product,declaredIcms:tax} as typeof product)?.status).toBe('PENDING_DATA')
  expect(calculate(note,{...product,declaredIcms:{...product.declaredIcms,group:'ICMS60',cst:'60'}})).toBeUndefined()
 })
 it('usa MVA original no Simples e não deduz crédito do Simples',()=>{
  const n={...note,issuer:{...note.issuer,taxRegimeCode:'1'}}
  const item={...product,declaredIcms:{group:'ICMSSN102',csosn:'102',originCode:'0'}}
  const result=calculateAutomaticInterstateEntry(n,item,n.recipient?.taxId)!
  expect(result.status).toBe('CALCULATED')
  expect(result.result?.amount).toBe('21.99')
  expect(result.inputs.find(i=>i.name==='mvaMode')?.value).toBe('ORIGINAL')
 })
})
