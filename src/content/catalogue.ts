import type { Product } from "@/engine/types"

/**
 * The sandbox catalogue: a fictional Brighton homeware shop. Every product, fact and piece of evidence is sample
 * content written for the demo. Facts are the only things a description may claim; "claims" carry what backs them.
 */
const p = (n: number, x: Omit<Product, "id" | "handle"> & { handle?: string }): Product => ({
  id: `gid://shopify/Product/sbx-${100 + n}`,
  handle: x.handle ?? x.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, ""),
  ...x,
})

export const CATALOGUE: Product[] = [
  p(1, {
    title: "Speckled stoneware mug", productType: "Ceramics", tags: ["kitchen", "stoneware"], priceP: 1800, sku: "PP-MUG-SPK", sold28: 22,
    description: "Nice mug.",
    facts: { material: "Stoneware with a speckled oatmeal glaze", dimensions: "9 cm tall, holds 350 ml", colour: "Oatmeal", care: "Dishwasher and microwave safe", madeIn: "Stoke-on-Trent", details: ["Wide handle that fits two fingers", "Unglazed foot ring"] },
  }),
  p(2, {
    title: "Stoneware serving bowl", productType: "Ceramics", tags: ["kitchen", "stoneware", "serving"], priceP: 4200, sku: "PP-BOWL-SRV", sold28: 6,
    description: "Our best-selling bowl. Eco-friendly and made to last forever, it's the perfect centrepiece for any table!",
    facts: { material: "Stoneware with a reactive blue glaze", dimensions: "28 cm across, 9 cm deep", colour: "Harbour blue", care: "Dishwasher safe; not for the oven", madeIn: "Stoke-on-Trent", details: ["Glaze pools darker at the rim, so no two are quite alike"] },
  }),
  p(3, {
    title: "Linen tea towel", productType: "Textiles", tags: ["kitchen", "linen"], priceP: 1400, sku: "PP-TT-OAT", sold28: 31, lowStockAt: 6,
    description: "",
    facts: { material: "100% linen", dimensions: "50 x 70 cm", colour: "Oat", care: "Machine wash at 40°C; softens with every wash", details: ["Hanging loop", "Stonewashed before it's sold"] },
  }),
  p(4, {
    title: "Waffle cotton bath towel", productType: "Textiles", tags: ["bathroom", "cotton"], priceP: 3200, sku: "PP-TWL-WAF", sold28: 9,
    description: "A soft waffle towel in a soft grey. Soft.",
    facts: { material: "100% cotton waffle weave", dimensions: "70 x 140 cm", colour: "Pebble grey", care: "Machine wash at 40°C; tumble dry low", details: ["Light, quick-drying weave", "Hanging loop"] },
  }),
  p(5, {
    title: "Rattan pendant shade", productType: "Lighting", tags: ["lighting", "rattan"], priceP: 8500, sku: "PP-LGT-RAT", sold28: 4, lowStockAt: 2,
    description: "Bring natural, sustainable style to your space with this stunning handwoven shade.",
    facts: { material: "Rattan", dimensions: "40 cm across, 30 cm tall", care: "Dust with a dry brush", details: ["Ceiling fitting not included", "Fits a standard UK pendant set", "Use with LED bulbs only"] },
  }),
  p(6, {
    title: "Brass candle holders, pair", productType: "Candles", tags: ["candles", "brass"], priceP: 3600, sku: "PP-CH-BRS", sold28: 7,
    description: "A pair of solid brass candle holders. They take standard dinner candles and will slowly darken to a soft, warm patina, or polish them back up if you prefer a shine.",
    facts: { material: "Solid brass", dimensions: "8 cm tall, 6 cm base", care: "Wipe clean; polish with brass cleaner if you want a shine", details: ["Takes standard 2.2 cm dinner candles", "Sold as a pair", "Darkens to a patina over time"] },
  }),
  p(7, {
    title: "Sea fennel candle", productType: "Candles", tags: ["candles", "fragrance"], priceP: 2400, sku: "PP-CDL-SEA", sold28: 18,
    description: "Our signature scent.",
    facts: { material: "Soy wax in a reusable amber glass jar", dimensions: "8 cm tall, 200 g", care: "Trim the wick to 5 mm before each burn; never leave burning unattended", madeIn: "Brighton", madeBy: "poured in small batches in our North Laine workshop", details: ["About 40 hours' burn time", "Notes of sea fennel, salt and cedar"], claims: [{ claim: "Poured by hand in Brighton", evidence: "Made in the shop's own workshop" }] },
  }),
  p(8, {
    title: "Recycled glass tumblers, set of 4", productType: "Glassware", tags: ["kitchen", "glass"], priceP: 2800, sku: "PP-GLS-TUM", sold28: 11,
    description: "Four chunky tumblers with a faint green tint.",
    facts: { material: "Recycled glass", dimensions: "10 cm tall, holds 300 ml", colour: "Sea green tint", care: "Hand wash recommended", details: ["Small bubbles in the glass are part of the process"], claims: [{ claim: "Made from 100% recycled glass", evidence: "Supplier's material specification on file" }] },
  }),
  p(9, {
    title: "Herringbone wool throw", productType: "Textiles", tags: ["living", "wool"], priceP: 9500, sku: "PP-THR-HRB", sold28: 3, lowStockAt: 2,
    description: "Woven in Wales from pure new wool, this herringbone throw is heavy enough for winter evenings and looks good folded over the end of a bed. Fringed ends.",
    facts: { material: "Pure new wool", dimensions: "130 x 180 cm", colour: "Charcoal and cream", care: "Dry clean, or hand wash cold", madeIn: "Wales", details: ["Fringed ends", "About 1.2 kg"], claims: [{ claim: "Woven in Wales", evidence: "Mill invoice on file" }] },
  }),
  p(10, {
    title: "Oak chopping board", productType: "Kitchen", tags: ["kitchen", "wood"], priceP: 3800, sku: "PP-BRD-OAK", sold28: 8,
    description: "",
    facts: { material: "Solid oak", dimensions: "40 x 25 x 2 cm", care: "Hand wash only; oil now and then with food-safe board oil", madeIn: "Sussex", details: ["Rounded edges and a juice groove on one side"], claims: [{ claim: "Made from UK-grown oak", evidence: "Sawmill delivery note on file" }] },
  }),
  p(11, {
    title: "Seagrass storage basket", productType: "Baskets", tags: ["storage", "seagrass"], priceP: 3000, sku: "PP-BSK-SEA", sold28: 10,
    description: "Natural basket, 100% natural materials, natural look.",
    facts: { material: "Seagrass", dimensions: "35 cm across, 30 cm tall", care: "Wipe with a damp cloth; keep dry", details: ["Two woven handles", "Folds over at the rim"] },
  }),
  p(12, {
    title: "Ceramic table lamp", productType: "Lighting", tags: ["lighting", "ceramics"], priceP: 12000, sku: "PP-LMP-CER", sold28: 2, lowStockAt: 1,
    description: "A ceramic lamp base in a chalk-white matt glaze with a linen drum shade. The fabric cable is 1.8 m long with an inline switch.",
    facts: { material: "Matt-glazed ceramic, with a linen drum shade", dimensions: "52 cm tall with shade", colour: "Chalk white", care: "Dust with a dry cloth", details: ["1.8 m fabric cable with inline switch", "UK plug", "E27 bulb, not included"] },
  }),
  p(13, {
    title: "Block-printed cushion cover", productType: "Textiles", tags: ["living", "cotton", "cushions"], priceP: 2800, sku: "PP-CSH-BLK", sold28: 14,
    description: "Lovely cushion.",
    facts: { material: "Cotton", dimensions: "45 x 45 cm", colour: "Indigo on natural", care: "Machine wash cold, inside out", madeBy: "block-printed by hand in our workshop", details: ["Concealed zip", "Cover only; pad sold separately"], claims: [{ claim: "Block-printed by hand", evidence: "Printed in the shop's own workshop" }] },
  }),
  p(14, {
    title: "Enamel colander", productType: "Kitchen", tags: ["kitchen", "enamel"], priceP: 2600, sku: "PP-COL-ENM", sold28: 5,
    description: "",
    facts: { material: "Enamelled steel", dimensions: "24 cm across", colour: "White with a navy rim", care: "Dishwasher safe; enamel can chip if dropped", details: ["Two side handles", "Sits on a footed base"] },
  }),
  p(15, {
    title: "Cotton rope plant hanger", productType: "Garden", tags: ["plants", "cotton"], priceP: 1600, sku: "PP-PLH-ROP", sold28: 12,
    description: "Holds a pot.",
    facts: { material: "Cotton rope with a wooden ring", dimensions: "95 cm long, fits pots up to 18 cm", care: "Hand wash cold", details: ["Pot not included"] },
  }),
  p(16, {
    title: "Terracotta plant pot", productType: "Garden", tags: ["plants", "terracotta"], priceP: 1200, sku: "PP-POT-TER", sold28: 26, lowStockAt: 8,
    description: "A classic terracotta pot with a drainage hole and matching saucer. Frost resistant, so it can live outside all year.",
    facts: { material: "Terracotta", dimensions: "15 cm across, 14 cm tall", care: "Frost resistant; scrub with water", details: ["Drainage hole", "Matching saucer included"] },
  }),
  p(17, {
    title: "Glass carafe", productType: "Glassware", tags: ["kitchen", "glass"], priceP: 2200, sku: "PP-CRF-GLS", sold28: 7,
    description: "",
    facts: { material: "Borosilicate glass", dimensions: "1 litre, 22 cm tall", care: "Dishwasher safe", details: ["Upturned tumbler doubles as a lid", "Tumbler included"] },
  }),
  p(18, {
    title: "West Pier at dusk print, A3", productType: "Prints", tags: ["art", "prints", "brighton"], priceP: 3500, sku: "PP-PRT-WPD", sold28: 9,
    description: "Iconic, timeless and unique, the must-have print for every home!",
    facts: { material: "300 gsm matt art paper, giclée printed", dimensions: "A3 (29.7 x 42 cm)", care: "Frame behind glass; keep out of direct sun", madeIn: "Brighton", details: ["Unframed", "Signed on the back"], claims: [{ claim: "Printed in Brighton", evidence: "Local printer's invoice on file" }] },
  }),
  p(19, {
    title: "Marble coasters, set of 4", productType: "Kitchen", tags: ["living", "marble"], priceP: 2000, sku: "PP-CST-MRB", sold28: 13,
    description: "",
    facts: { material: "Marble with cork backing", dimensions: "10 cm across", colour: "White with grey veining", care: "Wipe clean; marble can stain, so blot spills", details: ["Cork backing protects tables"] },
  }),
  p(20, {
    title: "Coir doormat", productType: "Living", tags: ["entrance", "coir"], priceP: 2500, sku: "PP-MAT-COR", sold28: 6,
    description: "A hard-wearing coir doormat that scrapes boots clean.",
    facts: { material: "Coir with a non-slip backing", dimensions: "40 x 60 cm", care: "Shake or vacuum; keep under cover", details: ["For indoor or covered porch use"] },
  }),
  p(21, {
    title: "Linen napkins, set of 4", productType: "Textiles", tags: ["kitchen", "linen", "dining"], priceP: 2400, sku: "PP-NPK-LIN", sold28: 8,
    description: "",
    facts: { material: "100% linen", dimensions: "45 x 45 cm each", colour: "Sage", care: "Machine wash at 40°C", details: ["Stonewashed", "Mitred corners"] },
  }),
  p(22, {
    title: "Beeswax food wraps, set of 3", productType: "Kitchen", tags: ["kitchen", "beeswax"], priceP: 1500, sku: "PP-WRP-BEE", sold28: 19,
    description: "Sustainable, plastic-free and planet-saving! The natural way to save the oceans.",
    facts: { material: "Cotton coated in beeswax, pine resin and jojoba oil", dimensions: "One each: 20, 25 and 33 cm square", care: "Rinse in cool water with mild soap; not for raw meat", details: ["Lasts about a year with care", "Warm it in your hands to seal"] },
  }),
  p(23, {
    title: "Ceramic bud vase", productType: "Ceramics", tags: ["living", "ceramics", "vases"], priceP: 1600, sku: "PP-VSE-BUD", sold28: 15,
    description: "",
    facts: { material: "Stoneware with a satin glaze", dimensions: "12 cm tall", colour: "Rust", care: "Hand wash", madeIn: "Stoke-on-Trent", details: ["Holds water; for one or two stems"] },
  }),
  p(24, {
    title: "Stoneware dinner plate", productType: "Ceramics", tags: ["kitchen", "stoneware", "dining"], priceP: 2200, sku: "PP-PLT-DIN", sold28: 16,
    description: "A wide-rimmed dinner plate in the same speckled oatmeal glaze as our mugs. Dishwasher and microwave safe.",
    facts: { material: "Stoneware with a speckled oatmeal glaze", dimensions: "27 cm across", colour: "Oatmeal", care: "Dishwasher and microwave safe", madeIn: "Stoke-on-Trent", details: ["Wide rim", "Stacks neatly"] },
  }),
]

export const productById = (id: string) => CATALOGUE.find((x) => x.id === id) ?? null
export const productBySku = (sku: string) => CATALOGUE.find((x) => x.sku === sku) ?? null
