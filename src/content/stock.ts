/**
 * Sandbox stock. BASELINE is what Shopify and the market-stall sheet agreed at the last sync (Friday 6 pm);
 * SHOPIFY is the shop's count now; STALL_CSV is the stall's sheet as exported this morning. Written to show each
 * sync rule: sales on one side, sales on both, an oversell, a likely typo, a delivery entered twice, and SKUs on one
 * side only.
 */
export const LAST_SYNC = "2027-03-12T18:00:00.000Z"

export const BASELINE: Record<string, number> = {
  "PP-MUG-SPK": 14, "PP-BOWL-SRV": 5, "PP-TT-OAT": 9, "PP-TWL-WAF": 8, "PP-LGT-RAT": 2, "PP-CH-BRS": 6,
  "PP-CDL-SEA": 20, "PP-GLS-TUM": 7, "PP-THR-HRB": 3, "PP-BRD-OAK": 6, "PP-BSK-SEA": 9, "PP-LMP-CER": 1,
  "PP-CSH-BLK": 12, "PP-COL-ENM": 5, "PP-PLH-ROP": 8, "PP-POT-TER": 18, "PP-CRF-GLS": 6, "PP-PRT-WPD": 10,
  "PP-CST-MRB": 11, "PP-MAT-COR": 4, "PP-NPK-LIN": 7, "PP-WRP-BEE": 9, "PP-VSE-BUD": 10, "PP-PLT-DIN": 12,
}

export const SHOPIFY: Record<string, number> = {
  "PP-MUG-SPK": 11, "PP-BOWL-SRV": 5, "PP-TT-OAT": 7, "PP-TWL-WAF": 8, "PP-LGT-RAT": 1, "PP-CH-BRS": 6,
  "PP-CDL-SEA": 17, "PP-GLS-TUM": 7, "PP-THR-HRB": 3, "PP-BRD-OAK": 10, "PP-BSK-SEA": 9, "PP-LMP-CER": 1,
  "PP-CSH-BLK": 10, "PP-COL-ENM": 5, "PP-PLH-ROP": 8, "PP-POT-TER": 15, "PP-CRF-GLS": 6, "PP-PRT-WPD": 9,
  "PP-CST-MRB": 11, "PP-MAT-COR": 4, "PP-NPK-LIN": 7, "PP-WRP-BEE": 6, "PP-VSE-BUD": 10, "PP-PLT-DIN": 12,
}

export const STALL_CSV = `SKU,Item,Quantity,Notes
PP-MUG-SPK,Speckled mug,14,
PP-BOWL-SRV,Serving bowl,4,sold 1 Sat am
PP-TT-OAT,Tea towel oat,6,
PP-TWL-WAF,Waffle towel,8,
PP-LGT-RAT,Rattan shade,0,last one sold
PP-CH-BRS,Brass holders (pair),6,
PP-CDL-SEA,Sea fennel candle,15,
PP-GLS-TUM,Tumblers set of 4,70,
PP-THR-HRB,Herringbone throw,3,
PP-BRD-OAK,Oak board,10,delivery Fri
PP-BSK-SEA,Seagrass basket,9,
PP-LMP-CER,Ceramic lamp,1,
PP-CSH-BLK,Block print cushion,12,
PP-COL-ENM,Enamel colander,5,
PP-PLH-ROP,Rope plant hanger,7,
PP-POT-TER,Terracotta pot 15cm,11,
PP-CRF-GLS,Glass carafe,6,
PP-PRT-WPD,"West Pier print, A3",10,
PP-CST-MRB,Marble coasters,11,
PP-MAT-COR,Coir mat,4,
PP-NPK-LIN,Linen napkins sage,7,
PP-WRP-BEE,Beeswax wraps,9,
PP-VSE-BUD,Bud vase rust,10,
PP-MUG-BLU,Blue mug (new),4,not on website yet
,Mystery box,3,
`
