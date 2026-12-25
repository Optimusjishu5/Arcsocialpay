# SocialPay brand SEO audit

Date: 2026-12-25. Scope: google.com brand queries "SocialPay", "SocialPay Arc", "SocialPay USDC".
Status: audit only. Nothing in the app, metadata, routing or UI was changed.

Method: live fetches of https://www.socialpay.online (home, docs, legal, sitemap, robots, JSON-LD), the GitHub repository and user profile, the Circle Alliance Directory page, public mirrors of the X profile, and a web search for brand results.
Not checked (no access): Google Search Console (index status, coverage, sitelinks, queries), and the X profile page itself (X blocks automated reads, so the bio below comes from public mirrors and may be a few days old).

## 1. What is already good

- Sitemap lists 18 public URLs, all return 200, no duplicates. robots.txt blocks only /api/, app screens and ?pay= links.
- Each public page has a unique title, description and canonical. Open Graph and X card tags are now per page (merged in PR #11).
- apex socialpay.online redirects (308) to https://www.socialpay.online with path and query kept.
- One JSON-LD block with Organization, ImageObject (logo), WebSite and SoftwareApplication. Separate, unique @id for each.
- Brand name "SocialPay" is spelled the same in the page title, og:site_name, JSON-LD, the Circle Alliance Directory entry and the X profile.
- The three profile links in JSON-LD sameAs all resolve: X https://x.com/SocialPayHQ, GitHub repo, Circle Alliance page https://partners.circle.com/partner/socialpay (the Circle page title is "SocialPay | Circle Alliance Directory").
- Third-party mentions already exist: Circle Alliance Directory, Arc House posts by the founder, Arc ecosystem posts.

## 2. Findings and recommendations

Impact: High / Medium / Low. Risk: how likely the change is to affect anything other than SEO.

### A. Structured data (Organization and WebSite)

| # | Finding | Recommendation | Impact | Risk |
|---|---|---|---|---|
| A1 | WebSite has no `alternateName`. Google's site-name feature uses the WebSite name plus alternate names. | Add `alternateName: ["SocialPay Arc", "SocialPay on Arc"]` to WebSite, and `alternateName` to Organization. Keep "SocialPay" as `name`. | Medium | None (data only) |
| A2 | Organization has no contact information, although the footer already shows a public contact email. | Add `contactPoint` (customer support, email) using the same address the footer shows. Skip if you prefer not to expose it to structured data. | Low | Low (email is already public) |
| A3 | `sameAs` lists the GitHub repository, not a profile. The GitHub user profile (Optimusjishu5) has no name, bio or link, so it does not identify SocialPay. | Keep the repo in sameAs. Optionally add Arc House and Circle pages. Do not add the personal GitHub profile unless you want the founder tied to the brand. | Low | None |
| A4 | SoftwareApplication has no `offers`, so it can never qualify for software rich results. | Add `offers` only if you are comfortable stating the app is free to use. Network and swap fees exist, so I would leave it out unless you confirm wording. | Low | Low (claim accuracy) |
| A5 | No `founder` or `foundingDate` on Organization. | Only add with your consent. The founder is public on Arc House. Not needed for brand ranking. | Low | Privacy |

### B. Official profile links and consistency

| # | Finding | Recommendation | Impact | Risk |
|---|---|---|---|---|
| B1 | X bio links to `socialpay.online/` (apex). It now redirects, but the canonical is `www`. | In the X profile, set the website to `https://www.socialpay.online`. Same for any other profile that links the apex. | Medium | None |
| B2 | GitHub repo description is "SocialPay - Payment USDC", no topics, README title is "SocialPay (Next.js + Turso + Arc Mainnet)". Repo name is "Arcsocialpay", which differs from the brand. | Change the GitHub description to "SocialPay: social payments on Arc. Send, receive, swap and bridge USDC, with chat and a social feed." Add topics: socialpay, arc, usdc, circle, payments, web3. Set the homepage to `https://www.socialpay.online`. This is done on GitHub, not in code. | Medium | None |
| B3 | X bio calls SocialPay a "Circle alliance partner" in some captures and "member" in others. Website says "certified member". | Use the same words everywhere. Use the Circle directory's wording. | Low | None |
| B4 | The Circle directory entry lists the website; confirm it is `https://www.socialpay.online`. | Check the field in the Circle partner portal. | Medium | None |
| B5 | Google also sees the older apex URL in third-party indexes (a search result for `https://socialpay.online/` still exists). | No code change. The 308 redirect plus canonicals will consolidate it over time. Search Console's "Change of address" tool is not needed, because the domain is the same. | Low | None |

### C. Indexing of public pages

| # | Finding | Recommendation | Impact | Risk |
|---|---|---|---|---|
| C1 | I cannot see index status without Search Console. Search results already include the home page, /docs and the GitHub repo. | In Search Console, add the `https://www.socialpay.online` URL-prefix property (or a Domain property), submit the sitemap, run URL Inspection on `/`, `/docs`, `/docs/getting-started`, `/terms`, `/privacy`, and click Request indexing. | High | None |
| C2 | No `google-site-verification` tag in the page, so ownership is verified some other way (DNS) or not yet. | Verify with a DNS TXT record (preferred, no code). | High | None |
| C3 | `/home` is blocked in robots.txt and shows "not indexed". This is intentional. | No action. | n/a | n/a |
| C4 | Bing: not checked. | Add the site in Bing Webmaster Tools and import from Search Console. Bing also feeds other search engines. | Low | None |

### D. Brand name consistency in page metadata

| # | Finding | Recommendation | Impact | Risk |
|---|---|---|---|---|
| D1 | Home title is "SocialPay | Social Payments on Arc" (36 chars). It covers "SocialPay" and "Arc" but not "USDC". | Change to "SocialPay | Social Payments and USDC on Arc" (about 43 chars). Supports the "SocialPay USDC" query. | Medium | Low (title text only) |
| D2 | Home meta description is 163 characters, slightly over the usual 155-160 display limit. | Trim to about 150 characters, keep "SocialPay", "Arc" and "USDC" near the front. | Low | None |
| D3 | The visible H1 is "Social Payments. One Seamless Experience." The brand name does not appear in the H1. The headline is animated letter by letter. | Optional. Add a visually hidden "SocialPay:" prefix, or a small visible brand line above the H1. This touches the landing UI, so I will not do it unless you ask. | Medium | Medium (UI) |
| D4 | og:image is 1024 x 1024 with the "large image" card. | Provide a 1200 x 630 share image so previews are not cropped. Needs a new image from you. | Low | None |

### E. Search visibility and sitelinks

Google chooses sitelinks automatically. They appear for brand searches once the site has clear structure, several well-linked indexed pages, and some brand demand. You cannot request them directly.

| # | Recommendation | Impact | Risk |
|---|---|---|---|
| E1 | Keep the current crawlable links to /docs, the doc pages and /terms and /privacy from the home page (already present). Add the key doc pages (Getting Started, Security, FAQ) to the header or footer link row so Google sees them site-wide. Small UI change, so only on approval. | Medium | Low (UI) |
| E2 | Brand queries need more than the website: bios on X, GitHub, Circle directory and Arc House all point to `https://www.socialpay.online` with the same name and one-line description. Ask the Arc ecosystem page, Circle Alliance page and any listings to link to the canonical www URL. | High | None |
| E3 | "SocialPay" is a generic name. Other products with the same or similar names compete. The best defence is the combined query "SocialPay Arc", plus consistent mentions of "SocialPay on Arc" in titles, bios and posts. | High | None |
| E4 | Publish one short, indexable page for the brand query, such as an "About SocialPay" section on the home page or docs overview, that states in one paragraph: what it is, the network (Arc), and the token (USDC). The Platform Overview doc already covers most of this and is in the sitemap. | Low | None |
| E5 | Optional: add `llms.txt` and a web app manifest. Neither helps Google ranking directly. | Low | None |

## 3. Suggested order

1. Search Console and DNS verification, sitemap submit, request indexing (C1, C2). No code.
2. Fix profiles outside the code: X website link, GitHub description, topics and homepage, Circle directory website, wording of "member" (B1 to B4).
3. Code change, one small PR: WebSite and Organization alternateName, optional contactPoint, home title and description tweaks (A1, A2, D1, D2).
4. Later, on your decision: H1 brand line (D3), header and footer links to key docs (E1), new share image (D4).

## 4. Risks and limits

- No one can promise a Google ranking or sitelinks. These steps remove obstacles and strengthen signals. Results usually take weeks.
- Changing the home title can briefly change how the result looks in Google while it is re-crawled.
- Items marked UI (D3, E1) change the visible landing page, which you asked me to leave alone unless you approve.
- The findings about the X profile come from public mirrors, not X itself.

Nothing has been implemented. Tell me which items to build (for example "A1, A2, D1, D2") and I will do them on a new branch for your review.
