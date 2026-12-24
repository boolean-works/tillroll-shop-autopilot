/** Every rule Tillroll relies on, where it came from, and when we read it. */
export interface Source {
  title: string
  url: string
  read: string
  note: string
}

const D = "24 Dec 2026"

export const SOURCES: { group: string; items: Source[] }[] = [
  {
    group: "Shopify app platform",
    items: [
      { title: "Shopify: Polaris web components, versioning", url: "https://shopify.dev/docs/api/app-home/latest/web-components/versioning", read: D, note: "polaris-2.js is the stable 2.x channel; the unversioned polaris.js stays on 1.x. Polaris can load on pages outside the admin." },
      { title: "Shopify: Polaris web components", url: "https://shopify.dev/docs/api/app-home/polaris-web-components", read: D, note: "The component list (s-page, s-section, s-table and so on). Polaris React is deprecated and its repository archived." },
      { title: "Shopify: App Bridge APIs", url: "https://shopify.dev/docs/api/app-home/latest/apis", read: D, note: "The shopify global, toasts and idToken(); its fetch adds the ID token to the app's own requests." },
      { title: "Shopify: ID tokens", url: "https://shopify.dev/docs/apps/build/authentication-authorization/id-tokens", read: D, note: "HS256 JWT signed with the client secret, one minute long; check exp, nbf, aud, iss and dest." },
      { title: "Shopify: Token exchange", url: "https://shopify.dev/docs/apps/build/authentication-authorization/implement-token-exchange", read: D, note: "Swap the ID token for an access token; 401 plus X-Shopify-Retry-Invalid-Session-Request makes App Bridge retry." },
      { title: "Shopify: Access tokens", url: "https://shopify.dev/docs/apps/build/authentication-authorization/access-tokens", read: D, note: "Apps created from 1 Dec 2026 must use expiring offline tokens (one hour, 90-day rotating refresh token)." },
      { title: "Shopify: App configuration (shopify.app.toml)", url: "https://shopify.dev/docs/apps/build/cli-for-apps/app-configuration", read: D, note: "Access scopes and webhook subscriptions, including compliance_topics, are declared in the file." },
      { title: "Shopify: API versioning", url: "https://shopify.dev/docs/api/usage/versioning", read: D, note: "2026-10 is the latest stable version; 2027-01 is the release candidate." },
    ],
  },
  {
    group: "Shopify webhooks and customer data",
    items: [
      { title: "Shopify: Verify webhook deliveries", url: "https://shopify.dev/docs/apps/build/webhooks/verify-deliveries", read: D, note: "Base64 HMAC-SHA256 of the raw body with the client secret, compared in constant time." },
      { title: "Shopify: Webhook delivery structure", url: "https://shopify.dev/docs/apps/build/webhooks/delivery-structure", read: D, note: "Headers, X-Shopify-Webhook-Id for duplicates, 5-second timeout, 8 retries over 4 hours." },
      { title: "Shopify: Privacy law compliance", url: "https://shopify.dev/docs/apps/build/compliance/privacy-law-compliance", read: D, note: "The three mandatory webhooks, their payloads, 401 on a bad HMAC, and 30 days to complete." },
      { title: "Shopify: Protected customer data", url: "https://shopify.dev/docs/apps/launch/protected-customer-data", read: D, note: "Name, email, phone and address each need approval; abandoned checkout recovery links need all four." },
      { title: "Shopify Admin GraphQL: CustomerEmailAddress", url: "https://shopify.dev/docs/api/admin-graphql/2026-10/objects/CustomerEmailAddress", read: D, note: "marketingState: SUBSCRIBED, NOT_SUBSCRIBED, PENDING, UNSUBSCRIBED or INVALID." },
      { title: "Shopify Admin GraphQL: CustomerPhoneNumber", url: "https://shopify.dev/docs/api/admin-graphql/2026-10/objects/CustomerPhoneNumber", read: D, note: "whatsAppMarketingConsent and smsMarketingConsent, each with a state." },
    ],
  },
  {
    group: "Shopify Admin GraphQL operations",
    items: [
      { title: "productUpdate", url: "https://shopify.dev/docs/api/admin-graphql/2026-10/mutations/productUpdate", read: D, note: "Takes product: { id, descriptionHtml }; needs write_products." },
      { title: "inventorySetQuantities", url: "https://shopify.dev/docs/api/admin-graphql/2026-10/mutations/inventorySetQuantities", read: D, note: "Set available with changeFromQuantity (mandatory from 2026-07) and an @idempotent key." },
      { title: "InventoryLevel", url: "https://shopify.dev/docs/api/admin-graphql/2026-10/objects/InventoryLevel", read: D, note: "Per-location quantities by name; these reads are deprecated from 2027-01." },
      { title: "AbandonedCheckout", url: "https://shopify.dev/docs/api/admin-graphql/2026-10/objects/AbandonedCheckout", read: D, note: "abandonedCheckouts query with abandonedCheckoutUrl, customer, line items and completedAt." },
    ],
  },
  {
    group: "Shopify terms",
    items: [
      { title: "Shopify API License and Terms of Use", url: "https://www.shopify.com/legal/api-terms", read: D, note: "No training AI on Shopify data; service providers must protect merchant data; contact customers only with consent; delete merchant data within 30 days of uninstall." },
      { title: "Shopify Partner Program Agreement", url: "https://www.shopify.com/partners/terms", read: D, note: "The same limits on AI training and on contacting customers." },
    ],
  },
  {
    group: "UK marketing and green claims rules",
    items: [
      { title: "PECR regulation 22", url: "https://www.legislation.gov.uk/uksi/2003/2426/regulation/22", read: D, note: "Marketing email needs prior consent, apart from the narrow soft opt-in." },
      { title: "ICO: electronic mail marketing rules", url: "https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guidance-on-direct-marketing-using-electronic-mail/how-do-we-comply-with-the-pecr-electronic-mail-marketing-rules/", read: `${D} (web.archive.org copy of 14 Dec 2026)`, note: "Browsing a website isn't enough for the soft opt-in. Tillroll doesn't rely on it." },
      { title: "ICO: identifying direct marketing", url: "https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/direct-marketing-guidance/identify-direct-marketing/", read: `${D} (web.archive.org copy of 25 Oct 2026)`, note: "A message that encourages a purchase is likely direct marketing. We treat basket reminders as marketing (our reading)." },
      { title: "Data (Use and Access) Act 2025, Schedule 13", url: "https://www.legislation.gov.uk/ukpga/2025/18/schedule/13", read: D, note: "PECR fines now go up to £17.5m or 4% of worldwide turnover." },
      { title: "CMA: Green Claims Code", url: "https://www.gov.uk/government/publications/green-claims-code-making-environmental-claims/environmental-claims-on-goods-and-services", read: D, note: "Six principles: truthful, clear, complete, fair comparisons, full life cycle, substantiated." },
      { title: "DMCC Act 2024, section 182", url: "https://www.legislation.gov.uk/ukpga/2024/13/section/182", read: D, note: "The CMA can fine up to £300,000 or 10% of turnover for misleading claims (in force since 6 Apr 2025)." },
      { title: "CAP Code section 11 (environmental claims)", url: "https://www.asa.org.uk/type/non_broadcast/code_section/11.html", read: D, note: "Absolute claims need a high level of substantiation." },
      { title: "ASA ruling: Sterling Wholesale Ltd (18 Sep 2024)", url: "https://www.asa.org.uk/rulings/sterling-wholesale-ltd-a24-1248182-sterling-wholesale-ltd.html", read: D, note: "\"Handmade in Italy\" without evidence was ruled misleading." },
    ],
  },
  {
    group: "WhatsApp and Google Sheets",
    items: [
      { title: "WhatsApp Cloud API: send messages", url: "https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/send-messages", read: D, note: "POST /{phone-number-id}/messages with a template; Graph API v27.0." },
      { title: "WhatsApp: template categories", url: "https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-categorization", read: D, note: "A basket reminder is a MARKETING template." },
      { title: "WhatsApp Business Messaging Policy", url: "https://whatsappbusiness.com/policy/", read: D, note: "Message only people who gave opt-in permission, and respect every opt-out." },
      { title: "WhatsApp: getting opt-in", url: "https://developers.facebook.com/documentation/business-messaging/whatsapp/getting-opt-in", read: D, note: "The opt-in must name the business and follow local law." },
      { title: "Google Sheets API: spreadsheets.values.update", url: "https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets.values/update", read: D, note: "Read and write a range; service accounts work once the sheet is shared with them." },
    ],
  },
]
