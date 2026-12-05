// Roadmap shown on the landing page. "Shipped" items exist in this repository today.
// "Next" items are goals drawn from known gaps in the current app. They are not dated
// commitments: edit this file to match what the team actually plans.

export interface RoadmapItem {
  title: string
  text: string
  /** Marks the items that come first. */
  upNext?: boolean
}

export const SHIPPED: RoadmapItem[] = [
  { title: 'Payments on Arc Mainnet', text: 'Send, request, split and batch USDC with an optional memo.' },
  { title: 'ArcSocialPay contract', text: 'Pull-payment contract for memo payments and post tips, deployed on Arc Mainnet.' },
  { title: 'Messaging and social feed', text: 'Direct messages with in-chat pay, groups, posts, likes, comments and follows.' },
  { title: 'Swap', text: 'Uniswap v3, KyberSwap, AchSwap, LI.FI and Circle App Kit routes for tokens on Arc.' },
  { title: 'Bridge', text: 'Circle CCTP plus a LI.FI, Across and Relay comparison for moving USDC to and from Arc.' },
  { title: 'Full activity history', text: 'Your complete onchain history on Arc, searchable, with CSV export.' },
]

export const NEXT: RoadmapItem[] = [
  { title: 'Circle Gateway', text: 'Explore a unified USDC balance across chains with Circle Gateway.', upNext: true },
  { title: 'Escrow payments', text: 'Hold a payment until both sides agree, released by a reviewed contract.', upNext: true },
  { title: 'Automated recurring payments', text: 'Today scheduled payments are reminders you sign yourself. Automation would need a new, reviewed contract.' },
  { title: 'More bridge recognition', text: 'Show bridges made through Across, Relay and LI.FI in Activity. Only CCTP burns are recognised from chain data today.' },
]
