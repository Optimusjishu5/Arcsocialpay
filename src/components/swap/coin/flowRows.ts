import { formatTokenAmount, type ArcToken } from '../../../lib/arcTokens'
import type { SwapQuote } from '../../../lib/swapProviders'
import type { CoinToken } from './Coin3D'
import type { FlowData, FlowRow, SwapFlowScreenProps } from './SwapFlowScreen'

const coinOf = (t: ArcToken): CoinToken => ({ symbol: t.symbol, logoURI: t.logoURI, address: t.address })

/** Real figures from a quote, in the order they are shown on the review and complete screens. */
export function quoteFlowData(args: {
  quote: SwapQuote
  tokenIn: ArcToken
  tokenOut: ArcToken
  amountIn: string
  routeName: string
  slippageBps: number
}): FlowData {
  const { quote, tokenIn, tokenOut } = args
  const inNum = Number(quote.amountIn) / 10 ** tokenIn.decimals
  const outNum = Number(quote.amountOut) / 10 ** tokenOut.decimals
  const rate = inNum > 0 ? outNum / inNum : 0
  const rows: FlowRow[] = [
    { label: 'Route', value: args.routeName, icon: 'route' },
    { label: 'Rate', value: `1 ${tokenIn.symbol} ≈ ${rate >= 1000 ? rate.toFixed(2) : rate.toPrecision(5).replace(/\.?0+$/, '')} ${tokenOut.symbol}`, icon: 'rate' },
    { label: 'Minimum received', value: `${formatTokenAmount(quote.minOut, tokenOut.decimals, 8)} ${tokenOut.symbol}`, icon: 'min' },
    { label: 'Max slippage', value: `${args.slippageBps / 100}%`, icon: 'slip' },
    ...quote.details.filter((d) => d.label !== 'Route').map((d): FlowRow => ({ label: d.label, value: d.value, icon: /fee/i.test(d.label) ? 'fee' : 'gas' })),
  ]
  return {
    tokenIn: coinOf(tokenIn), tokenOut: coinOf(tokenOut), amountIn: args.amountIn,
    amountOut: formatTokenAmount(quote.amountOut, tokenOut.decimals, 8), rows,
  }
}

const USDC: CoinToken = { symbol: 'USDC', logoURI: '/tokens/usdc.png' }

/** Screens for a USDC bridge: the same coin in and out, with the real networks and amounts. */
export function bridgeFlowData(a: { from: string; to: string; amountIn: string; amountOut: string; rows: FlowRow[]; note?: string }): { data: FlowData; copy: NonNullable<SwapFlowScreenProps['copy']> } {
  return {
    data: { tokenIn: USDC, tokenOut: USDC, amountIn: a.amountIn, amountOut: a.amountOut, rows: [{ label: 'From', value: a.from, icon: 'route' }, { label: 'To', value: a.to, icon: 'route' }, ...a.rows] },
    copy: {
      title: `Bridging USDC from ${a.from} to ${a.to}`, sub: `${a.amountIn} USDC  →  ${a.amountOut} USDC`, completeLabel: 'Bridge complete',
      fromLine: `From ${a.amountIn} USDC on ${a.from}`, note: a.note ?? 'Shown as quoted. Your receipts have the exact amounts.',
    },
  }
}
