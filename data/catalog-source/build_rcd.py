"""Residual-current catalog 25A–630A: RCCBs, RCD add-on blocks for MCBs,
MCCBs with residual-current modules (main switches), external relays + toroids.
Same conventions as build.py: verified/source/note on every row.
"""
import csv
import json
from pathlib import Path

OUT = Path(__file__).resolve().parent
MOD = 17.5

S = {
    "abb_f200_list": "https://www.farnell.com/datasheets/1898775.pdf",
    "abb_f200_range": "https://sahkonumerot.fi/3259403/doc/brochure/",
    "abb_f200_dims": "https://uk.rs-online.com/web/p/rccbs/1769632",
    "abb_f204_125": "https://uk.rs-online.com/web/p/rccbs/1775062",
    "abb_fh200": "https://Thietbicodien.com.vn/upload/images/Catalogue-ABB-FH-200-Series.pdf",
    "abb_typeF": "https://library.e.abb.com/public/25f7108d2ff2713ec1257dd300603c50/2CSC423012B0201.pdf",
    "se_iid_list": "https://eshop.se.com/kw/all-products/low-voltage-products/circuit-breakers/residual-current-circuit-breaker-rccb.html",
    "se_iid_2p": "https://za.rs-online.com/web/p/rccbs/7763682",
    "se_iid_4p80": "https://uk.rs-online.com/web/p/rccbs/7763720",
    "hager_table": "https://luckinslive.com/data/876a921d-e3de-4457-8eba-d287abcf7f4c/d3b43ecb-f077-4e39-b332-3b71a73c324a.PDF",
    "hager_cda225": "https://hager.com/intl-en/catalogue/information/cd225j-rccb-2p-25a-30ma-a",
    "hager_cda463": "https://hager.com/uk/products/h/cda240u-rccb-2p-40a-30ma-a",
    "hager_addon": "https://www.acomee.com.mx/catalogos/catalogosh/HAGER%20PROTECTION%20DEVICES.pdf",
    "chint_nl1": "https://www.sntelec.com/product/chint-nl1-63-type-a-rccb-1pn-3pn-25a-40a-63a-30ma-100ma-300ma-6ka-10ka-chnt-english-version-ce-and-ukca-certified-type-a-rcd",
    "chint_nxl": "https://discover.chintglobal.com/view/862242643/28-29/",
    "se_vigi_faq": "https://www.se.com/sa/en/faqs/FA229927/",
    "se_vigipact_100": "https://docs.rs-online.com/4348/A700000012307802.pdf",
    "se_vigipact_630": "https://lemu.dk/en/catalog/products/earth-leakage-vigipact-add-on-protection-module-compact-nsx-400630-200-vac-to-440-vac-30-ma-to-30-a-4-poles/3322737197",
    "se_vigi_mb_dims": "https://plc-direct.com/products/lv432455",
    "abb_xt_rc": "https://storage.electrika.com/flips/1010-tmax-mccb-15/files/assets/basic-html/page-9.html",
    "abb_rcsel_xt4": "https://sacchi.it/static/pim/hlr-system/ABB/MD22_BMECAT_20240410/EL1SDA067131R1.PDF",
    "abb_rcsel_xt3": "https://uk.rs-online.com/web/p/circuit-breaker-accessories/2320242",
    "abb_rcinst_xt1": "https://sacchi.it/static/pim/hlr-system/ABB/MD22_BMECAT_20240410/EL1SDA067122R1.pdf",
    "chint_nm8nl": "https://baa.vn/document/nm8nl-series-chint-bo-ngat-mach-7765-catalog.pdf",
    "chint_nm8l_500": "https://okmarts.com/chint-circuit-breaker-nm8l-250s-3.html",
    "hager_x160_rcd": "https://hoangphuong.com.vn/userdata2/6725/wp-content/uploads/2020/06/mccb-hager-h3.pdf",
    "hager_hbt160": "https://www.omnical.co/products/hager/hbt160h/4128069",
    "hager_hbt160_delay": "https://hager.com/intl-en/products/information/hbt160h-rcd-add-on-p250-4p-160a-idn-adj",
    "hager_hbw400": "https://hager.com/intl-en/catalogue/information/hbw400h-rcd-add-on-p630-4p-400a-idn-adj",
    "hager_hba_hbb": "https://hager.com/in/catalogue/products/hht160lr-mccb-h3-p250-lsig-3x160a-25ka",
    "hager_hba160_3p": "https://hager.com/uk/products/h/hht161jr-mccb-h3-p250-lsi-4x160a-25ka",
    "se_rh99": "https://shop.tecogrp.com/?p=172862",
    "se_vigirex_din": "https://clipsal.com/faq/fa269701",
    "hager_relays": "https://hager.com/au/products/main-switchgear/earth-leakage-relays-and-toroids",
}


def rccb(brand, series, poles, rating, ma, rcd_type, sku=None, modules=None, verified=False, source=None, note="",
         delayed=False, inc_ka=None):
    return dict(
        id=f"{brand}|{series}|{poles}P|{rating}A|{ma}mA|{rcd_type}{'|S' if delayed else ''}".replace(" ", "_"),
        category="RCCB", category_he="ממסר פחת (מודולרי)", brand=brand, series=series, sku=sku,
        sku_verified=bool(sku) and verified, poles=poles, rating_a=rating, idn_ma=ma, rcd_type=rcd_type,
        time_delayed=delayed, inc_ka=inc_ka, modules=modules,
        width_mm=round(modules * MOD, 1) if modules else None,
        price_ils=None, supplier_id=None, sponsored=False, verified=verified, source=source, note=note,
    )


def rccb_items():
    R = []
    # ABB F200 — pattern F20{p}{type}-{In}/{Idn in A}, verified from catalog list
    f200_2p, f200_4p = [25, 40, 63, 80, 100], [25, 40, 63, 80, 100, 125]
    for p, rs in [(2, f200_2p), (4, f200_4p)]:
        for a in rs:
            for ma in [30, 100, 300, 500]:
                for t in ["AC", "A"]:
                    sku = f"F20{p}{t}-{a}/{ma/1000:g}"
                    R.append(rccb("ABB", "F200", p, a, ma, t, sku=sku, modules=2 if p == 2 else 4,
                                  verified=(t == "AC" and ma in (30, 100, 300)), source=S["abb_f200_list"],
                                  note="125A רק 4P. רוחב 2P=35 מ\"מ. Type A ו-500mA קיימים בסדרה — לאמת מק\"ט מדויק."))
    for p in [2, 4]:
        for a in [25, 40, 63]:
            for ma in [30, 100, 300]:
                R.append(rccb("ABB", "FH200", p, a, ma, "AC", sku=f"FH20{p} AC-{a}/{ma/1000:g}",
                              modules=2 if p == 2 else 4, verified=True, source=S["abb_fh200"],
                              note="סדרה כלכלית."))
    for p in [2, 4]:
        for a in [25, 40, 63]:
            R.append(rccb("ABB", "F200 Type F", p, a, 30, "F", modules=2 if p == 2 else 4, verified=True,
                          source=S["abb_typeF"], note="Type F למזגנים/משאבות עם ממיר תדר. מק\"ט לאמת."))
    # Schneider Acti9 iID — no simple SKU pattern
    for p in [2, 4]:
        for a in [25, 40, 63, 80, 100]:
            for ma in [30, 100, 300, 500]:
                for t in ["AC", "A", "A-SI"]:
                    R.append(rccb("Schneider", "Acti9 iID", p, a, ma, t, modules=2 if p == 2 else 4,
                                  verified=False, source=S["se_iid_list"],
                                  note="זרמים 25–100A וסוגים AC/A/A-SI/B-SI קיימים; רוחב 2P=36, 4P=72 מ\"מ. לא כל שילוב קיים — לסנן מול מחירון."))
    # Hager — exact SKUs from the Hager range table
    hager = {
        # (poles, rating): {ma: sku}
        (2, 25): {30: "CDA225U", 100: "CEA225U", 300: "CFA225U"},
        (2, 40): {30: "CDA240U", 100: "CEA240U", 300: "CFA240U"},
        (2, 63): {30: "CDA263U", 100: "CEA263U", 300: "CFA263U"},
        (4, 25): {30: "CDA425U", 300: "CF425J"},
        (4, 40): {30: "CDA440U", 100: "CE440J", 300: "CF440J"},
        (4, 63): {30: "CDA463U", 100: "CE463J", 300: "CF463J"},
        (2, 80): {30: "CDA580U", 100: "CEA580U"},
        (4, 80): {30: "CDA680U", 100: "CEA680U", 300: "CFA680U"},
        (2, 100): {30: "CDA584U", 100: "CEA584U", 300: "CFA584U"},
        (4, 100): {30: "CDA684U", 100: "CEA684U", 300: "CFA684U"},
        (4, 125): {30: "CDA690", 300: "CFA690"},
    }
    for (p, a), d in hager.items():
        for ma, sku in d.items():
            R.append(rccb("Hager", "CDA/CEA/CFA", p, a, ma, "A", sku=sku, modules=2 if p == 2 else 4,
                          verified=True, source=S["hager_table"], inc_ka=6 if a <= 63 else None,
                          note="מק\"טים מגרסת UK (סיומת U/J); בישראל הסיומת עשויה להיות שונה. 80–125A: 2P הוא 1P+N, 4P הוא 3P+N."))
    for p, a, ma, sku in [(2, 100, 100, "CNA584U"), (4, 100, 100, "CNA684U"), (2, 100, 300, "CPA584U"), (4, 100, 300, "CPA684U")]:
        R.append(rccb("Hager", "CNA/CPA (S)", p, a, ma, "A", sku=sku, modules=2 if p == 2 else 4, verified=True,
                      source=S["hager_table"], delayed=True, note="סלקטיבי (השהיה) — לפחת ראשי מעל פחתים משניים."))
    # Chint NL1-63 — SKU pattern verified from distributor list
    for p in [2, 4]:
        for a in [25, 40, 63]:
            for ma in [30, 100, 300]:
                for t in ["AC", "A"]:
                    R.append(rccb("Chint", "NL1-63", p, a, ma, t, sku=f"NL1-63-{p}{a}/{ma}-{t}" if t == "A" else None,
                                  modules=2 if p == 2 else 4, verified=(t == "A"), source=S["chint_nl1"], inc_ka=6,
                                  note="6kA. קיימת גם גרסת 10kA (מק\"ט NL1-2-…-A10). מקור: מפיץ."))
    for p in [2, 4]:
        for a in [25, 40, 63, 80, 100]:
            R.append(rccb("Chint", "NXL-63", p, a, 30, "A", modules=2 if p == 2 else 4, verified=False,
                          source=S["chint_nxl"], note="זרמים 25–100A לפי קטלוג Chint; רגישויות וסוגים לאמת."))
    return R


def addon_items():
    A = []
    for p, mods, sens in [(2, 2, [(30, "BD264", False), (100, "BE264", False), (300, "BF264", False),
                                  (100, "BN264", True), (300, "BP264", True)]),
                          (4, 3, [(30, "BD464", False), (100, "BE464", False), (300, "BF464", False),
                                  (100, "BN464", True)])]:
        for ma, sku, d in sens:
            A.append(dict(
                id=f"Hager|RCD_add-on|{sku}", category="RCD_ADDON", category_he="בלוק פחת למא\"ז",
                brand="Hager", series="RCD add-on for NBN/NCN/NDN", sku=sku, sku_verified=True, poles=p,
                rating_a=63, idn_ma=ma, rcd_type="AC/A — לאמת", time_delayed=d, modules=mods,
                width_mm=mods * MOD, compatible_with="Hager NBN/NCN/NDN 10kA", price_ils=None,
                verified=True, source=S["hager_addon"], note="מתחבר למא\"ז ויוצר RCBO."))
    A.append(dict(id="ABB|DDA202_F", category="RCD_ADDON", category_he="בלוק פחת למא\"ז", brand="ABB",
                  series="DDA202 Type F", sku=None, sku_verified=False, poles=2, rating_a="40/63", idn_ma=30,
                  rcd_type="F", time_delayed=False, modules=None, width_mm=None, compatible_with="ABB S202",
                  price_ils=None, verified=True, source=S["abb_typeF"], note="רוחב ומק\"ט לאמת."))
    return A


def main_rcd_items():
    """MCCB + residual-current module = main switch with integral earth-leakage protection."""
    M = []

    def add(brand, series, module, frames, rating_a, poles, idn, delays, rcd_type, sku=None, dims=None,
            verified=False, source=None, note=""):
        M.append(dict(
            id=f"{brand}|{series}|{module}|{rating_a}|{sku or ''}".replace(" ", "_"),
            category="MCCB_RCD", category_he="מפסק ראשי משולב פחת", brand=brand, breaker_series=series,
            rcd_module=module, frame_a=frames, rating_a=rating_a, poles=poles, idn_settings_ma=idn,
            delay_settings_ms=delays, rcd_type=rcd_type, sku=sku, dims_mm_whd=dims, price_ils=None,
            verified=verified, source=source, note=note))

    # Schneider
    add("Schneider", "ComPacT NSX100–250", "Vigi ME", [100, 160, 250], "16–250", [3, 4], [300], [0], "A",
        verified=True, source=S["se_vigi_faq"], note="רגישות קבועה (לא מתכוונן).")
    add("Schneider", "ComPacT NSX100–250", "Vigi MH / VigiPacT", [100, 160, 250], "16–250", [3, 4],
        [30, 100, 300, 500, 1000, 3000, 10000, 30000], [0, 60, 150, 310], "A (≤3A) / AC (10–30A)",
        sku="LV429491 (NSX100/160 4P)", verified=True, source=S["se_vigipact_100"],
        note="VigiPacT החדש: 30mA–30A. MH הישן: 0.03–10A.")
    add("Schneider", "ComPacT NSX400–630", "Vigi MB / VigiPacT", [400, 630], "250–630", [3, 4],
        [30, 300, 1000, 3000, 10000, 30000], [0, 60, 150, 310], "A",
        sku="LV432455 (MB 3P)", dims=[140, 355, 110], verified=True, source=S["se_vigi_mb_dims"],
        note="MB הישן: 300mA–30A. VigiPacT החדש מתחיל מ-30mA. מידות = מפסק+מודול.")
    # ABB
    add("ABB", "Tmax XT1", "RC Inst", [160], "16–160", [3, 4], None, [0], "A/AC — לאמת",
        sku="1SDA067122R1 (RC Inst HV XT1 3P)", verified=True, source=S["abb_rcinst_xt1"],
        note="RC Inst = מיידי. ערכי רגישות לאמת מהקטלוג.")
    add("ABB", "Tmax XT3", "RC Inst / RC Sel / RC B Type", [250], "63–250", [3, 4], None, None, "A / B",
        sku="1SDA067130R1 (RC Sel XT3 4P)", verified=True, source=S["abb_rcsel_xt3"], note="ערכי רגישות והשהיה לאמת.")
    add("ABB", "Tmax XT2", "RC Sel", [160], "עד 160", [4], None, None, "A",
        verified=True, source=S["abb_xt_rc"], note="RC Sel = סלקטיבי עם השהיה מתכווננת.")
    add("ABB", "Tmax XT4", "RC Sel", [250], "עד 250", [4], None, None, "A",
        sku="1SDA067131R1 (RC Sel XT4 4P)", verified=True, source=S["abb_rcsel_xt4"], note="ערכי רגישות לאמת.")
    add("ABB", "Tmax T5", "RC Sel", [400, 630], "320–630", [4], None, None, "A",
        verified=True, source=S["abb_xt_rc"], note="ל-T5 קיים RC Sel; מעל זה — RCQ חיצוני (ראה ממסרים).")
    # Chint
    for f, r in [(125, "16–125"), (250, "32–250"), (400, "250–400"), (630, "400–500 (TM)")]:
        add("Chint", f"NM8NL-{f}", "מובנה (RCD1)", [f], r, [3, 4], [30, 100, 300, 1000], None, "AC (ברירת מחדל) / A",
            verified=True, source=S["chint_nm8nl"],
            note="RCD1: 0.03-0.1-0.3-1A מתכוונן. ב-125/250 גם RCD2: 0.05-0.2-0.5-2A. בגרסה תרמו-מגנטית מקסימום 500A.")
    # Hager
    add("Hager", "h3 x160", "פחת קבוע", [160], "16–160", [4], [300], None, "A (חסינות מוגברת)",
        verified=True, source=S["hager_x160_rcd"], note="גרסה קבועה 300mA.")
    add("Hager", "h3 x160", "HBA160H / HBA161H", [160], "160", [3, 4], None, "מתכוונן", "A",
        sku="HBA160H (3P), HBA161H (4P)", verified=True, source=S["hager_hba160_3p"],
        note="בלוק פחת אלקטרוני, רגישות והשהיה מתכווננות — ערכים לאמת.")
    add("Hager", "h3 x250", "HBB161H / HBB251H", [160, 250], "160 / 250", [4], None, "מתכוונן", "A",
        sku="HBB161H (160A), HBB251H (250A)", verified=True, source=S["hager_hba_hbb"], note="ערכי רגישות לאמת.")
    add("Hager", "h3+ P250", "HBT160H", [160], "160", [4], [30, 100, 300, 500, 1000, 3000, 6000],
        [0, 60, 150, 300, 500, 1000], "A", sku="HBT160H", verified=True, source=S["hager_hbt160"],
        note="30mA–6A מתכוונן. רשימת ערכי ביניים ברגישות — לאמת; ההשהיות מאומתות.")
    add("Hager", "h3+ P630", "HBW400H", [400], "400", [4], [100, 300, 500, 1000, 3000, 10000], None, "A",
        sku="HBW400H", verified=True, source=S["hager_hbw400"], note="ל-630A — לבדוק דגם מקביל (HBW630H?) מול היבואן.")
    return M


def relay_items():
    return [
        dict(id="Schneider|Vigirex_RH99", category="EL_RELAY", category_he="ממסר פחת חיצוני + טבעת",
             brand="Schneider", series="Vigirex / VigiPacT RH99", sku="RH99P (פנל) / RH99M (DIN)",
             idn_settings_ma=[30, "…", 30000], idn_steps=9, delay="מיידי עד 4.5 שנ' (9 מצבים)", rcd_type="A",
             supply="220–240VAC (ועוד)", verified=True, source=S["se_rh99"],
             note="דורש טבעת (toroid) תואמת + סליל ניתוק (MX/MN) במפסק. מתאים לכל מפסק ראשי עד 630A ומעלה."),
        dict(id="Schneider|Vigirex_DIN", category="EL_RELAY", category_he="ממסר פחת חיצוני + טבעת",
             brand="Schneider", series="Vigirex DIN", sku="56173 / 56174 / 56175",
             idn_settings_ma=[30, "…", 30000], idn_steps=None, delay="מיידי עד 4.5 שנ'", rcd_type="A",
             supply="220–240 / 380–415 / 440–525VAC", verified=True, source=S["se_vigirex_din"],
             note="מק\"ט לפי מתח הזנה."),
        dict(id="Schneider|Vigirex_RH10_RH21", category="EL_RELAY", category_he="ממסר פחת חיצוני + טבעת",
             brand="Schneider", series="Vigirex RH10 / RH21", sku=None, idn_settings_ma=None, idn_steps=None,
             delay="RH10 מיידי; RH21 לאמת", rcd_type="A", supply=None, verified=False, source=S["se_vigirex_din"],
             note="RH10 = רגישות קבועה (30mA/300mA וכו'). ערכים לאמת."),
        dict(id="Hager|EL_relays", category="EL_RELAY", category_he="ממסר פחת חיצוני + טבעת",
             brand="Hager", series="Earth leakage relays + toroids", sku=None, idn_settings_ma=None, idn_steps=None,
             delay="מתכוונן (בחלק מהדגמים)", rcd_type=None, supply=None, verified=False, source=S["hager_relays"],
             note="קיים בסדרה; מפרט מלא לא נמצא."),
    ]


def write(name, rows):
    (OUT / f"{name}.json").write_text(json.dumps(rows, ensure_ascii=False, indent=1), encoding="utf-8")
    keys = list(dict.fromkeys(k for r in rows for k in r))
    with open(OUT / f"{name}.csv", "w", newline="", encoding="utf-8-sig") as fh:
        w = csv.DictWriter(fh, fieldnames=keys)
        w.writeheader()
        for r in rows:
            w.writerow({k: (json.dumps(v, ensure_ascii=False) if isinstance(v, (list, dict)) else v) for k, v in r.items()})


if __name__ == "__main__":
    sets = {"rccb": rccb_items(), "rcd_addon": addon_items(), "main_rcd": main_rcd_items(), "el_relays": relay_items()}
    for n, rows in sets.items():
        ids = [r["id"] for r in rows]
        assert len(ids) == len(set(ids)), f"duplicate ids in {n}"
        write(n, rows)
        print(f"{n}: {len(rows)} rows, verified {sum(1 for r in rows if r['verified'])}")
    (OUT / "sources_rcd.json").write_text(json.dumps(S, ensure_ascii=False, indent=1), encoding="utf-8")
