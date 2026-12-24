import { claudeEnabled, claudeModel } from "./claude"
import { emailEnabled } from "./email"
import { sheetsEnabled } from "./sheets"
import { API_VERSION, shopifyEnabled } from "./shopify"
import { whatsappEnabled } from "./whatsapp"

/** What's switched on. Only true or false (and model and API version names), never a secret. */
export function switches() {
  return {
    claude: claudeEnabled(),
    model: claudeEnabled() ? claudeModel() : null,
    shopify: shopifyEnabled(),
    shopifyApiVersion: API_VERSION(),
    adminToken: (process.env.TILLROLL_ADMIN_TOKEN ?? "").length >= 16,
    sheets: sheetsEnabled(),
    email: emailEnabled(),
    whatsapp: whatsappEnabled(),
  }
}
