// Plain-language Terms of Use and Privacy Policy. They describe how SocialPay works today: a non-custodial
// app on Arc Mainnet, with chat and social data kept in the SocialPay database when server sync is on.

export interface LegalSection { id: string; title: string; paragraphs?: string[]; bullets?: string[] }
export interface LegalDoc { slug: 'terms' | 'privacy'; title: string; updated: string; intro: string; sections: LegalSection[] }

export const LEGAL_UPDATED = 'December 15, 2026'

export const TERMS: LegalDoc = {
  slug: 'terms',
  title: 'Terms of Service',
  updated: LEGAL_UPDATED,
  intro:
    'These terms govern your use of SocialPay at socialpay.online, including the app, the documentation and the ArcSocialPay smart contract interface. By connecting a wallet or using SocialPay you agree to them. If you do not agree, do not use SocialPay.',
  sections: [
    {
      id: 'what',
      title: 'What SocialPay is',
      paragraphs: [
        'SocialPay is a non-custodial app on Arc Mainnet. It lets you send, request, split and receive USDC, chat and post with other wallets, and swap or bridge tokens through third-party providers. Your funds stay in your own wallet. SocialPay never holds your keys or your money.',
        'SocialPay is software that helps you prepare transactions. You sign every transaction yourself in your wallet, and SocialPay cannot sign, move, freeze or reverse anything for you.',
      ],
    },
    {
      id: 'eligibility',
      title: 'Who can use it',
      bullets: [
        'You must be at least 18 years old and able to enter a binding agreement.',
        'You must not use SocialPay if you are subject to sanctions, or if using it would be illegal where you live.',
        'You are responsible for following the laws and tax rules that apply to you.',
      ],
    },
    {
      id: 'wallet',
      title: 'Your wallet and your responsibility',
      bullets: [
        'You alone control your wallet and are responsible for keeping its keys and recovery phrase safe. SocialPay can never recover them.',
        'Check the recipient, amount, network and token before you sign. Transactions on Arc are final once confirmed and cannot be undone by SocialPay or anyone else.',
        'Signing in to SocialPay with a wallet message proves you control the wallet. Do not sign messages or transactions you do not understand.',
      ],
    },
    {
      id: 'risks',
      title: 'Risks of real funds',
      paragraphs: [
        'SocialPay runs on Arc Mainnet and moves real USDC and other tokens. Digital assets and smart contracts carry risk, including software bugs, network congestion, failed or delayed transactions, price movement, slippage, depegging of a stablecoin, and loss from mistakes or scams. Start with small amounts and use SocialPay at your own risk.',
        'The ArcSocialPay contract and the SocialPay code are open source so you can read them. Open source is not a guarantee that the code is free of errors.',
      ],
    },
    {
      id: 'fees',
      title: 'Fees',
      paragraphs: [
        'SocialPay does not add its own fee to payments. Network fees on Arc are paid in USDC to the network, and swap and bridge providers may charge their own fees. The fees you will pay are shown before you confirm, but they can change until the transaction is mined.',
      ],
    },
    {
      id: 'third-parties',
      title: 'Third-party services',
      paragraphs: [
        'Swaps and bridges are provided by third parties such as Circle (CCTP and App Kit), Uniswap, KyberSwap, AchSwap, LI.FI, Across and Relay. Wallet connections use services such as MetaMask, Coinbase Wallet and WalletConnect, and data is read from the Arc network and the Arc Explorer. These services run their own contracts and have their own terms. SocialPay does not control them and is not responsible for what they do, their prices, or their availability.',
        'SocialPay is a member of the Circle Alliance Program. Membership does not mean that Circle endorses, sponsors or is responsible for SocialPay or its products.',
      ],
    },
    {
      id: 'content',
      title: 'Your content and conduct',
      paragraphs: [
        'You own the profile details, posts, comments and messages you create. You give SocialPay permission to store, display and deliver them to the people you share them with so the app can work. Content you post publicly can be seen by anyone and may be copied by others.',
      ],
      bullets: [
        'Do not use SocialPay to break the law, defraud or scam others, harass or threaten people, share content that exploits children, spread malware, or impersonate someone.',
        'Do not try to attack, overload, scrape or reverse engineer the service in ways that harm it or other users.',
        'SocialPay may remove content or limit access to the SocialPay service for people who break these rules. It cannot remove anything from the public blockchain.',
      ],
    },
    {
      id: 'no-advice',
      title: 'No advice',
      paragraphs: [
        'Nothing in SocialPay is financial, investment, legal or tax advice. Prices and quotes are estimates provided by third parties and may change or fail.',
      ],
    },
    {
      id: 'availability',
      title: 'Availability and changes',
      paragraphs: [
        'SocialPay is provided as it is and as available. Features may change, pause or end, and the app may be unavailable because of maintenance, network problems or problems at a third-party provider. Your funds are not held by SocialPay, so they stay in your wallet when the service is down.',
      ],
    },
    {
      id: 'liability',
      title: 'Disclaimers and limits of liability',
      paragraphs: [
        'To the fullest extent the law allows, SocialPay is provided without warranties of any kind, and SocialPay and the people who build it are not liable for losses that come from your use of the service, including lost funds, failed or mistaken transactions, third-party providers, network or wallet problems, or unauthorized access to your wallet. Nothing here limits liability that cannot be limited by law.',
      ],
    },
    {
      id: 'changes',
      title: 'Changes to these terms',
      paragraphs: [
        'We may update these terms. The date at the top shows when they last changed. If you keep using SocialPay after a change, you accept the new terms.',
      ],
    },
  ],
}

export const PRIVACY: LegalDoc = {
  slug: 'privacy',
  title: 'Privacy Policy',
  updated: LEGAL_UPDATED,
  intro:
    'This policy explains what information SocialPay uses, why, and the choices you have. SocialPay is non-custodial: it never holds your funds or your wallet keys. It also has no advertising and does not sell your information.',
  sections: [
    {
      id: 'collect',
      title: 'What we use',
      paragraphs: ['Depending on what you do in the app, SocialPay handles the following.'],
      bullets: [
        'Wallet address and sign-in. When you connect a wallet and sign in, SocialPay learns your public wallet address and checks a signature to confirm you control it. The sign-in is saved in your browser for up to 30 days.',
        'Profile and social content. A username, bio, profile picture, posts, comments, likes, reposts and who you follow, if you use those features.',
        'Messages. Chat messages, replies, reactions and in-chat payment or request cards, shown to the people in the conversation. Messages are protected by wallet-signed sessions but are not end-to-end encrypted, so the SocialPay service and its database provider can technically read what is stored.',
        'Transaction records. For payments, tips, swaps and bridges you make through SocialPay: transaction hash, network, token, amount, the addresses involved, status and time, used for your activity history.',
        'Usage counts. When a wallet signs in or opens the app, SocialPay records the wallet address and the time, to count users, active users and connects. The public Analytics page shows totals only, never wallet addresses.',
        'Technical data. Your hosting provider and the services the app calls receive technical information such as your IP address, browser type and request times as part of normal operation and security.',
      ],
    },
    {
      id: 'device',
      title: 'What stays on your device',
      paragraphs: [
        'SocialPay keeps settings, your theme, a saved sign-in, your last known balance, and a cache of chats, posts and activity in your browser storage so the app is fast. SocialPay does not use advertising cookies or trackers. If the SocialPay database is not available, some data stays only on your device.',
      ],
    },
    {
      id: 'blockchain',
      title: 'Public blockchain data',
      paragraphs: [
        'Payments, swaps and bridges are recorded on public blockchains such as Arc. Anyone can see them, including your wallet address, the amount and the other address. This data is permanent and neither SocialPay nor anyone else can delete or change it.',
      ],
    },
    {
      id: 'use',
      title: 'How it is used',
      bullets: [
        'To run the app: show your balance and history, deliver messages, sync your profile and posts, and prepare transactions for you to sign.',
        'To keep the service safe: rate limiting, spotting abuse and checking that transactions are real.',
        'To understand how the service is used, in totals such as users and payments.',
        'To respond when you contact us.',
      ],
    },
    {
      id: 'share',
      title: 'Who receives information',
      paragraphs: [
        'SocialPay does not sell your information. It is shared only as needed to run the service, with the people you chat or post to, and with these kinds of providers:',
      ],
      bullets: [
        'Infrastructure: the hosting provider (Vercel) and the database provider (Turso) that store and serve SocialPay data.',
        'Blockchain services: the Arc network RPC endpoints and the Arc Explorer (Blockscout), which see the addresses and transactions you look up or send.',
        'Swap and bridge providers: Circle, Uniswap, KyberSwap, AchSwap, LI.FI, Across and Relay. To get a price or run a transaction they receive your wallet address, the tokens, the amount and the networks.',
        'Wallet services: your wallet app, and if you use them, Coinbase Wallet or WalletConnect.',
        'Fonts: the page loads fonts from Google Fonts, which receives your IP address.',
      ],
    },
    {
      id: 'keep',
      title: 'How long it is kept',
      paragraphs: [
        'Profile, social, chat and transaction records stay in the SocialPay database until they are deleted. Deleting a message "for me" removes it only from your own view. Sign-ins expire after 30 days. Public blockchain data cannot be removed.',
      ],
    },
    {
      id: 'choices',
      title: 'Your choices',
      bullets: [
        'You can disconnect your wallet at any time, and you can clear the data SocialPay keeps in your browser from your browser settings.',
        'You can edit or remove your profile picture, bio and posts in the app.',
        'You can ask us to access, correct or delete the data tied to your wallet address that is stored in the SocialPay database, using the contact details below. Depending on where you live, you may have more rights under local law, and we will respect them.',
      ],
    },
    {
      id: 'security',
      title: 'Security',
      paragraphs: [
        'SocialPay protects private data with signed sessions, per-wallet access checks and encrypted connections. No online service is perfectly secure, so please keep your wallet and devices safe.',
      ],
    },
    {
      id: 'children',
      title: 'Children',
      paragraphs: ['SocialPay is not meant for people under 18, and we do not knowingly collect information from them.'],
    },
    {
      id: 'changes',
      title: 'Changes to this policy',
      paragraphs: ['We may update this policy. The date at the top shows the latest change, and important changes will be shown in the app or on this page.'],
    },
  ],
}
