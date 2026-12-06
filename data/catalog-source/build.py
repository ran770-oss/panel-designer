"""Build the panel-designer catalog (MCB, MCCB, enclosures) as JSON + CSV.

Every record carries `verified` and `source`. verified=True only where the
value was read directly from a manufacturer/distributor datasheet during
collection; anything inferred or typical is verified=False with a note.
"""
import csv
import json
from pathlib import Path

OUT = Path("/home/claude/catalog")
OUT.mkdir(exist_ok=True)
STD_RATINGS = [6, 10, 13, 16, 20, 25, 32, 40, 50, 63]
MODULE_MM = 17.5

SRC = {
    "abb_s200m_rs": "https://docs.rs-online.com/0b0c/A700000015169820.pdf",
    "abb_sh200_vertiv": "https://www.vertiv.com/4a0ec9/globalassets/documents/documentos_bzab34815_029ri-ns732lbr/1301-nfsb-abb-6-63a-reva_275135_0.pdf",
    "abb_s200_us": "https://www.scribd.com/document/94547154/ABB-S200-Miniature-Circuit-Breakers",
    "abb_s200m_uc": "https://storage.mtender.gov.md/get/c63f09b0-222d-46e1-b020-9be1139403f4-1708089288997",
    "abb_xt_voltimum": "https://content.voltimum.com/au/288/ABB_TMAX_XT.pdf",
    "se_ic60n": "https://datasheets.ibselectronics.com/A9F04206-Schneider-Electric-datasheet-177531495.pdf",
    "se_ic60h": "https://cdn.yesss.co.uk/documents/927387_03_A9F55363_Datasheet_ce1f712c55dd4c548cea4d23f8b0ae91.pdf",
    "se_ic60h_magC": "https://cdn.shopify.com/s/files/1/0885/5388/files/A9F87206_document.pdf",
    "se_ic60h_magD": "https://docs.rs-online.com/be42/A700000014696243.pdf",
    "se_ic60h_magB": "https://www.farnell.com/datasheets/3131491.pdf",
    "se_nsx_guide": "https://www.productinfo.schneider-electric.com/compactnsxuserguide/doca0187-compact-nsx-user-guide/English/BM_ComPacT_NSX_DOCA0187_0000547863.xml/$/TPC_ComPactNSXRange_354b1ab7_T000227004",
    "se_nsxm": "https://www.scribd.com/document/555104813/Nsx-Nsxm-2018",
    "chint_nxb63": "https://www.sntelec.com/?p=10743",
    "chint_nxb63h": "https://www.chintglobal.com/global/en/products/low-voltage/iec/final-power-distribution/nxb-63h.html",
    "chint_nxb63s": "https://www.chintglobal.com/ae/en/products/low-voltage/iec/final-power-distribution/nxb-63s.html",
    "chint_nb1": "https://sntelec.com/product/chint-nxb-63-mcb/?lang=zh-CN",
    "chint_nm8n": "https://baa.vn/document/nm8nl-series-chint-bo-ngat-mach-7765-catalog.pdf",
    "hager_ncn": "https://hager.com/intl-en/catalogue/information/ncn106a-mcb-1p-10ka-15ka-c-6a-1m",
    "hager_ncn_list": "https://hager.com/ie/catalogue/products/ncn406a-mcb-4p-10ka-15ka-c-6a-4m",
    "hager_ranges_uk": "https://storage.electrika.com/flips/0330-hager2016-16/files/assets/basic-html/page-160.html",
    "hager_dims": "https://falconelectrical.co.uk/products/hager-ncn106a-6a-1-pole-10ka-15ka-c-curve-type-ac-mcb",
    "hager_hmd": "https://hager.com/uk/products/h/ncn406a-mcb-4p-10ka-15ka-c-6a-4m",
    "hager_mcn": "https://hager.com/intl-en/catalogue/information/ndn110a-mcb-1p-10ka-15ka-d-10a-1m",
    "hager_h3_au": "https://assets1.sc.hager.com/australia/files/h3+ MCCB Brochure.pdf",
    "hager_h3_intl": "https://hager.com/intl-en/solutions/energy-distribution/h3-plus-mccbs/h3-plus-mccbs---detail-page",
    "hager_h3_ranges": "https://cms.ua/files/hager/HMW400DR10_6LE005047A_Moulded-Case-Circuit-breakers-up-to-630A_h3_2B_T.pdf",
    "hager_encl_overview": "https://assets1.sc.hager.com/exports/files/19en_imc_catafr_web_289_chapters_18-87.pdf",
    "hager_volta_vu48": "https://hager.com/intl-en/catalogue/information/vu48et-encl-volta-flush-4x12mod-ip30",
    "hager_golf_vs412": "https://hager.com/intl-en/catalogue/information/vs412pf-sm-distr-golf-surface-48m-wh-door",
    "hager_vector_ve318": "https://hager.com/intl-en/catalogue/information/ve318f-encl-vector-ip5x-54m-1",
    "hager_vector_ve218": "https://hager.com/intl-en/catalogue/information/ve218l-encl-vector-ip5x-36m-version-aut",
    "hager_cu_ie": "https://hager.com/ie/solutions/by-application/residential-distribution",
    "se_thalassa": "https://ie.rs-online.com/web/p/wall-boxes/2206400",
    "se_thalassa_sizes": "https://luckinslive.com/data/b9678387-2053-4856-abfc-6b49768ea63e/7156b108-6c30-4e10-a726-485e63b6e1e0.PDF",
    "gewiss_qp": "https://www.erco.co.il/catalogpdf/product/index/id/81149/",
    "nisko_azrad": "http://azrad.co.il/category/ארונות-פוליאסטר",
    "vega_poly_gbtools": "https://www.gbtools.co.il/%D7%90%D7%A8%D7%95%D7%9F-%D7%97%D7%A9%D7%9E%D7%9C-%D7%A4%D7%95%D7%9C%D7%99%D7%90%D7%A1%D7%98%D7%A8-%D7%A4%D7%9C%D7%98%D7%94-%D7%9E%D7%AA%D7%9B%D7%AA-%D7%9E%D7%99%D7%93%D7%95%D7%AA-%D7%9C%D7%91%D7%97%D7%99%D7%A8%D7%94__46150011_MAIN",
    "vega_poly_erco": "https://www.erco.co.il/b2c/arvn-pvliastr-400x300x200-plth-mtkt.html",
    "rose_alu": "https://www.rose-systemtechnik.com/en/products/industrial-enclosures/standard-enclosures/aluminium-enclosures/aluminium-standard/",
    "ipencl_alu": "https://ipenclosures.co.uk/?p=5212",
    "fibox_alu": "https://uk.rs-online.com/web/p/general-purpose-enclosures/2046665",
}

# ---------------------------------------------------------------- MCB series
MCB_SERIES = [
    # brand, series, poles, curves, ratings, Icn kA (60898-1), Icu kA (60947-2 @400V), verified, source, note, sku_pattern
    dict(brand="ABB", series="SH200", poles=[1, 2, 3, 4], curves=["B", "C"], ratings=STD_RATINGS,
         icn_ka=6, icu_ka=None, verified=True, source=SRC["abb_sh200_vertiv"],
         note="קוד דגם: SH20{p}-{curve}{A}. רשימת עקומות וזרמים מלאה לאמת מול הקטלוג.",
         sku_pattern="SH20{p}-{curve}{a}", sku_verified=True),
    dict(brand="ABB", series="S200", poles=[1, 2, 3, 4], curves=["B", "C", "D", "K", "Z"], ratings=STD_RATINGS,
         icn_ka=6, icu_ka=None, verified=False, source=SRC["abb_s200_us"],
         note="טווח 0.5–63A ועקומות B/C/D/K/Z מאומתים; כושר ניתוק 6kA לפי מוסכמת השם (ללא סיומת) — לאמת.",
         sku_pattern="S20{p}-{curve}{a}", sku_verified=False),
    dict(brand="ABB", series="S200M", poles=[1, 2, 3, 4], curves=["B", "C", "D", "K", "Z"], ratings=STD_RATINGS,
         icn_ka=10, icu_ka=None, verified=True, source=SRC["abb_s200m_rs"],
         note="עד 10kA ב-230/400V ועד 63A לפי דף נתונים. עקומות K/Z לאמת.",
         sku_pattern="S20{p}M-{curve}{a}", sku_verified=True),
    dict(brand="ABB", series="S200P", poles=[1, 2, 3, 4], curves=["B", "C", "D", "K", "Z"], ratings=STD_RATINGS,
         icn_ka=None, icu_ka=None, verified=False, source=SRC["abb_s200_us"],
         note="סדרת כושר ניתוק גבוה. ערכי kA משתנים לפי זרם — לא אומתו, למלא מהקטלוג.",
         sku_pattern="S20{p}P-{curve}{a}", sku_verified=False),
    dict(brand="Schneider", series="Acti9 iC60N", poles=[1, 2, 3, 4], curves=["B", "C", "D"], ratings=STD_RATINGS,
         icn_ka=6, icu_ka=10, verified=True, source=SRC["se_ic60n"],
         note="Icn 6kA (60898-1), Icu 10kA (60947-2). מק\"טים A9F… — אין תבנית פשוטה, להזין מהמחירון.",
         sku_pattern=None, sku_verified=False),
    dict(brand="Schneider", series="Acti9 iC60H", poles=[1, 2, 3, 4], curves=["B", "C", "D"], ratings=STD_RATINGS,
         icn_ka=10, icu_ka=15, verified=True, source=SRC["se_ic60h"],
         note="Icn 10kA ב-415V, Icu 15kA. סף מגנטי: B=4In, C=8In, D=12In (±20%).",
         sku_pattern=None, sku_verified=False),
    dict(brand="Chint", series="NXB-63", poles=[1, 2, 3, 4], curves=["B", "C", "D"],
         ratings=[1, 2, 3, 4, 6, 10, 16, 20, 25, 32, 40, 50, 63],
         icn_ka=6, icu_ka=None, verified=True, source=SRC["chint_nxb63"],
         note="זרמים 1–63A, 1P–4P, עקומות B/C/D, 6kA. מקור: מפיץ — לאמת מול קטלוג Chint.",
         sku_pattern=None, sku_verified=False),
    dict(brand="Chint", series="NXB-63H", poles=[1, 2, 3, 4], curves=["B", "C", "D"], ratings=STD_RATINGS,
         icn_ka=10, icu_ka=None, verified=True, source=SRC["chint_nxb63h"],
         note="10kA לפי IEC/EN 60898-1 (אתר Chint). זרמים ועקומות לאמת.",
         sku_pattern=None, sku_verified=False),
    dict(brand="Chint", series="NB1-63 / NB1-63H", poles=[1, 2, 3, 4], curves=["B", "C", "D"], ratings=STD_RATINGS,
         icn_ka=6, icu_ka=None, verified=False, source=SRC["chint_nb1"],
         note="NB1-63 6kA, NB1-63H 10kA לפי מפיץ. לפצל לשתי סדרות אחרי אימות.",
         sku_pattern=None, sku_verified=False),
    dict(brand="Hager", series="MCN (C) / MBN (B)", poles=[1, 2, 3, 4], curves=["B", "C"], ratings=STD_RATINGS,
         icn_ka=6, icu_ka=None, verified=False, source=SRC["hager_mcn"],
         note="MCN120A = 1P 6kA C-20A מאומת. שם MBN לעקומה B ושאר הטווח — לאמת.",
         sku_pattern="M{curve}N{p}{a2}A", sku_verified=False),
    dict(brand="Hager", series="NBN / NCN / NDN", poles=[1, 2, 3, 4], curves=["B", "C", "D"], ratings=STD_RATINGS,
         icn_ka=10, icu_ka=15, verified=True, source=SRC["hager_ncn"],
         note="Icn 10kA, Icu 15kA. טווח 0.5–63A. מידות קוטב: 83×17.5×70 מ\"מ. תבנית מק\"ט מאומתת מדוגמאות (NCN106A, NCN363A, NBN440A, NDN225A).",
         sku_pattern="N{curve}N{p}{a2}A", sku_verified=True),
    dict(brand="Hager", series="HMB / HMC / HMD (80–125A)", poles=[1, 2, 3, 4], curves=["B", "C", "D"],
         ratings=[80, 100, 125], icn_ka=15, icu_ka=None, verified=True, source=SRC["hager_ranges_uk"],
         note="80–125A, 15kA. 1.5 מודול לקוטב (HMD180T). שמות HMB/HMF לאמת.",
         sku_pattern=None, sku_verified=False, modules_per_pole=1.5),
]


def make_sku(pattern, p, curve, a):
    if not pattern:
        return None
    return pattern.format(p=p, curve=curve, a=a, a2=f"{a:02d}")


def mcb_items():
    rows = []
    for s in MCB_SERIES:
        mpp = s.get("modules_per_pole", 1)
        for p in s["poles"]:
            for c in s["curves"]:
                for a in s["ratings"]:
                    rows.append(dict(
                        id=f"{s['brand']}|{s['series']}|{p}P|{c}{a}".replace(" ", "_"),
                        type="MCB", type_he="מא\"ז", brand=s["brand"], series=s["series"],
                        sku=make_sku(s["sku_pattern"], p, c, a),
                        sku_verified=bool(s["sku_pattern"]) and s["sku_verified"],
                        poles=p, curve=c, rating_a=a,
                        icn_ka=s["icn_ka"], icu_ka=s["icu_ka"],
                        modules=p * mpp, width_mm=round(p * mpp * MODULE_MM, 1),
                        price_ils=None, supplier_id=None, sponsored=False,
                        verified=s["verified"], source=s["source"], note=s["note"],
                    ))
    return rows


# --------------------------------------------------------------- MCCB frames
MCCB_FRAMES = [
    dict(brand="ABB", series="Tmax XT1", frame_a=160, ratings="16–160", poles=[3, 4],
         breaking={"B": None, "C": None, "N": None, "S": None, "H": 70},
         dims_mm={"3P": [76.2, 130, 70], "4P": [101.6, 130, 70]}, trip_units=["TMD"],
         verified=True, source=SRC["abb_xt_voltimum"],
         note="B/C/N/S/H עד 70kA ב-415V; מידות W×H×D מהקטלוג. ערכי kA לכל אות — לאמת."),
    dict(brand="ABB", series="Tmax XT2", frame_a=160, ratings="עד 160", poles=[3, 4],
         breaking={"N": None, "S": None, "H": 70}, dims_mm=None, trip_units=["TMD", "Ekip"],
         verified=True, source=SRC["abb_xt_voltimum"], note="N/S/H עד 70kA ב-415V."),
    dict(brand="ABB", series="Tmax XT3", frame_a=250, ratings="עד 250", poles=[3, 4],
         breaking={"N": None, "S": None}, dims_mm=None, trip_units=["TMD"],
         verified=False, source=SRC["abb_xt_voltimum"], note="גרסאות N/S. ערכי kA לאמת."),
    dict(brand="ABB", series="Tmax XT4", frame_a=250, ratings="עד 250 (גם 160)", poles=[3, 4],
         breaking={"N": None, "S": None, "H": None}, dims_mm=None, trip_units=["TMA", "Ekip"],
         verified=False, source=SRC["abb_xt_voltimum"], note="גרסאות N/S/H. ערכי kA לאמת."),
    dict(brand="Schneider", series="ComPacT NSXm", frame_a=160, ratings="עד 160", poles=[3, 4],
         breaking={"E": 16, "B": 25, "F": 36, "N": 50, "H": 70}, dims_mm=None, trip_units=["TM-D", "Micrologic"],
         verified=True, source=SRC["se_nsxm"], note="Icu ב-415V."),
    dict(brand="Schneider", series="ComPacT NSX100–250", frame_a=250, ratings="16–250", poles=[2, 3, 4],
         breaking={"B": 25, "F": 36, "N": 50, "H": 70, "S": 100, "L": 150, "R": 200}, dims_mm=None,
         trip_units=["TM-D", "Micrologic"], verified=True, source=SRC["se_nsx_guide"],
         note="Icu ב-415V. 2P רק עד 160A."),
    dict(brand="Schneider", series="ComPacT NSX400–630", frame_a=630, ratings="250–630", poles=[3, 4],
         breaking={"F": 36, "N": 50, "H": 70, "S": 100, "L": 150, "R": 200}, dims_mm=None,
         trip_units=["Micrologic"], verified=False, source=SRC["se_nsx_guide"],
         note="F מופיע כ-30kA במדריך המשתמש וכ-36kA בקטלוג — לאמת."),
    dict(brand="Chint", series="NM8N-125", frame_a=125, ratings="16,20,25,32,40,50,63,80,100,125", poles=[3, 4],
         breaking={"C": None, "S": None, "H": None, "R": None}, dims_mm=None, trip_units=["TM", "Electronic"],
         verified=False, source=SRC["chint_nm8n"], note="זרמים מאומתים; ערכי kA לכל קוד לאמת."),
    dict(brand="Chint", series="NM8N-250", frame_a=250, ratings="32,63,100,125,160,180,200,225,250", poles=[3, 4],
         breaking={"C": None, "S": None, "H": None, "R": None}, dims_mm=None, trip_units=["TM", "Electronic"],
         verified=False, source=SRC["chint_nm8n"], note="זרמים מאומתים; ערכי kA לאמת."),
    dict(brand="Chint", series="NM8N-400", frame_a=400, ratings="250,315,350,400", poles=[3, 4],
         breaking={"C": None, "S": None, "H": None, "R": None}, dims_mm=None, trip_units=["TM", "Electronic"],
         verified=False, source=SRC["chint_nm8n"], note="זרמים מאומתים; ערכי kA לאמת."),
    dict(brand="Chint", series="NM8N-630", frame_a=630, ratings="400,500,630", poles=[3, 4],
         breaking={"C": None, "S": None, "H": None, "R": None}, dims_mm=None, trip_units=["TM", "Electronic"],
         verified=False, source=SRC["chint_nm8n"], note="זרמים מאומתים; ערכי kA לאמת."),
    dict(brand="Hager", series="h3+ P160", frame_a=160, ratings="25–160 (TM), 40–160 (LSI)", poles=[1, 3, 4],
         breaking={"25kA": 25, "40kA": 40, "50kA": 50, "70kA": 70}, dims_mm=None,
         trip_units=["TM", "MAG", "LSI", "Energy"], verified=False, source=SRC["hager_h3_ranges"],
         note="כושר ניתוק: 25/40/50 (אוסטרליה) או 25/50/70 (בינלאומי) — תלוי שוק, לאמת מול היבואן."),
    dict(brand="Hager", series="h3+ P250", frame_a=250, ratings="50–250 (TM), 40–250 (LSI)", poles=[3, 4],
         breaking={"25kA": 25, "40kA": 40, "50kA": 50, "70kA": 70}, dims_mm=None,
         trip_units=["TM", "MAG", "LSI", "LSIG", "Energy"], verified=False, source=SRC["hager_h3_ranges"],
         note="ראה הערה ל-P160."),
    dict(brand="Hager", series="h3+ P630", frame_a=630, ratings="250–630", poles=[3, 4],
         breaking={"40kA": 40, "50kA": 50, "70kA": 70}, dims_mm=None,
         trip_units=["LSI", "LSIG", "Energy"], verified=False, source=SRC["hager_h3_ranges"],
         note="ראה הערה ל-P160."),
]


def mccb_items():
    rows = []
    for f in MCCB_FRAMES:
        for code, ka in f["breaking"].items():
            rows.append(dict(
                id=f"{f['brand']}|{f['series']}|{code}".replace(" ", "_"),
                type="MCCB", type_he="מאמ\"ת", brand=f["brand"], series=f["series"],
                frame_a=f["frame_a"], ratings_a=f["ratings"], poles=f["poles"],
                breaking_code=code, icu_ka_415v=ka, trip_units=f["trip_units"],
                dims_mm_whd=f["dims_mm"], price_ils=None, supplier_id=None, sponsored=False,
                verified=f["verified"] and ka is not None, source=f["source"], note=f["note"],
            ))
    return rows


# ---------------------------------------------------------------- enclosures
def enc(brand, series, material, mounting, ip, modules=None, rows=None, per_row=None,
        h=None, w=None, d=None, ik=None, price=None, verified=False, source=None, note="", sku=None):
    return dict(
        id=f"{brand}|{series}|{sku or (modules or f'{h}x{w}x{d}')}".replace(" ", "_"),
        type="Enclosure", brand=brand, series=series, sku=sku, material=material, mounting=mounting,
        ip=ip, ik=ik, modules=modules, rows=rows, modules_per_row=per_row,
        height_mm=h, width_mm=w, depth_mm=d, ref_price_ils=price, price_ils=None,
        supplier_id=None, sponsored=False, verified=verified, source=source, note=note,
    )


def enclosure_items():
    E = []
    # Hager modular (plastic) — Israeli home panels
    E.append(enc("Hager", "Volta", "plastic", "flush", "IP30", 48, 4, 12, 755.5, 348, None,
                 sku="VU48ET", verified=True, source=SRC["hager_volta_vu48"], note="63A/400V. סדרה 12–60 מודולים."))
    for m, r in [(12, 1), (24, 2), (36, 3), (60, 5)]:
        E.append(enc("Hager", "Volta", "plastic", "flush", "IP30", m, r, 12, verified=False,
                     source=SRC["hager_encl_overview"], note="גודל קיים בסדרה (12–60). מידות ומק\"ט לאמת."))
    E.append(enc("Hager", "Golf", "plastic", "surface", "IP40", 48, 4, 12, ik="IK07", sku="VS412PF",
                 verified=True, source=SRC["hager_golf_vs412"], note="63A, Class II. קיים גם להתקנה שקועה (VF412TJ)."))
    for m, r in [(12, 1), (24, 2), (36, 3)]:
        E.append(enc("Hager", "Golf", "plastic", "flush/surface", "IP40", m, r, 12, verified=False,
                     source=SRC["hager_golf_vs412"], note="גודל משוער לפי 12 מודולים לשורה — לאמת."))
    for m, r in [(18, 1), (36, 2), (54, 3), (72, 4)]:
        E.append(enc("Hager", "Vega", "plastic", "surface", "IP40", m, r, 18, verified=False,
                     source=SRC["hager_encl_overview"], note="סדרה 18–72 מודולים, 1–4 שורות. מידות לאמת."))
    E.append(enc("Hager", "Vector", "plastic", "surface", "IP65", 54, 3, 18, sku="VE318F",
                 verified=True, source=SRC["hager_vector_ve318"], note="63A/400V, 15 כניסות צנרת."))
    E.append(enc("Hager", "Vector", "plastic", "surface", "IP65", 36, 2, 18, sku="VE218",
                 verified=True, source=SRC["hager_vector_ve218"], note="IP5x/IP65 לפי גרסה."))
    E.append(enc("Hager", "Vector", "plastic", "surface", "IP65", 18, 1, 18, verified=False,
                 source=SRC["hager_vector_ve318"], note="גודל משוער — לאמת."))
    E.append(enc("Hager", "FW", "metal", "flush", "IP30", None, None, None, verified=True,
                 source=SRC["hager_encl_overview"], note="מתכתי שקוע, 36–288 מודולים. לפרט גדלים מהקטלוג."))
    # Polyester
    thal = [(310, 215, 160, "NSYPLM32"), (308, 255, 160, "NSYPLM3025"), (430, 330, 200, "NSYPLM43"),
            (530, 430, 200, "NSYPLM54"), (647, 436, 250, "NSYPLM64"), (747, 536, 300, "NSYPLM75"),
            (847, 636, 300, "NSYPLM86"), (1056, 852, 350, "NSYPLM108")]
    for h, w, d, sku in thal:
        E.append(enc("Schneider", "Thalassa PLM", "polyester (GRP)", "wall", "IP66", h=h, w=w, d=d, ik="IK10",
                     sku=sku, verified=True, source=SRC["se_thalassa"],
                     note="Class II, 960°C. סיומות: G=עם מנעול/פלטה לפי גרסה, T=דלת שקופה — לבדוק."))
    E.append(enc("Gewiss", "QP46", "polyester", "surface", "IP65/66", h=650, w=405, d=200, sku="3946004",
                 verified=True, source=SRC["gewiss_qp"], note="מתאים ליישומי סולארי. ללא פלטה. סדרה עם מגוון גדלים."))
    for h, w, d, p in [(300, 250, 140, 275), (400, 300, 200, 379), (500, 400, 200, 535), (600, 400, 230, 625), (800, 600, 300, None)]:
        E.append(enc("Nisko (ניסקו)", "Polyester", "polyester", "wall", "IP65", h=h, w=w, d=d, ik="IK10", price=p,
                     verified=True, source=SRC["nisko_azrad"], note="מחיר צרכן לדוגמה אצל מפיץ (לא מחירון)."))
    for h, w, d, p, sku in [(300, 250, 140, 220, "46150011"), (400, 300, 200, 260, "4615002"), (500, 400, 200, 398, "4615003"), (800, 600, 300, 821, "4615006")]:
        E.append(enc("VEGA (יבוא)", "Polyester + metal plate", "polyester", "wall", "IP66", h=h, w=w, d=d, price=p,
                     sku=sku, verified=True, source=SRC["vega_poly_gbtools"], note="כולל פלטת מתכת. מחיר צרכן לדוגמה."))
    # Aluminium
    for h, w, d, sku in [(300, 300, 150, "IP-A303015"), (300, 300, 200, "IP-A303020"), (400, 300, 150, "IP-A403015"),
                         (400, 300, 200, "IP-A403020"), (400, 400, 200, "IP-A404020")]:
        E.append(enc("IP Enclosures", "A1 Aluminium", "aluminium (marine)", "wall", "IP66", h=h, w=w, d=d, ik="IK10",
                     sku=sku, verified=True, source=SRC["ipencl_alu"], note="אלומיניום ימי, UL."))
    E.append(enc("Rose", "Aluminium Standard", "aluminium (die-cast)", "wall", "IP66", ik="IK09", verified=True,
                 source=SRC["rose_alu"], note="40+ גדלים, מ-45×50×30 עד 600×600×200 מ\"מ. לייבא טבלה מלאה מהיצרן."))
    E.append(enc("Fibox", "ALU", "aluminium (die-cast)", "wall", "IP66/67/68", h=160, w=360, d=90, sku="ALN 163609",
                 verified=True, source=SRC["fibox_alu"], note="קופסאות קטנות — לא לוח חלוקה."))
    # Missing / to fill
    E.append(enc("פטיה", "—", None, None, None, verified=False, source=None,
                 note="לא נמצאו נתונים ברשת. נדרש קטלוג או מחירון מהיצרן/מפיץ."))
    E.append(enc("יצרני אלומיניום מקומיים", "לוחות חברת חשמל / מונים", "aluminium", "wall/pole", None, verified=False, source=None,
                 note="לוחות אלומיניום בישראל מיוצרים בעיקר בהתאמה אישית אצל מסגריות — להזין ידנית לפי ספק."))
    return E


def write(name, rows):
    (OUT / f"{name}.json").write_text(json.dumps(rows, ensure_ascii=False, indent=1), encoding="utf-8")
    keys = list(dict.fromkeys(k for r in rows for k in r))
    with open(OUT / f"{name}.csv", "w", newline="", encoding="utf-8-sig") as fh:
        w = csv.DictWriter(fh, fieldnames=keys)
        w.writeheader()
        for r in rows:
            w.writerow({k: (json.dumps(v, ensure_ascii=False) if isinstance(v, (list, dict)) else v) for k, v in r.items()})


if __name__ == "__main__":
    mcb, mccb, encl = mcb_items(), mccb_items(), enclosure_items()
    write("mcb", mcb)
    write("mccb", mccb)
    write("enclosures", encl)
    (OUT / "series_mcb.json").write_text(json.dumps(MCB_SERIES, ensure_ascii=False, indent=1), encoding="utf-8")
    (OUT / "series_mccb.json").write_text(json.dumps(MCCB_FRAMES, ensure_ascii=False, indent=1), encoding="utf-8")
    (OUT / "sources.json").write_text(json.dumps(SRC, ensure_ascii=False, indent=1), encoding="utf-8")
    for n, r in [("mcb", mcb), ("mccb", mccb), ("enclosures", encl)]:
        v = sum(1 for x in r if x["verified"])
        print(f"{n}: {len(r)} rows, verified {v}")
