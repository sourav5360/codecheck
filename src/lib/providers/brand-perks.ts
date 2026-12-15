import type { PerkType } from "../types";

export interface SeedPerkDefinition {
  domain: string;
  perkType: PerkType;
  provider: string;
  discountSummary: string;
  claimUrl: string;
  stackableNote?: string | null;
}

type PerkTuple = [
  domain: string,
  perkType: PerkType,
  provider: string,
  discountSummary: string,
  claimUrl: string,
  stackableNote?: string | null,
];

const RAW_PERKS: PerkTuple[] = [
  // === PHONES & TELECOM ===
  ["apple.com", "student", "Direct", "Up to $150 off Mac/iPad + Education pricing", "https://www.apple.com/ca_edu_93120/store", "Verified via UNiDAYS or school email"],
  ["samsung.com", "student", "SPC", "Up to 30% off Galaxy & TVs", "https://www.samsung.com/ca/offer/student-discounts/", "Also available via Student Beans & EPP"],
  ["samsung.com", "membership_epp", "EPP", "Up to 30% off via Employer EPP", "https://www.samsung.com/ca/offer/epp/", "Stacks with trade-in bonuses"],
  ["samsung.com", "first_app", "Direct", "$50–$100 off first Samsung Shop App order", "https://www.samsung.com/ca/apps/samsung-shop-app/", "Select Galaxy devices"],
  ["store.google.com", "student", "Student Beans", "10% off Pixel & Nest devices", "https://store.google.com", "Excludes launch promos"],
  ["oneplus.com", "student", "Student Beans", "10% off phones & buds", "https://www.oneplus.com/ca_en/student-program"],
  ["motorola.com", "email_signup", "Direct", "10% off first order", "https://www.motorola.ca"],
  ["rogers.com", "membership_epp", "EPP", "$15–$25/mo off RPP plans", "https://www.rogers.com/rpp", "Employer or CAA membership"],
  ["bell.ca", "membership_epp", "EPP", "Up to 30% off EPP mobility plans", "https://www.bell.ca/Mobility/Exclusive-Partner-Program"],
  ["telus.com", "membership_epp", "EPP", "Exclusive Partner Program plans", "https://www.telus.com/en/mobility/epp-corporate-plan"],
  ["bestbuy.ca", "email_signup", "Direct", "Early access & subscriber-only codes", "https://www.bestbuy.ca/en-ca/newsletter"],
  ["otterbox.com", "student", "Student Beans", "15% off cases & screen protectors", "https://www.otterbox.com/en-us/student-discount.html"],
  ["otterbox.com", "email_signup", "Direct", "10% off first order", "https://www.otterbox.com"],
  ["anker.com", "student", "Student Beans", "15% off chargers & power banks", "https://www.anker.com/student-discount"],
  ["anker.com", "email_signup", "Direct", "10% off first order", "https://www.anker.com"],

  // === CLOTHING & FOOTWEAR ===
  ["nike.com", "student", "SheerID", "10% off sitewide", "https://www.nike.com/help/a/student-discount", "Up to $500 cart value"],
  ["nike.com", "student", "SPC", "10% off in-store & online (CA)", "https://www.spccard.ca", "Excludes Jordan Retro launches"],
  ["nike.com", "first_app", "Direct", "$20 off first Nike App order", "https://www.nike.com/nike-app"],
  ["nike.com", "birthday", "Direct", "10–20% birthday reward (Nike Member)", "https://www.nike.com/membership"],
  ["adidas.ca", "student", "SPC", "20–30% off via SPC / UNiDAYS", "https://www.adidas.ca/en/student-discount", "Excludes limited drops"],
  ["adidas.ca", "email_signup", "Direct", "15% off first order (adiClub)", "https://www.adidas.ca/en/adiclub"],
  ["adidas.ca", "birthday", "Direct", "15% birthday voucher (adiClub)", "https://www.adidas.ca/en/adiclub"],
  ["lululemon.com", "membership_epp", "SheerID", "15% off Military & First Responders", "https://shop.lululemon.com/about/military-first-responder"],
  ["hm.com", "student", "SPC", "10% off via SPC / UNiDAYS", "https://www2.hm.com/en_ca/index.html"],
  ["hm.com", "email_signup", "Direct", "10% off + free shipping (H&M Member)", "https://www2.hm.com/en_ca/member/info.html"],
  ["hm.com", "birthday", "Direct", "25% off 1 item on your birthday", "https://www2.hm.com/en_ca/member/info.html"],
  ["uniqlo.com", "first_app", "Direct", "$10 off $75+ first app order", "https://www.uniqlo.com/ca/en/special-feature/app"],
  ["gapcanada.ca", "email_signup", "Direct", "20% off first order", "https://www.gapcanada.ca", "Stacks with select sale items"],
  ["oldnavy.gapcanada.ca", "email_signup", "Direct", "20–30% off welcome code", "https://oldnavy.gapcanada.ca"],
  ["bananarepublic.gapcanada.ca", "email_signup", "Direct", "15–20% off first order", "https://bananarepublic.gapcanada.ca"],
  ["levi.com", "student", "UNiDAYS", "15% off sitewide (SheerID / UNiDAYS)", "https://www.levi.com/CA/en_CA/features/student-discount"],
  ["levi.com", "email_signup", "Direct", "20% off first order + free shipping", "https://www.levi.com/CA/en_CA/"],
  ["roots.com", "email_signup", "Direct", "15% off first order", "https://www.roots.com/ca/en/homepage"],
  ["roots.com", "sms_signup", "Direct", "15% off via SMS signup", "https://www.roots.com/ca/en/homepage"],
  ["sportchek.ca", "email_signup", "Direct", "10% off first order", "https://www.sportchek.ca"],
  ["footlocker.ca", "student", "SPC", "10% off via SPC / Student Beans", "https://www.footlocker.ca"],
  ["jdsports.ca", "student", "UNiDAYS", "10% off via UNiDAYS", "https://jdsports.ca"],
  ["newbalance.ca", "student", "UNiDAYS", "15% off via UNiDAYS", "https://www.newbalance.ca/en_ca/student-discount.html"],
  ["ca.puma.com", "email_signup", "Direct", "20% off first order", "https://ca.puma.com"],
  ["ca.puma.com", "student", "UNiDAYS", "10–15% off via UNiDAYS", "https://ca.puma.com"],
  ["underarmour.ca", "student", "UNiDAYS", "15–20% off via UNiDAYS / ID.me", "https://www.underarmour.ca/en-ca/t/student-discount/"],
  ["underarmour.ca", "email_signup", "Direct", "15% off first order", "https://www.underarmour.ca"],
  ["columbiasportswear.ca", "email_signup", "Direct", "15% off first order", "https://www.columbiasportswear.ca"],
  ["thenorthface.com", "email_signup", "Direct", "10% off XPLR Pass welcome", "https://www.thenorthface.com/en-ca/xplrpass"],
  ["marks.com", "email_signup", "Direct", "$15 off $75+ email/SMS welcome", "https://www.marks.com"],
  ["simons.ca", "email_signup", "Direct", "10% off welcome offer", "https://www.simons.ca"],
  ["rw-co.com", "email_signup", "Direct", "15% off first order", "https://www.rw-co.com"],
  ["dynamiteclothing.com", "first_app", "Direct", "10% off first app order", "https://www.dynamiteclothing.com"],
  ["garageclothing.com", "student", "SPC", "10% off via SPC", "https://www.garageclothing.com"],
  ["ae.com", "student", "UNiDAYS", "20% off via UNiDAYS / SPC", "https://www.ae.com/ca/en"],
  ["hollisterco.com", "student", "UNiDAYS", "10% off via UNiDAYS", "https://www.hollisterco.com"],
  ["ca.shein.com", "student", "UNiDAYS", "15% off via UNiDAYS / Student Beans", "https://ca.shein.com"],
  ["asos.com", "student", "UNiDAYS", "10% off sitewide", "https://www.asos.com/us/discover/students/asos-on-campus/student-validation/"],
  ["crocs.ca", "email_signup", "Direct", "15% off Crocs Club signup", "https://www.crocs.ca"],
  ["crocs.ca", "student", "Student Beans", "25% off via Student Beans", "https://www.crocs.ca"],
  ["vans.ca", "email_signup", "Direct", "15% off Vans Family welcome", "https://www.vans.ca"],
  ["converse.ca", "student", "UNiDAYS", "10–15% off via UNiDAYS", "https://www.converse.ca"],
  ["converse.ca", "email_signup", "Direct", "15% off first order", "https://www.converse.ca"],
  ["skechers.ca", "email_signup", "Direct", "20% off Skechers Plus signup", "https://www.skechers.ca"],
  ["aldoshoes.com", "email_signup", "Direct", "15% off Aldo Crew signup", "https://www.aldoshoes.com/ca/en"],
  ["stevemadden.ca", "email_signup", "Direct", "20% off SM Pass signup", "https://www.stevemadden.ca"],
  ["littleburgundyshoes.com", "email_signup", "Direct", "10–15% off email signup", "https://www.littleburgundyshoes.com"],

  // === ELECTRONICS & SOFTWARE ===
  ["amazon.ca", "student", "Direct", "Free 6-mo Prime Student trial + 50% off", "https://www.amazon.ca/amazonprime?planOptimizationId=WLPStudentMonthlyEligiblePlans"],
  ["amazon.ca", "first_app", "Direct", "$15 off first Amazon.ca App order $50+", "https://www.amazon.ca"],
  ["amazon.ca", "membership_epp", "Prime", "Prime-exclusive Lightning Deals & free shipping", "https://www.amazon.ca/prime"],
  ["dell.com", "student", "Direct", "Extra 10% off Dell Education / UNiDAYS", "https://www.dell.com/en-ca/lp/students"],
  ["dell.com", "membership_epp", "EPP", "Up to 10% off via Dell Member Purchase", "https://www.dell.com/en-ca/lp/mpp"],
  ["lenovo.com", "student", "ID.me", "Extra 5–10% off Student & Teacher", "https://www.lenovo.com/ca/en/landingpage/students-and-teachers/"],
  ["lenovo.com", "membership_epp", "EPP", "Up to 15% off Lenovo EPP / Perkopolis", "https://www.lenovo.com/ca/en/"],
  ["hp.com", "student", "Direct", "Up to 35% off HP Education Store", "https://www.hp.com/ca-en/shop/offer.aspx?p=students"],
  ["bose.ca", "email_signup", "Direct", "10% off first order $199+", "https://www.bose.ca"],
  ["staples.ca", "email_signup", "Direct", "$15 off $75+ welcome coupon", "https://www.staples.ca"],
  ["notion.so", "student", "Direct", "100% Free Notion Plus with .edu/.ca school email", "https://www.notion.so/product/notion-for-education"],
  ["nordvpn.com", "student", "Student Beans", "Extra 15% off 2-Year Plan", "https://nordvpn.com/student-discount/"],

  // === HOME, BEAUTY & GROCERY ===
  ["walmart.ca", "first_app", "Direct", "$15–$20 off first grocery pickup/delivery", "https://www.walmart.ca/en/grocery"],
  ["homedepot.com", "email_signup", "Direct", "$5–$10 off $50+ email signup", "https://www.homedepot.com"],
  ["ikea.com", "birthday", "Direct", "$20 birthday coupon (IKEA Family)", "https://www.ikea.com/ca/en/ikea-family/"],
  ["wayfair.ca", "email_signup", "Direct", "10% off first order", "https://www.wayfair.ca"],
  ["sharkclean.ca", "email_signup", "Direct", "10% off first order", "https://www.sharkclean.ca"],
  ["sephora.com", "birthday", "Direct", "Free mini luxury birthday gift (Beauty Insider)", "https://www.sephora.com/ca/en/beauty/birthday-gift"],
  ["sephora.com", "sms_signup", "Direct", "10% off next order via SMS alerts", "https://www.sephora.com/ca/en/"],
  ["maccosmetics.ca", "email_signup", "Direct", "15% off MAC Lover welcome", "https://www.maccosmetics.ca"],
  ["well.ca", "email_signup", "Direct", "$10 off $40+ first order", "https://well.ca"],

  // === FOOD & DELIVERY ===
  ["ubereats.com", "first_app", "Direct", "$20 off first 2 app orders $25+", "https://www.ubereats.com"],
  ["doordash.com", "first_app", "Direct", "Up to 50% off first 2 orders + $0 delivery", "https://www.doordash.com"],
  ["skipthedishes.com", "first_app", "Direct", "$5–$10 off first Canadian app order", "https://www.skipthedishes.com"],
  ["popeyeschicken.ca", "student", "SPC", "Free regular side or drink with combo (SPC)", "https://www.spccard.ca"],
  ["popeyeschicken.ca", "first_app", "Direct", "App-exclusive 2-for-$12 sandwich combos", "https://www.popeyeschicken.ca"],
  ["dominos.ca", "student", "Direct", "40–50% off student pizza codes (e.g. UNI / 8700)", "https://www.dominos.ca"],
  ["hellofresh.ca", "student", "UNiDAYS", "Up to 60% off + free shipping (UNiDAYS / SPC)", "https://www.hellofresh.ca/pages/student-discount"],
  ["makegoodfood.ca", "email_signup", "Direct", "Up to $120 off first 4 boxes", "https://www.makegoodfood.ca"],

  // === TRAVEL & AUTO ===
  ["aircanada.com", "student", "Direct", "Student Flight Pass savings", "https://www.aircanada.com"],
  ["expedia.com", "first_app", "Direct", "10–12% off hotels in Expedia App", "https://www.expedia.ca/app"],
  ["booking.com", "membership_epp", "Direct", "10–20% automatic Genius Member discount", "https://www.booking.com/genius.html"],
  ["napacanada.com", "membership_epp", "CAA/AAA", "10% off auto parts with CAA card", "https://www.napacanada.com/en/caa"],
  ["autozone.com", "email_signup", "Direct", "20% off ship-to-home $100+ email code", "https://www.autozone.com"],
];

export const SEED_STORE_PERKS: SeedPerkDefinition[] = RAW_PERKS.map(
  ([domain, perkType, provider, discountSummary, claimUrl, stackableNote]) => ({
    domain: domain.toLowerCase(),
    perkType,
    provider,
    discountSummary,
    claimUrl,
    stackableNote: stackableNote ?? null,
  })
);
