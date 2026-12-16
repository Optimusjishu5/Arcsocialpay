// Remembers Arc to Sui transfers in this browser, so an interrupted one can finish minting on Sui without burning again.
// A transfer is saved the moment the burn transaction hash exists ("submitted"). It becomes "burned" when Arc confirms the
// burn, and "minted" when the Sui mint is confirmed. Anything that is not "minted" is unfinished and can be resumed.

export interface SuiTransfer {
  /** The burn transaction hash on Arc. Also the id. */
  burnTxHash: string
  /** The Arc wallet that burned, lowercase. */
  owner: string
  suiRecipient: string
  /** 6-decimal USDC units, as text. */
  amount: string
  createdAt: number
  status: 'submitted' | 'burned' | 'minted'
  mintDigest?: string
}

export interface KeyValueStorage { getItem(k: string): string | null; setItem(k: string, v: string): void }

const KEY = 'socialpay:arcToSui:v1'
const MAX_KEPT = 30

function read(storage: KeyValueStorage): SuiTransfer[] {
  try {
    const parsed = JSON.parse(storage.getItem(KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((t) => t && typeof t.burnTxHash === 'string' && typeof t.owner === 'string') : []
  } catch {
    return []
  }
}

function write(storage: KeyValueStorage, list: SuiTransfer[]) {
  try {
    storage.setItem(KEY, JSON.stringify(list.slice(0, MAX_KEPT)))
  } catch {
    /* storage can be full or blocked; the transfer is still on chain */
  }
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

export function transfersFor(storage: KeyValueStorage, owner: string): SuiTransfer[] {
  return read(storage).filter((t) => same(t.owner, owner)).sort((a, b) => b.createdAt - a.createdAt)
}

/** The transfer that is not finished, if any. Newest first. */
export function unfinishedFor(storage: KeyValueStorage, owner: string): SuiTransfer | null {
  return transfersFor(storage, owner).find((t) => t.status !== 'minted') ?? null
}

export function saveBurn(storage: KeyValueStorage, t: Omit<SuiTransfer, 'status' | 'createdAt'> & { createdAt?: number }): SuiTransfer {
  const list = read(storage)
  const existing = list.find((x) => same(x.burnTxHash, t.burnTxHash))
  if (existing) return existing // a second save of the same burn never resets it
  const record: SuiTransfer = { ...t, owner: t.owner.toLowerCase(), createdAt: t.createdAt ?? Date.now(), status: 'submitted' }
  write(storage, [record, ...list])
  return record
}

/** Arc confirmed the burn. */
export function markBurned(storage: KeyValueStorage, burnTxHash: string) {
  write(storage, read(storage).map((t) => (same(t.burnTxHash, burnTxHash) && t.status === 'submitted' ? { ...t, status: 'burned' as const } : t)))
}

export function markMinted(storage: KeyValueStorage, burnTxHash: string, mintDigest: string) {
  write(storage, read(storage).map((t) => (same(t.burnTxHash, burnTxHash) ? { ...t, status: 'minted' as const, mintDigest } : t)))
}

/** Removes a record. Only used after the person confirms the USDC is already on Sui. */
export function forget(storage: KeyValueStorage, burnTxHash: string) {
  write(storage, read(storage).filter((t) => !same(t.burnTxHash, burnTxHash)))
}

export const browserStorage = (): KeyValueStorage | null => (typeof window === 'undefined' || !window.localStorage ? null : window.localStorage)
