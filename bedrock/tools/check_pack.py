#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Uretilen Bedrock paketini denetler. Oyuna girmeden yakalanabilecek her seyi
yakalamak icin; kalan tek dogrulama tablette elle oynamak.

    python3 bedrock/build.py && python3 bedrock/tools/check_pack.py

NE YAKALAR. Bedrock hatalarin cogunu SESSIZCE yutar: olmayan bir doku adi
gorunmez model verir, olmayan bir parcacik/ses hicbir sey yapmaz, olmayan bir
blok id'si setType'ta hata firlatip try icinde kaybolur, eksik bir dil satiri
ekranda ham anahtar gosterir. Hicbiri hata mesaji uretmez, hepsi ancak oyunda
fark edilir. Bu betik onlari build zamaninda yakalar.

Vanilla kimlikleri bedrock/tools/vanilla_ids.json'dan okunur
(fetch_vanilla_ids.py ile yenilenir).
"""
import argparse
import importlib.util
import json
import glob
import os
import re
import shutil
import subprocess
import sys

HERE = os.environ.get("STNT_TOOLS_DIR") or os.path.dirname(os.path.abspath(__file__))
_AP = argparse.ArgumentParser(add_help=False)
_AP.add_argument("--pack-root", default=None)
_AP.add_argument("--build-py", default=None)
_ARGS, _ = _AP.parse_known_args()
BEDROCK = os.path.normpath(_ARGS.pack_root) if _ARGS.pack_root else os.path.normpath(os.path.join(HERE, ".."))
BP = os.path.join(BEDROCK, "super_tnt_BP")
RP = os.path.join(BEDROCK, "super_tnt_RP")
BUILD_PY = _ARGS.build_py or os.path.normpath(os.path.join(HERE, "..", "build.py"))

# .pyc YAZMA. build.py'yi disaridan yukluyoruz ve bedrock/__pycache__/ olusuyor;
# onbellek gecerliligi (mtime saniyesi + BOYUT) ile kararlastiriliyor. Mutasyon
# testi build.py'de tek karakter degistirip (boyut ayni) hemen geri aliyor -> ayni
# saniye icinde ayni boyut -> Python ESKI bytecode'u kullaniyor ve denetim artik
# diskteki dosyayi degil MUTASYONU dogruluyor. Sessiz ve yapiskan: bir sonraki
# calistirmada da surer.
sys.dont_write_bytecode = True
_spec = importlib.util.spec_from_file_location("stnt_build", BUILD_PY)
build = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(build)          # build() sadece __main__'de calisir

VAN = json.load(open(os.path.join(HERE, "vanilla_ids.json"), encoding="utf-8"))
BLOCKS = set(VAN["blocks"])
ITEM_IDS = set(VAN["items"])
ENTITIES = set(VAN["entities"])
# Etki kimlikleri vanilla verisinde "minecraft:speed" olarak duruyor; betikte
# ve addEffect cagrilarinda kisa ad kullaniliyor. Iki bicimi de kabul et.
EFFECTS = {e.split(":", 1)[-1] for e in VAN["effects"]}
SOUNDS = set(VAN["sounds"])
PARTICLES = set(VAN["particles"])
GEOS = set(VAN["entity_geometry"])
TEXS = set(VAN["entity_textures"])
MATS = set(VAN["entity_materials"])
# Blok kiligi morph'lari mob dokusu degil BLOK dokusu kullanir.
BLOCK_TEXS = set(VAN["block_textures"])

# Paketin KENDI varliklari ve modelleri: morph tablosunda bunlar da gecebilir,
# vanilla listelerinde aranmamali.
OWN_ENTITIES = ({f"stnt:{m['id']}" for m in build.MONSTERS}
                | {f"stnt:{c['id']}" for c in build.CARS}
                | {"stnt:lego_robot_hud"})
OWN_PARTICLES = {json.load(open(p, encoding="utf-8"))["particle_effect"]["description"]["identifier"]
                 for p in glob.glob(os.path.join(RP, "particles", "*.json"))}
OWN_BLOCKS = {"stnt:" + os.path.basename(p)[:-5]
              for p in glob.glob(os.path.join(BP, "blocks", "*.json"))}
# Ad kalibi degil, DOSYA: RP'de gercekten duran geometry kimlikleri ve doku
# yollari. Eskiden kalip ("geometry.<mob id>") kabul ediliyordu, yani ship
# edilmeyen bir model de denetimden geciyordu.
OWN_GEOS = {g["description"]["identifier"]
            for p in glob.glob(os.path.join(RP, "models", "entity", "*.geo.json"))
            for g in json.load(open(p, encoding="utf-8"))["minecraft:geometry"]}
OWN_TEXS = {os.path.relpath(p, RP)[:-4].replace(os.sep, "/")
            for p in glob.glob(os.path.join(RP, "textures", "entity", "**", "*.png"),
                               recursive=True)}
# Vanilla'da tanimli ama hicbir vanilla varligin kullanmadigi materyaller —
# vanilla entity tanimlarindan toplanan listede gorunmezler.
EXTRA_MATS = {"entity_emissive_alpha", "entity_alphablend"}

# Switch'te case'i olmayan, esya id'sine bakan pasif eylem turleri.
PASSIVE_ACTIONS = {"held_fireproof", "bleed", "heavy", "worn_wool"}
# itemCompleteUse'da (switch disinda) uygulanan yenen/icilen turler.
CONSUMED_ACTIONS = {"eat", "heal_boost"}

FAILS = []
CHECKS = [0]


def check(ok, msg):
    CHECKS[0] += 1
    if not ok:
        FAILS.append(msg)
    return ok


def jload(path):
    return json.load(open(path, encoding="utf-8"))


def lang(code):
    out = {}
    for line in open(os.path.join(RP, "texts", code + ".lang"), encoding="utf-8"):
        if "=" in line and not line.startswith("#"):
            k, v = line.split("=", 1)
            out[k.strip()] = v.strip()
    return out


# ---------------------------------------------------------------- 1. JSON / JS
def check_parse():
    bad = []
    for root in (BP, RP):
        # followlinks: mutasyon testi is paketini klasor symlink'leriyle kurar
        # (mutation_test.sh, overlay_tree). Gercek pakette symlink yok.
        for dirpath, _dirs, files in os.walk(root, followlinks=True):
            for f in files:
                if f.endswith(".json"):
                    p = os.path.join(dirpath, f)
                    try:
                        jload(p)
                    except Exception as e:
                        bad.append(f"{os.path.relpath(p, BEDROCK)}: {e}")
    check(not bad, "bozuk JSON: " + "; ".join(bad[:5]))

    main_js = os.path.join(BP, "scripts", "main.js")
    check(os.path.exists(main_js), "scripts/main.js yok")
    node = shutil.which("node")
    if node:
        r = subprocess.run([node, "--check", main_js], capture_output=True, text=True)
        check(r.returncode == 0, f"main.js sozdizimi: {r.stderr.strip()[:200]}")
    else:
        print("  not: node bulunamadi, main.js sozdizimi denetlenmedi")


def check_manifest():
    for pack, label in ((BP, "BP"), (RP, "RP")):
        mf = jload(os.path.join(pack, "manifest.json"))
        has_script = any(m.get("type") == "script" for m in mf.get("modules", []))
        for m in mf.get("modules", []):
            if m.get("type") == "script":
                check(bool(m.get("language")),
                      f"{label}: script modulunde 'language' yok -> paket sessizce reddedilir")
        if has_script:
            check("script_eval" in (mf.get("capabilities") or []),
                  f"{label}: script var ama capabilities'te script_eval yok")
        check(mf["header"]["version"] == build.VERSION,
              f"{label}: manifest surumu {mf['header']['version']} != build.VERSION {build.VERSION}")


# ---------------------------------------------------------------- 2. item'lar
def check_items(js):
    tr, en = lang("tr_TR"), lang("en_US")
    itex = jload(os.path.join(RP, "textures", "item_texture.json"))["texture_data"]
    handled = set(re.findall(r'^      case "([a-z_]+)": \{', js, re.M))
    for it in build.ITEMS:
        iid = it["id"]
        p = os.path.join(BP, "items", f"{iid}.json")
        if not check(os.path.exists(p), f"item {iid}: BP/items/{iid}.json yok"):
            continue
        d = jload(p)["minecraft:item"]
        check(d["description"]["identifier"] == f"stnt:{iid}", f"item {iid}: identifier yanlis")
        icon = d["components"].get("minecraft:icon")
        check(icon in itex, f"item {iid}: ikon '{icon}' item_texture.json'da yok")
        if icon in itex:
            rel = itex[icon]["textures"]
            check(os.path.exists(os.path.join(RP, rel + ".png")), f"item {iid}: doku dosyasi yok ({rel}.png)")
        # Esyanin ad anahtari '.name' EKSIZ. '.name' ekli yazilinca oyun adi
        # bulamaz ve envanterde cig anahtari gosterir (2026-09-29, emulator).
        check(f"item.stnt:{iid}" in tr, f"item {iid}: tr_TR ad satiri yok")
        check(f"item.stnt:{iid}" in en, f"item {iid}: en_US ad satiri yok")
        check(f"item.stnt:{iid}.name" not in tr,
              f"item {iid}: ad anahtari '.name' ekli — oyun boyle arayamaz")
        check(f"stnt.tip.{iid}" in tr, f"item {iid}: tr_TR ipucu yok")
        check(f"stnt.tip.{iid}" in en, f"item {iid}: en_US ipucu yok")
        act = it.get("action")
        if act:
            t = act["type"]
            if t in PASSIVE_ACTIONS:
                # Bu turler switch'te degil, esyanin id'sine bakan dongulerde
                # uygulanir (elde tutunca / giyince surekli etki).
                check(f'"stnt:{iid}"' in js, f"item {iid}: '{t}' hicbir yerde uygulanmiyor")
            else:
                check(t in handled or t in CONSUMED_ACTIONS,
                      f"item {iid}: '{t}' eylemini karsilayan case main.js'te yok")


def check_tnts():
    tr, en = lang("tr_TR"), lang("en_US")
    for t in build.TNTS:
        tid = t["id"]
        check(os.path.exists(os.path.join(BP, "blocks", f"{tid}.json")), f"TNT {tid}: blok json yok")
        check(f"tile.stnt:{tid}.name" in tr, f"TNT {tid}: tr_TR ad satiri yok")
        check(f"tile.stnt:{tid}.name" in en, f"TNT {tid}: en_US ad satiri yok")
        check(f"stnt.tip.{tid}" in tr, f"TNT {tid}: tr_TR ipucu yok")


def check_glyphs():
    """Her TNT'nin bir amblemi var mi, her amblem cizili mi, olu amblem var mi.

    Amblem bu katmanin TEK ayirt edici isareti: sablon yeniden renklendirilince
    70 TNT ayni desende kaliyor. Eksik bir amblem oyunda hicbir hata vermez,
    yalnizca o TNT komsusundan ayirt edilemez hale gelir.
    """
    for t in build.TNTS:
        check(t["id"] in build.TNT_GLYPH, f"TNT {t['id']}: amblemi yok (TNT_GLYPH)")
    for tid, name in build.TNT_GLYPH.items():
        check(name in build.GLYPHS, f"TNT {tid}: '{name}' diye bir amblem yok")
    bilinen = {t["id"] for t in build.TNTS}
    for tid in build.TNT_GLYPH:
        check(tid in bilinen, f"TNT_GLYPH'te olmayan TNT: {tid}")
    kullanilan = set(build.TNT_GLYPH.values())
    for name in build.GLYPHS:
        check(name in kullanilan, f"amblem '{name}' hicbir TNT'de kullanilmiyor")
    for name, art in build.GLYPHS.items():
        check(len(art) == 8, f"amblem {name}: {len(art)} satir, 8 olmali")
        check(all(len(r) == 8 for r in art), f"amblem {name}: satirlar 8 karakter olmali")
        dolu = sum(r.count("#") for r in art)
        # Bos ya da neredeyse bos siluet, 16x16'lik dokuda hicbir sey gostermez.
        check(dolu >= 8, f"amblem {name}: yalnizca {dolu} piksel dolu")


def check_side_distance():
    """Iki TNT'nin yan yuzu BIRBIRINE COK BENZEMESIN.

    Bayt esitligi yetmiyor: yeniden renklendirme sonrasi Buz TNT ile Dondurucu
    TNT'nin dokulari farkli dosyalar ama gozle ayni. Olculen buyukluk piksel
    basina ortalama mutlak RGB farki (0-256).

    Esik 10, olcumden: amblemler basiliyken en yakin cift 22.3
    (Zeynep Komut / Komut); amblemler kaldirilinca en yakin cift 1.9
    (Buz / Dondurucu) ve alti cift 4'un altina iniyor. 10 ikisinin ortasinda.
    Kilik ciftleri (DISGUISES) disarida: onlarin ayni gorunmesi ISTENEN sey.
    """
    import itertools
    import operator
    _rp = build.read_png
    faces = {}
    for t in build.TNTS:
        p = os.path.join(RP, "textures", "blocks", f"stnt_{t['id']}_side.png")
        if not os.path.exists(p):
            continue
        _w, _h, px = _rp(p)
        faces[t["id"]] = bytes(v for row in px for c in row for v in c[:3])
    # Hiz: 2500'u askin ciftin her birinde 768 baytlik tam fark pahaliydi
    # (check_pack'in yarisi; her mutasyonda bir kez daha). Once bir ALT SINIR:
    # baytlari gruplara bol (48 baytlik dilim x 3 kanal), grup toplamlarinin
    # farkini topla. |Σa − Σb| <= Σ|a − b| oldugundan sinir tam farki asamaz:
    # sinir esigi geciyorsa cift kesin geciyor. Gecmeyen (ya da boyu farkli)
    # ciftte tam fark hesaplanir. Karar ve denetim sayisi eskisiyle ayni.
    esik_toplam = 10 * 256 * 3
    grup = {}
    for k, f in faces.items():
        grup[k] = [sum(f[i + c:i + 48:3]) for i in range(0, len(f), 48) for c in range(3)]
    kilik = [{n[len("stnt_"):] for n in d} for d in DISGUISES]
    for a, b_ in itertools.combinations(sorted(faces), 2):
        if any({a, b_} <= d for d in kilik):
            continue
        fa, fb = faces[a], faces[b_]
        if (len(fa) == len(fb)
                and sum(map(abs, map(operator.sub, grup[a], grup[b_]))) >= esik_toplam):
            check(True, "")
            continue
        fark = sum(map(abs, map(operator.sub, fa, fb))) / (256 * 3)
        check(fark >= 10,
              f"{a} ile {b_} yan yuzu ayirt edilemeyecek kadar benzer "
              f"(fark {fark:.1f}, en az 10 olmali)")


def check_flipbook():
    """Animasyonlu bloklar (ates + portal) GERCEKTEN animasyonlu mu.

    Animasyonun uc ayagi var ve biri eksikse Minecraft hata vermez, sadece
    ilk kareyi sabit gosterir: doku uzun olacak (W x W*N), flipbook girdisi
    olacak, ve girdideki atlas_tile terrain_texture.json'daki anahtarla
    birebir tutacak. Ayrica dokunun SAYDAM pikseli olmali; opak kare duz
    levha gibi durur.
    """
    fb_path = os.path.join(RP, "textures", "flipbook_textures.json")
    animliler = [b for b in build.BLOCKS if b["kind"] in ("fire", "portal_block")]
    if not check(os.path.exists(fb_path), "flipbook_textures.json yok"):
        return
    fb = {e["atlas_tile"]: e for e in jload(fb_path)}
    terrain = jload(os.path.join(RP, "textures", "terrain_texture.json"))["texture_data"]
    for blk in animliler:
        tile = f"stnt_{blk['id']}"
        beklenen_w = 32 if blk["kind"] == "portal_block" else 16
        if not check(tile in fb, f"animasyonlu blok {blk['id']}: flipbook girdisi yok"):
            continue
        check(tile in terrain,
              f"animasyonlu blok {blk['id']}: atlas_tile '{tile}' terrain_texture.json'da yok")
        check(fb[tile].get("ticks_per_frame", 0) >= 1,
              f"animasyonlu blok {blk['id']}: ticks_per_frame yok")
        png = os.path.join(RP, "textures", "blocks", f"{tile}.png")
        if not check(os.path.exists(png), f"animasyonlu blok {blk['id']}: doku dosyasi yok"):
            continue
        w, h, px = build.read_png(png)
        check(w == beklenen_w, f"animasyonlu blok {blk['id']}: doku genisligi {w}, {beklenen_w} olmali")
        check(h >= beklenen_w * 2 and h % beklenen_w == 0,
              f"animasyonlu blok {blk['id']}: doku yuksekligi {h} — tek kare, animasyon yok")
        saydam = sum(1 for row in px for c in row if c[3] == 0)
        check(saydam > 0,
              f"animasyonlu blok {blk['id']}: dokuda hic saydam piksel yok, "
              f"kati levha gibi gorunur")
        # Kareler birbirinin AYNISI olmamali: kayma sifirlanirsa doku uzun
        # kalir, denetimler gecer ve animasyon yine kipirdamaz.
        kare = h // beklenen_w
        ilk = [px[y] for y in range(beklenen_w)]
        farkli = any([px[f * beklenen_w + y] for y in range(beklenen_w)] != ilk for f in range(1, kare))
        check(farkli, f"animasyonlu blok {blk['id']}: butun kareler ayni, kipirdamaz")
    for tile in fb:
        check(any(f"stnt_{b['id']}" == tile for b in animliler),
              f"flipbook girdisi '{tile}' hicbir animasyonlu blogu gostermiyor")


def check_changes(js):
    """Her surumun yenilik notu var mi ve ekran gercekten bir kez mi aciliyor.

    Notsuz bir surum sessizce cikar: paket guncellenir, cocuk hicbir fark
    gormez — bu ozelligin var olma sebebi tam olarak buydu.
    """
    ver = ".".join(str(n) for n in build.VERSION)
    check(ver in build.CHANGES, f"surum {ver} icin yenilik notu yok (CHANGES)")
    for v, satirlar in build.CHANGES.items():
        check(re.fullmatch(r"\d+\.\d+\.\d+", v), f"CHANGES: '{v}' surum numarasi degil")
        check(len(satirlar) >= 1, f"CHANGES {v}: not listesi bos")
        for satir in satirlar:
            check(satir.strip() != "", f"CHANGES {v}: bos satir")
            check(len(satir) <= 120, f"CHANGES {v}: satir cok uzun ({len(satir)})")
    check(f'const VER = "{ver}"' in js, f"main.js surumu {ver} degil")
    check('"stnt:gorulen_surum"' in js, "yenilikler: gorulen surum ozelligi yok")
    # Yazma olmadan ekran HER giriste acilir; okuma olmadan HIC acilmaz.
    check("setDynamicProperty(SEEN_PROP, VER)" in js,
          "yenilikler: gorulen surum yazilmiyor, ekran her giriste acilir")
    check("getDynamicProperty(SEEN_PROP)" in js,
          "yenilikler: gorulen surum okunmuyor")
    check("initialSpawn" in js, "yenilikler: ilk girise baglanmamis")
    for v in build.CHANGES:
        for satir in build.CHANGES[v]:
            check(satir in js, f"CHANGES {v}: '{satir[:30]}...' main.js'e gecmemis")


def check_pack_icon():
    """Paket simgesi listede buyuk gosterilir; 16 piksellik bir kare bulanik
    cikar. Eskiden yan yuz dokusu oldugu gibi simge olarak yaziliyordu."""
    for pack, ad in ((BP, "BP"), (RP, "RP")):
        p = os.path.join(pack, "pack_icon.png")
        if not check(os.path.exists(p), f"{ad}: pack_icon.png yok"):
            continue
        w, h, px = build.read_png(p)
        check(w >= 64 and h >= 64,
              f"{ad}: pack_icon {w}x{h} — listede bulanik gorunur, en az 64x64 olmali")
        renk = {c[:3] for row in px for c in row}
        check(len(renk) >= 4, f"{ad}: pack_icon neredeyse tek renk ({len(renk)} renk)")
        simge = open(p, "rb").read()
        ikiz = [os.path.basename(q) for q in
                glob.glob(os.path.join(RP, "textures", "blocks", "*.png"))
                if open(q, "rb").read() == simge]
        check(not ikiz, f"{ad}: pack_icon bir blok dokusunun kopyasi ({ikiz})")


# ---------------------------------------------------------------- 3. morph
def js_const(js, name):
    for line in js.splitlines():
        if line.startswith(f"const {name} = "):
            body = line[len(f"const {name} = "):]
            body = body.split(";   //")[0].split(";       //")[0].split(";     //")[0]
            return json.loads(body.rstrip().rstrip(";"))
    raise AssertionError(f"main.js'te const {name} yok")


def check_morphs(js):
    morphs = build.MORPHS
    ns = [m["n"] for m in morphs]
    check(len(set(ns)) == len(ns), "morph: n degerleri benzersiz degil")
    check(sorted(ns) == list(range(1, len(morphs) + 1)), "morph: n degerleri 1..N araligi degil")
    check(len({m["key"] for m in morphs}) == len(morphs), "morph: key degerleri benzersiz degil")
    # Morph numarasi DONDURULMUSTUR. st:morph oyuncunun uzerinde dunya
    # kaydinda durur ve RP morph'u bu sayiyla cizer. 1.68.0 Lego Robot'u 88'e
    # koyup 48 blok kiligini birer kaydirdi: eski RP'si hala etkin olan
    # dunyada robot TAS bloku olarak cizildi ("robota donusemiyoruz"), kayitli
    # dunyada Tas kiligindaki oyuncu Lego Robot oldu. Yeni morph yalniz SONA
    # eklenir ve tools/morph_numaralari.json'a yazilir.
    sabit = json.load(open(os.path.join(HERE, "morph_numaralari.json"), encoding="utf-8"))
    simdiki = {m["key"]: m["n"] for m in morphs}
    for k, n in sabit.items():
        check(simdiki.get(k) == n,
              f"morph {k}: numarasi {n} iken {simdiki.get(k)} oldu — eski RP'li ve kayitli "
              "dunyalarda yanlis govde cizilir; yeni morph'u sona ekle")
    yeni = sorted(k for k in simdiki if k not in sabit)
    check(not yeni, f"yeni morph {yeni} tools/morph_numaralari.json'a yazilmamis (numarasi sona)")

    # 3a. mob typeId'leri ve gorsel varliklarin vanilla'da olmasi
    for m in morphs:
        k = m["key"]
        block_morph = "blocks" in m
        if block_morph:
            # Blok kiligi: arkasinda bir mob yok, KIRILAN BLOK var.
            for bid in m["blocks"]:
                check(bid in BLOCKS or bid in OWN_BLOCKS,
                      f"morph {k}: '{bid}' diye bir blok yok")
            check(m["cat"] == "Bloklar", f"morph {k}: blok kiligi 'Bloklar' kategorisinde olmali")
            # Bir kup TEK doku ornekler; ust ve alt yuz ayri gecis ister.
            # Yoksa cim blogunun ustu yan dokusuyla cizilir (v1.40.0 hatasi).
            check([lay.get("geo") for lay in m.get("layers", [])]
                  == [build.BLOCK_GEO_TOP, build.BLOCK_GEO_BOTTOM],
                  f"morph {k}: blok kiliginin ust/alt yuz gecisi yok "
                  "— ustu yan dokusuyla cizilir")
        else:
            tid = f"{m.get('ns', 'minecraft')}:{k}"
            check(tid in ENTITIES or tid in OWN_ENTITIES, f"morph {k}: '{tid}' diye bir varlik yok")
            if tid in OWN_ENTITIES:
                check(os.path.exists(os.path.join(BP, "entities", f"{k}.json")),
                      f"morph {k}: paketin kendi mob'u ama BP/entities/{k}.json yok")
        # Vanilla'da VARSA Minecraft verir; yoksa RP'de ship EDILMIS olmali.
        # Ikisi de degilse model/doku sessizce gorunmez olur.
        check(m["geo"] in GEOS or m["geo"] in OWN_GEOS,
              f"morph {k}: geometry '{m['geo']}' ne vanilla'da var ne RP'de ship ediliyor")
        def tex_var(t):
            """Doku ya vanilla'da olmali ya pakette ship edilmeli. Blok kiliginda
            aranan liste FARKLIDIR: mob dokulari entity_textures'ta, blok
            dokulari block_textures'ta durur."""
            return (t in TEXS or t in OWN_TEXS
                    or (block_morph and (t in BLOCK_TEXS
                                         or os.path.exists(os.path.join(RP, t + ".png")))))
        check(tex_var(m["tex"]),
              f"morph {k}: doku '{m['tex']}' ne vanilla'da var ne RP'de ship ediliyor")
        check(m["mat"] in MATS or m["mat"] in EXTRA_MATS, f"morph {k}: materyal '{m['mat']}' yok")
        for i, lay in enumerate(m.get("layers", [])):
            for t in lay["tex"]:
                check(tex_var(t),
                      f"morph {k} katman {i}: doku '{t}' ne vanilla'da var ne RP'de ship ediliyor")
            check(lay["mat"] in MATS or lay["mat"] in EXTRA_MATS,
                  f"morph {k} katman {i}: materyal '{lay['mat']}' yok")
            if "geo" in lay:
                check(lay["geo"] in GEOS or lay["geo"] in OWN_GEOS,
                      f"morph {k} katman {i}: geometry '{lay['geo']}' yok")
        for _bone, mat in m.get("mat_parts", []):
            check(mat in MATS, f"morph {k}: parca materyali '{mat}' vanilla'da yok")
        check(m["cat"] in build.MORPH_CATS, f"morph {k}: bilinmeyen kategori '{m['cat']}'")

    # 3b. BP player.json olaylari ve ozellik araligi
    bp = jload(os.path.join(BP, "entities", "player.json"))["minecraft:entity"]
    rng = bp["description"]["properties"]["st:morph"]["range"]
    check(rng == [0, len(morphs)], f"player.json st:morph araligi {rng}, beklenen [0, {len(morphs)}]")
    for m in morphs:
        check(f"st:morph_{m['key']}" in bp["events"], f"morph {m['key']}: BP olayi yok")
    check("st:morph_human" in bp["events"], "st:morph_human olayi yok")

    # 3c. RP render controller'lari: her referans cozulmeli, bosta duran olmamali
    rp = jload(os.path.join(RP, "entity", "player.json"))["minecraft:client_entity"]["description"]
    rc = jload(os.path.join(RP, "render_controllers", "morph.render_controllers.json"))["render_controllers"]
    for name, body in rc.items():
        check(body["geometry"].split(".", 1)[1] in rp["geometry"], f"{name}: geometry kaydi yok")
        for t in body["textures"]:
            check(t.split(".", 1)[1] in rp["textures"], f"{name}: doku kaydi yok ({t})")
        for mp in body["materials"]:
            for _bone, mv in mp.items():
                check(mv.split(".", 1)[1] in rp["materials"], f"{name}: materyal kaydi yok ({mv})")
    listed = {n for e in rp["render_controllers"] for n in e}
    for n in listed:
        if n.startswith("controller.render.morph."):
            check(n in rc, f"player.json '{n}' controller'ini istiyor ama tanimli degil")
    for n in rc:
        check(n in listed, f"'{n}' tanimli ama player.json'da kullanilmiyor")
    # her morph gecisi icin ucuncu sahis controller'i
    for m in morphs:
        for slot, *_ in build.morph_passes(m):
            check(f"controller.render.morph.{m['key']}{slot}.third_person" in rc,
                  f"morph {m['key']}{slot}: third_person controller'i yok")
    # Ilk sahiste el HER kilikta gorunmeli. 1.68.1'e kadar vanilla ilk sahis
    # controller'i st:morph == 0 ile kapiliydi ve morph'un ilk sahis gecisi
    # butun kemikleri gizliyordu: donusen cocuk ekranda el gormuyordu.
    conds = {n: c for e in rp["render_controllers"] for n, c in e.items()}
    fp = conds.get("controller.render.player.first_person")
    check(fp is not None, "player.json vanilla ilk sahis controller'ini (el) kaybetmis")
    check(fp is None or "st:morph" not in fp,
          f"ilk sahis eli st:morph'a bagli — donusunce el gorunmez: {fp}")
    for n, c in conds.items():
        if n.startswith("controller.render.morph."):
            check("!variable.is_first_person" in c,
                  f"{n} ilk sahiste de ciziliyor — oyuncunun elinin yerine gecer")
    # Her morph ucuncu sahiste GORUNMELI: kendi sayisiyla kapili bir controller,
    # kemik gizlemeyen bir govde gecisi ve insanin o sayida cizilmemesi.
    # Sahibin bildirimi (2026-12-13): "donusunce mob'un gorunusu gelmiyor,
    # yalniz yetenekleri" — yetenek betikte, gorunus yalniz bu zincirde.
    for m in morphs:
        n3 = f"controller.render.morph.{m['key']}.third_person"
        c3 = conds.get(n3, "")
        check(f"query.property('st:morph') == {m['n']}" in c3,
              f"morph {m['key']}: ucuncu sahis kosulu kendi sayisina ({m['n']}) bagli degil: {c3!r}")
        pv = (rc.get(n3) or {}).get("part_visibility") or []
        check(not any(list(p.values())[0] is False and list(p)[0] == "*" for p in pv),
              f"morph {m['key']}: govde gecisi butun kemikleri gizliyor — mob gorunmez")
    tp = conds.get("controller.render.player.third_person", "")
    check("query.property('st:morph') == 0" in tp,
          f"insanin ucuncu sahis govdesi st:morph == 0'a kapili degil — mob'un ustune insan cizilir: {tp!r}")
    # Paketin player.json'u vanilla'ninkinin YERINE gecer ama vanilla render
    # controller'lari oyunun surumunden gelir. Minecraft 1.26.70 ilk sahis
    # elini bu degiskenlere bagladi; vanilla onlari kendi pre_animation'inda
    # hesaplar. Taban 1.26.50'den kopyaydi ve hesaplamiyordu.
    atanan = {m.group(1) for line in rp["scripts"].get("pre_animation", []) + rp["scripts"].get("initialize", [])
              for m in [re.match(r"\s*(?:v|variable)\.([a-z_0-9]+)\s*=", line)] if m}
    for var in ("mainhand_map_or_photo", "offhand_map_or_photo", "two_handed_map"):
        check(var in atanan, f"player.json v.{var}'i hesaplamiyor — Minecraft 1.26.70+ ilk sahis eli ona bakar")

    # 3d. betikteki tablolar
    mm = js_const(js, "MORPH_MAP")
    mobs = [m for m in morphs if "blocks" not in m]
    blockms = [m for m in morphs if "blocks" in m]
    check(len(mm) == len(mobs), f"MORPH_MAP {len(mm)} girdi, mob morph sayisi {len(mobs)}")

    # Blok kiligi tablosu: her kiligin en az bir blogu, her blogun tek kiligi.
    bmm = js_const(js, "BLOCK_MORPH_MAP")
    check(set(bmm.values()) == {f"st:morph_{m['key']}" for m in blockms},
          "BLOCK_MORPH_MAP ile blok kiliklari ayni kumeyi vermiyor")
    check(len(bmm) == sum(len(m["blocks"]) for m in blockms),
          "BLOCK_MORPH_MAP'te blok sayisi tutmuyor (ayni blok iki kiliga mi bagli?)")
    check(os.path.exists(os.path.join(RP, "models", "entity", "block_morph.geo.json")),
          "blok kiligi modeli RP'de ship edilmiyor")
    forms = js_const(js, "MORPH_FORMS")
    menu = [i["ev"] for g in forms for i in g["items"]]
    check(len(menu) == len(morphs), f"menude {len(menu)} mob var, {len(morphs)} olmali")
    check(len(set(menu)) == len(menu), "menude ayni mob birden fazla")
    check(set(menu) == {f"st:morph_{m['key']}" for m in morphs}, "menu ile MORPHS ayni kumeyi vermiyor")
    check([g["cat"] for g in forms] == build.MORPH_CATS, "menu kategori sirasi MORPH_CATS ile ayni degil")

    abil = js_const(js, "MORPH_ABIL")
    acts = set(re.findall(r'if \(act === "([a-z_]+)"\)', js))
    for n, ab in abil.items():
        check(int(n) in ns, f"MORPH_ABIL {n}: boyle bir morph yok")
        if "pas" in ab:
            check(ab["pas"][0] in EFFECTS, f"MORPH_ABIL {n}: '{ab['pas'][0]}' diye bir etki yok")
        if "act" in ab:
            check(ab["act"] in acts, f"MORPH_ABIL {n}: '{ab['act']}' yetenegini karsilayan dal morphAct'te yok")
        check("pow" not in ab or "act" in ab, f"MORPH_ABIL {n}: 'pow' var ama 'act' yok — guc bir yere baglanmiyor")

    # Donusum ipucu: cocuk hangi gucu aldigini eylem cubugunda gorur.
    hint = js_const(js, "MORPH_HINT")
    for m in morphs:
        ev = f"st:morph_{m['key']}"
        check(ev in hint, f"morph {m['key']}: MORPH_HINT girdisi yok")
        t = hint.get(ev, "")
        check(m["tr"] in t, f"morph {m['key']}: ipucunda adi gecmiyor ({t!r})")
        if "act" in m:
            check(build.ACT_TIP[m["act"]] in t, f"morph {m['key']}: ipucu '{m['act']}' yetenegini yazmiyor")
        if "pas" in m:
            check(build.PAS_TIP[m["pas"][0]] in t, f"morph {m['key']}: ipucu pasif etkiyi yazmiyor")


# ---------------------------------------------------------------- 4. kimlikler
def check_ids(js):
    def used(pattern):
        return set(re.findall(pattern, js))

    # spawnParticle'a dogrudan verilenler VE spray() yardimcisina gecirilenler.
    # spray'e gecirilenler bir sure denetlenmiyordu: minecraft:portal_particle ve
    # minecraft:end_rod diye parcacik yok, dokuz cagri sessizce bos donuyordu.
    for pid in used(r'spawnParticle\(\s*"([^"]+)"') | used(r'spray\([^;]*?"(minecraft:[a-z_0-9]+)"'):
        check(pid in PARTICLES or pid in OWN_PARTICLES, f"main.js: '{pid}' diye bir parcacik yok")
    sdef_p = os.path.join(RP, "sounds", "sound_definitions.json")
    custom_sounds = set((jload(sdef_p).get("sound_definitions") or {}).keys()) if os.path.exists(sdef_p) else set()
    valid_sounds = SOUNDS | custom_sounds
    for sid in used(r'playSound\(\s*"([^"]+)"'):
        check(sid in valid_sounds, f"main.js: '{sid}' diye bir ses yok")
    for eid in used(r'addEffect\(\s*"([a-z_]+)"'):
        check(eid in EFFECTS, f"main.js: '{eid}' diye bir etki yok")
    for bid in used(r'setType\(\s*"(minecraft:[a-z_0-9]+)"'):
        check(bid in BLOCKS, f"main.js: '{bid}' diye bir blok yok")
    for eid in used(r'spawnEntity\(\s*"(minecraft:[a-z_0-9]+)"'):
        check(eid in ENTITIES, f"main.js: '{eid}' diye bir varlik yok")

    # Veri tablolarindaki kimlikler. main.js'e duz metin olarak degil, JSON
    # tablosu icinde gomulu gidiyorlar; cagri desenine bakan denetim gormez.
    for row in build.TNTS + build.ITEMS:
        for val in row.values():
            if not isinstance(val, dict):
                continue
            if isinstance(val.get("particle"), str):
                check(val["particle"] in PARTICLES,
                      f"{row.get('id')}: '{val['particle']}' diye bir parcacik yok")
            if isinstance(val.get("sound"), str):
                check(val["sound"] in SOUNDS, f"{row.get('id')}: '{val['sound']}' diye bir ses yok")

    # kaynak tablolar
    for logid, leafid in build.TREE_WOOD.values():
        check(logid in BLOCKS, f"TREE_WOOD: '{logid}' diye bir blok yok")
        check(leafid in BLOCKS, f"TREE_WOOD: '{leafid}' diye bir blok yok")
    for sap in build.TREE_WOOD:
        check(sap in BLOCKS, f"TREE_WOOD: '{sap}' diye bir fidan blogu yok")
    # Paletlerde paketin KENDI bloklari da gecebilir (lego_tnt gibi) — onlari
    # uretilen BP/blocks klasorunden dogrula.
    own = {f"stnt:{f[:-5]}" for f in os.listdir(os.path.join(BP, "blocks")) if f.endswith(".json")}
    for t in build.TNTS:
        eff = t["effect"]
        for b in ([eff["block"]] if eff.get("block") else []) + list(eff.get("palette") or []):
            check(b in BLOCKS or b in own, f"TNT {t['id']}: '{b}' diye bir blok yok")
    for it in build.ITEMS:
        a = it.get("action") or {}
        if a.get("effect"):
            check(a["effect"] in EFFECTS, f"item {it['id']}: '{a['effect']}' diye bir etki yok")


# --------------------------------------------------- 4c. RP client entity'leri
def check_client_entities():
    """RP/entity/*.json'daki geometry / doku / animasyon adlari cozuluyor mu?

    Paketin kendi mob'lari icin kimlikler stnt_ onekiyle yeniden adlandiriliyor
    (ozgun paket de kuruluysa ad cakismasin diye). Tek bir yerde degistirmeyi
    unutmak modeli ya da animasyonu sessizce yok eder.
    """
    shipped_anims = set()
    for p in glob.glob(os.path.join(RP, "animations", "*.json")):
        shipped_anims |= set(jload(p).get("animations", {}))
    for p in sorted(glob.glob(os.path.join(RP, "entity", "*.json"))):
        name = os.path.basename(p)
        if name == "player.json":
            continue                      # morph tablosu 3d'de ayrica denetleniyor
        d = jload(p)["minecraft:client_entity"]["description"]
        for slot, gid in d.get("geometry", {}).items():
            check(gid in GEOS or gid in OWN_GEOS,
                  f"{name} geometry.{slot}: '{gid}' ne vanilla'da var ne RP'de ship ediliyor")
        for slot, tex in d.get("textures", {}).items():
            check(tex in TEXS or tex in OWN_TEXS,
                  f"{name} textures.{slot}: '{tex}' ne vanilla'da var ne RP'de ship ediliyor")
        for slot, mat in d.get("materials", {}).items():
            check(mat in MATS or mat in EXTRA_MATS, f"{name} materials.{slot}: '{mat}' yok")
        for slot, aid in d.get("animations", {}).items():
            # Vanilla animasyon adlarinin listesi elimizde yok; kendi
            # onekimizle baslayanlar ship EDILMIS olmali.
            if aid.startswith("animation.stnt_"):
                check(aid in shipped_anims,
                      f"{name} animations.{slot}: '{aid}' RP'de ship edilmiyor")
        for slot, sid in d.get("sound_effects", {}).items():
            check(sid in SOUNDS, f"{name} sound_effects.{slot}: '{sid}' diye bir ses yok")
        for slot, pid in d.get("particle_effects", {}).items():
            check(pid in PARTICLES, f"{name} particle_effects.{slot}: '{pid}' diye bir parcacik yok")
        # scripts.animate icindeki her ad animations tablosunda tanimli mi?
        for step in d.get("scripts", {}).get("animate", []):
            key = list(step)[0] if isinstance(step, dict) else step
            check(key in d.get("animations", {}),
                  f"{name} scripts.animate: '{key}' animations tablosunda yok")


# ------------------------------------------------ 4d. paket butunlugu
# Ayni gorunmesi BILEREK istenen dokular. Kilik degistirme bir ozellik:
# Gizli TNT'nin ipucu "Cam kiliginda" diyor, Yanlis Altin Plaka'nin ipucu
# "Altin plaka gibi gorunur" diyor. Listede olmayan bir tekrar hatadir.
DISGUISES = [
    {"stnt_gizli_tnt", "stnt_cam_tnt"},
    {"stnt_right_golden_plate", "stnt_wrong_golden_plate"},
]


def check_guide(js):
    """Rehber, paketteki HER seyi bir kez gostermeli.

    Rehber cocugun "bu pakette neler var" sorusuna bakabilecegi tek yer:
    Bedrock'ta ozel esyanin tooltip'i yok. Bir kayit listeden dusunce hicbir
    hata cikmaz, o sey oyunda yalnizca envanterde bir ikon olarak kalir ve ne
    yaptigi hic okunamaz.
    """
    m = re.search(r"const GUIDE = (\[[\s\S]*?\]);", js)
    check(m is not None, "main.js icinde GUIDE yok — rehber verisi gecmemis")
    if not m:
        return
    guide = json.loads(m.group(1))
    listelenen = [i for g in guide for i in g["ids"]]
    check(len(listelenen) == len(set(listelenen)), "rehberde ayni kayit iki kez var")

    hepsi = [r['id'] for r in build.TNTS + build.ITEMS + build.BLOCKS]
    for rid in hepsi:
        check(rid in listelenen, f"rehberde '{rid}' yok — oyunda ne yaptigi okunamaz")
    for rid in listelenen:
        check(rid in hepsi, f"rehberde olmayan bir sey listelenmis: '{rid}'")

    # Ad ve aciklama olmadan kayit bos bir dugme olur.
    for name in ("NAMES", "TIPS"):
        mm = re.search(rf"const {name} = (\{{[\s\S]*?\}});", js)
        check(mm is not None, f"main.js icinde {name} yok")
        if not mm:
            continue
        tablo = json.loads(mm.group(1))
        for rid in listelenen:
            check(rid in tablo and tablo[rid], f"{name}: '{rid}' icin karsilik yok")

    # Form dugmesinde §7 (gri) yazi, acik gri dugme zemininde GORUNMEZ olur:
    # cocuk bos bir dugme gorur, nereye bastigini bilmez (2026-09-29, emulator).
    check('.button("§7' not in js and ".button(`§7" not in js,
          "form dugmesinde §7 renk kodu var — yazi dugme zemininde gorunmez")

    # Eylem cubugundaki ad anahtari: esya 'item.<id>', blok 'tile.<id>.name'.
    # Yanlisini kullanan cubuk cig anahtari basar.
    mi = re.search(r"const ITEM_IDS = new Set\((\[[\s\S]*?\])\);", js)
    check(mi is not None, "main.js icinde ITEM_IDS yok — esya/blok ayrimi yapilamaz")
    if mi:
        check(sorted(json.loads(mi.group(1))) == sorted(i["id"] for i in build.ITEMS),
              "ITEM_IDS listesi build.ITEMS ile ayni degil")
        check("ITEM_IDS.has(s)" in js,
              "ITEM_IDS kullanilmiyor — eylem cubugu esyalarda cig anahtar basar")


def check_recipes():
    """Tarifler: Bedrock hatali bir tarifi sessizce yok sayar, cocuk da masada
    hicbir sey goremez ve bunu bize "calismiyor" diye bile soyleyemez.

    Uc sey tutuluyor:
    (a) Her malzeme gercek bir vanilla esya/blok ya da bizim kendi id'miz.
        Tek harf yazim hatasi tarifi ise yaramaz hale getirir, hicbir yerde
        hata cikmaz.
    (b) Iki tarif ayni desen+anahtarda olamaz. Bedrock ayni sekle iki sonuc
        baglayamaz; birini yutar, hangisini yuttugu da belli olmaz.
    (c) Tarifi olan her seyin ipucu, tarifi ANLATIYOR olmali; ustelik cumle
        tarifin kendisinden uretilmis olmali (build.recipe_text). Elle yazilan
        cumle tarif degisince sessizce yanlis kalirdi.
    """
    lang = {}
    for kod, kisa in (("tr_TR", "tr"), ("en_US", "en")):
        lang[kisa] = dict(
            satir.split("=", 1)
            for satir in open(os.path.join(BP, f"texts/{kod}.lang"), encoding="utf-8")
            .read().splitlines() if "=" in satir)

    kendi = {"stnt:" + os.path.basename(x)[:-5]
             for x in glob.glob(os.path.join(BP, "items", "*.json")) +
                      glob.glob(os.path.join(BP, "blocks", "*.json"))}
    gorulen = {}
    for path in sorted(glob.glob(os.path.join(BP, "recipes", "*.json"))):
        ad = os.path.basename(path)[:-5]
        r = jload(path)["minecraft:recipe_shaped"]

        for harf, v in r["key"].items():
            iid = v["item"]
            check(iid in ITEM_IDS or iid in BLOCKS or iid in kendi,
                  f"{ad}: '{iid}' diye bir vanilla esya/blok yok")
            check(iid in build.VANILLA or iid in kendi,
                  f"{ad}: '{iid}' icin build.VANILLA'da ad yok — ipucu cumlesi yazilamaz")

        # unlock olmadan tarif, tarif kitabinda hic acilmaz: survival'da cocuk
        # tarifin varligindan haberdar olmaz. Mojang'in kendi tariflerinin
        # hepsinde var (bkz. recipe_unlock).
        kilit = r.get("unlock")
        check(isinstance(kilit, list) and len(kilit) == 1 and "item" in kilit[0],
              f"{ad}: unlock yok ya da bicimi bozuk — tarif kitabinda acilmaz")
        if isinstance(kilit, list) and kilit and "item" in kilit[0]:
            check(kilit[0]["item"] in {v["item"] for v in r["key"].values()},
                  f"{ad}: unlock malzemesi tarifte kullanilmiyor")

        imza = (tuple(r["pattern"]), tuple(sorted((k, v["item"]) for k, v in r["key"].items())))
        check(imza not in gorulen, f"{ad}: {gorulen.get(imza)} ile ayni tarif — biri yutulur")
        gorulen.setdefault(imza, ad)

        # ipucu tarifi anlatiyor mu
        sonuc = r["result"]["item"].split(":", 1)[1]
        tarif = build.RECIPES.get(sonuc) or next(
            (build.tnt_recipe(t) for t in build.TNTS if t['id'] == sonuc), None)
        check(tarif is not None, f"{ad}: tarif dosyasi var ama build tarafinda tanimi yok")
        if tarif is None:
            continue
        for kisa in ("tr", "en"):
            cumle = build.recipe_text(tarif, kisa)
            ipucu = lang[kisa].get(f"stnt.tip.{sonuc}", "")
            check(cumle in ipucu,
                  f"{sonuc}: {kisa} ipucunda tarif cumlesi yok ('{cumle}')")

    # Her esya/blok ya tarifli ya da BILEREK tarifsiz olmali.
    for row in build.ITEMS + build.BLOCKS:
        check(row['id'] in build.RECIPES or row['id'] in build.NO_RECIPE,
              f"{row['id']}: tarifi yok ve NO_RECIPE'te de yazmiyor — "
              f"survival'da hic yapilamaz, kimse fark etmez")
    for rid in build.NO_RECIPE:
        check(rid not in build.RECIPES,
              f"{rid}: hem RECIPES'te hem NO_RECIPE'te")

    # Tersi de tutulmali: tabloda olup dosyaya donusmeyen tarif sessizce kaybolur.
    uretilen = {os.path.basename(x)[:-5] for x in glob.glob(os.path.join(BP, "recipes", "*.json"))}
    for rid in build.RECIPES:
        check(rid in uretilen, f"RECIPES['{rid}'] icin tarif dosyasi uretilmemis")


def check_pack_integrity():
    import hashlib

    # (a) Envanter ikonlari benzersiz olmali. Ayni ikon iki esyada = cocuk
    # hangisinin ne oldugunu ayirt edemez (bir kez yasandi: on pastel kare).
    seen = {}
    for p in sorted(glob.glob(os.path.join(RP, "textures", "items", "*.png"))):
        h = hashlib.md5(open(p, "rb").read()).hexdigest()
        name = os.path.basename(p)[:-4]
        check(h not in seen, f"ikon tekrari: {name} ile {seen.get(h)} ayni goruntu")
        seen.setdefault(h, name)

    # (b) Blok dokulari: ayni goruntu yalniz AYNI blogun yuzleri arasinda ya da
    # bilerek kilik degistirenlerde olabilir.
    faces = {}
    for p in sorted(glob.glob(os.path.join(RP, "textures", "blocks", "*.png"))):
        h = hashlib.md5(open(p, "rb").read()).hexdigest()
        faces.setdefault(h, []).append(os.path.basename(p)[:-4])
    for group in faces.values():
        if len(group) < 2:
            continue
        base = {re.sub(r"_(top|bottom|side)$", "", g) for g in group}
        if len(base) < 2:
            continue                      # ayni blogun iki yuzu — normal
        allowed = any(base <= d for d in DISGUISES)
        # Yalnizca YAN yuz cakismasi ciddidir: envanterde ve dunyada gorulen o.
        sides = {g for g in group if g.endswith("_side")}
        check(allowed or len(sides) < 2,
              f"iki blogun yan yuzu ayni: {sorted(sides)} — envanterde ayirt edilemez")

    # (c) Butun PNG'ler gecerli mi
    for p in glob.glob(os.path.join(RP, "textures", "**", "*.png"), recursive=True):
        d = open(p, "rb").read()
        check(d[:8] == b"\x89PNG\r\n\x1a\x0a"[:8] and d[12:16] == b"IHDR",
              f"bozuk PNG: {os.path.relpath(p, RP)}")

    # (d) Dil dosyalari: tekrar eden anahtar sessizce sonuncuyu kazandirir;
    # iki dil arasindaki fark oyunda ham anahtar gosterir.
    langs = {}
    for lang in ("tr_TR", "en_US"):
        ks = []
        for line in open(os.path.join(RP, "texts", f"{lang}.lang"), encoding="utf-8"):
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                ks.append(line.split("=", 1)[0])
        for k in {k for k in ks if ks.count(k) > 1}:
            check(False, f"{lang}.lang: '{k}' anahtari birden fazla")
        langs[lang] = set(ks)
    for k in sorted(langs["tr_TR"] - langs["en_US"]):
        check(False, f"en_US.lang'da eksik anahtar: {k}")
    for k in sorted(langs["en_US"] - langs["tr_TR"]):
        check(False, f"tr_TR.lang'da eksik anahtar: {k}")

    # (e) Ayni gorunen ad: envanterde iki farkli sey ayni yaziyi tasimamali.
    for lang in ("tr_TR", "en_US"):
        names = {}
        for line in open(os.path.join(RP, "texts", f"{lang}.lang"), encoding="utf-8"):
            ad_satiri = (line.startswith("tile.") and ".name=" in line) or \
                        (line.startswith("item.stnt:") and ".name=" not in line)
            if ad_satiri:
                k, v = line.strip().split("=", 1)
                check(v not in names, f"{lang}: '{v}' adi hem {names.get(v)} hem {k}")
                names.setdefault(v, k)

    # (f) Manifest capraz referanslari. BP'nin bagimlilik uuid'i RP'nin header
    # uuid'i degilse Minecraft kaynak paketini HIC yuklemez ve her sey mor-siyah
    # kare olur; surumler ayrisirsa "bagimlilik bulunamadi" der.
    bpm = jload(os.path.join(BP, "manifest.json"))
    rpm = jload(os.path.join(RP, "manifest.json"))
    deps = [d for d in bpm.get("dependencies", []) if "uuid" in d]
    check(any(d["uuid"] == rpm["header"]["uuid"] for d in deps),
          "BP bagimliligi RP header uuid'ini gostermiyor")
    for d in deps:
        if d["uuid"] == rpm["header"]["uuid"]:
            check(d["version"] == rpm["header"]["version"],
                  f"BP bagimlilik surumu {d['version']} != RP header {rpm['header']['version']}")
    uuids = [bpm["header"]["uuid"], rpm["header"]["uuid"]] + \
            [m["uuid"] for m in bpm["modules"] + rpm["modules"]]
    check(len(uuids) == len(set(uuids)), "manifest uuid'lerinden ikisi ayni")

    # (g) Yaratici menu grubu. Grubu olmayan bir esya menude HICBIR YERDE
    # gorunmez — cocuk yeni esyayi bulamaz ve "eklenmemis" sanir. Grup adinin
    # dil karsiligi da olmali, yoksa sekme ham anahtar yazar.
    # Istisna: build.py'de hidden=True denen bloklar (cakmakla yakilan atesler)
    # ve esyalar (Tutulan Blok) BILEREK menude yok; onlar icin dogru olan
    # "none" kategorisi.
    hidden = {(k, b["id"]) for k, rows in (("minecraft:block", build.BLOCKS),
                                          ("minecraft:item", build.ITEMS))
              for b in rows if b.get("hidden")}
    groups = set()
    for p in glob.glob(os.path.join(BP, "items", "*.json")) + glob.glob(os.path.join(BP, "blocks", "*.json")):
        kind = "minecraft:item" if os.sep + "items" + os.sep in p else "minecraft:block"
        desc = jload(p)[kind]["description"]
        mc = desc.get("menu_category")
        if (kind, os.path.basename(p)[:-5]) in hidden:
            check(bool(mc and mc.get("category") == "none"),
                  f"{os.path.basename(p)}: hidden ama menu kategorisi 'none' degil")
            continue
        check(bool(mc and mc.get("group")),
              f"{os.path.basename(p)}: yaratici menu grubu yok, menude gorunmez")
        if mc and mc.get("group"):
            groups.add(mc["group"])
    for lang in ("tr_TR", "en_US"):
        text = open(os.path.join(RP, "texts", f"{lang}.lang"), encoding="utf-8").read()
        for g in sorted(groups):
            check(f"{g}=" in text, f"{lang}.lang: '{g}' grup adinin karsiligi yok")

    # (h) Tarif kimlikleri gercek mi
    own = {"stnt:" + os.path.basename(p)[:-5]
           for p in glob.glob(os.path.join(BP, "items", "*.json")) +
                    glob.glob(os.path.join(BP, "blocks", "*.json"))}
    for p in sorted(glob.glob(os.path.join(BP, "recipes", "*.json"))):
        d = jload(p)
        r = d.get("minecraft:recipe_shaped") or d.get("minecraft:recipe_shapeless") or {}
        ids = []
        res = r.get("result")
        if isinstance(res, dict):
            ids.append(res.get("id") or res.get("item"))
        for v in (r.get("key") or {}).values():
            ids.append(v.get("item") if isinstance(v, dict) else v)
        for i in ids:
            if not i:
                continue
            check(i in own or i in BLOCKS or i.startswith("minecraft:"),
                  f"{os.path.basename(p)}: '{i}' diye bir sey yok")


# ------------------------------------------------------- 4b. ipucu sozlesmesi
def check_tooltip_contract(js):
    """CLAUDE.md: ipucu bir sozlesmedir. Yeni esyalarin ipucundaki sayilar
    davranistan turetilmis olmali, elle yazilmis olmamali."""
    # "N blok yaricap" yazan her ipucu gercek yaricapi yazmali. Dort TNT'de
    # metin kodun ilerisindeydi (30 yaziyordu, kod 14/18/20 yapiyordu) — cocuk
    # ipucuna gore konumlaniyor, bu yuzden sayi sozlesmenin parcasi.
    rad = re.compile(r"(\d+)\s*blok\s*yarıçap", re.I)
    for row in build.TNTS + build.ITEMS:
        spec = row.get("effect") or row.get("action") or {}
        for m in rad.finditer(row.get("trtip", "")):
            check(int(m.group(1)) == spec.get("radius"),
                  f"{row['id']}: ipucu {m.group(1)} blok yaricap diyor, kod {spec.get('radius')}")

    # Lego Robot takimsizken oyunculara lazer atar ve yumruk vurur; Takim Asasi
    # ile takima alininca hicbir oyuncuya saldirmaz, yalniz canavarlarla savasir
    # (1.69.0). 1.68.0'in ipucu saldiriyi hic soylemiyordu; ipucu sozlesmesinde
    # eksik soz de hatadir. Iki dilde ikisi de yazmali. Takim Asasi'nin kendi
    # ipucu "takimdakiler sana yine vurur" der; robotun istisna oldugunu da.
    for it in build.ITEMS:
        if it.get("spawn") == "stnt:lego_robot":
            check("sana saldırır" in it["trtip"] and "Takım Asası" in it["trtip"]
                  and "hiçbir oyuncuya saldırmaz" in it["trtip"] and "canavarlarla savaşır" in it["trtip"],
                  f"{it['id']}: ipucu robotun sana saldirdigini ya da takimdayken oyunculara saldirmayip canavarlarla savastigini soylemiyor")
            check("attacks you" in it["entip"] and "Team Wand" in it["entip"]
                  and "never attacks players" in it["entip"] and "fights only monsters" in it["entip"],
                  f"{it['id']}: ingilizce ipucu saldiriyi ya da takimdaki robotun yalniz canavarlarla savastigini soylemiyor")
        if it["id"] == "takim_asasi":
            check("Lego Robot" in it["trtip"] and "hiçbir oyuncuya saldırmaz" in it["trtip"]
                  and "Lego Robot" in it["entip"] and "never attacks players" in it["entip"],
                  "takim_asasi: ipucu Lego Robot'un takimda oyunculara saldirmadigini soylemiyor")

    # Takima alinan Lego Robot'un yumrugu: davranis dosyasinda "stnt:dost_ol"
    # olayi "stnt:dost" grubunu ekler; grubun hedefi YALNIZ canavar ailesi ve
    # takimlilar (TAKIMLI_TAG) haric. Takimsiz robot oyunculari hedefler.
    # Lazerin ayni kurali betikte, simulasyonda (senaryo 53d) sinanir.
    robot_path = os.path.join(BP, "entities", "lego_robot.json")
    if check(os.path.exists(robot_path), "lego_robot.json yok"):
        ent = json.load(open(robot_path, encoding="utf-8"))["minecraft:entity"]
        props = ent["description"].get("properties", {})
        check(props.get("stnt:takimli", {}).get("type") == "bool",
              "lego_robot: stnt:takimli ozelligi yok (betik dost halini buradan okur)")
        ev = ent.get("events", {}).get("stnt:dost_ol", {})
        check(ev.get("set_property", {}).get("stnt:takimli") is True
              and "stnt:dost" in ev.get("add", {}).get("component_groups", []),
              "lego_robot: stnt:dost_ol olayi stnt:dost grubunu eklemiyor ya da ozelligi yazmiyor")
        check(ev.get("reset_target") == {},
              "lego_robot: stnt:dost_ol eldeki hedefi birakmiyor (reset_target yok) — robot o oyuncuyu kovalamayi surdurur")
        def hedef_aileleri(nat):
            # nearest_attackable_target'in "is_family other" == degerleri + takim haric mi
            fams, haric = set(), False
            def gez(f):
                nonlocal haric
                if isinstance(f, list):
                    for x in f: gez(x)
                elif isinstance(f, dict):
                    if f.get("test") == "is_family" and f.get("subject") == "other" \
                            and f.get("operator", "==") in ("==", "equals"):
                        fams.add(f.get("value"))
                    for k, v in f.items():
                        if k == "none_of":
                            if any(isinstance(x, dict) and x.get("test") == "has_tag"
                                   and x.get("value") == build.TAKIMLI_TAG for x in v):
                                haric = True
                        if isinstance(v, (list, dict)) and k != "none_of":
                            gez(v)
            for t in (nat or {}).get("entity_types", []):
                gez(t.get("filters"))
            return fams, haric
        dost = ent.get("component_groups", {}).get("stnt:dost", {}) \
                  .get("minecraft:behavior.nearest_attackable_target")
        fams, haric = hedef_aileleri(dost)
        check(fams == {"monster"} and haric,
              f"lego_robot: takimdaki robotun yumrugu yalniz takimsiz canavarlari hedeflemiyor ({sorted(fams)}, takim haric={haric})")
        fams0, _ = hedef_aileleri(ent["components"].get("minecraft:behavior.nearest_attackable_target"))
        check(fams0 == {"player"}, f"lego_robot: takimsiz robot oyunculari hedeflemiyor ({sorted(fams0)})")

    # --- 2026-08-26 denetimi: 70 TNT'nin ipucu ile kodu karsilastirildi, dokuz
    #     yerde ayrildilar. Her bulgu tek TNT'ye degil, GENEL bir kurala
    #     cevrildi ki ayni tuzaga yeni bir TNT dusmesin.
    BLOK_YAZAN = {"transform", "place", "freeze", "break", "tunnel"}
    for t in build.TNTS:
        e = t.get("effect") or {}
        tr, en, tid = t["trtip"], t["entip"], t["id"]

        # (0) Kutuk yikan TNT evin kutuk duvarini da yikar; ipucu bunu soyler.
        if "_log" in (e.get("filter") or []):
            check("duvar" in tr and "walls" in en,
                  f"{tid}: kutuk yikiyor ama ipucu evlerin kutuk duvarlarini soylemiyor")

        # (1) "Söndürür" diyen TNT ates blogunu GERCEKTEN degistirmeli.
        #     onlyAir tek basina ates blogunu atliyordu: soz verilen tek is
        #     yapilmiyordu, cocuk atesin uzerine atip hicbir sey olmuyordu.
        if "söndür" in tr:
            check(e.get("kind") == "place" and (e.get("douses") or not e.get("onlyAir")),
                  f"{tid}: ipucu atesi sondurdugunu soyluyor, kod ates blogunu atliyor")

        # (2) Hava olayi TUM DUNYAYI etkiler — haritanin obur ucundeki kardes
        #     de yagmurda kalir. Sure kisa olmali ve ipucunda yazmali.
        if e.get("weather"):
            check(e.get("weatherTicks", 24000) <= 2400,
                  f"{tid}: {e.get('weatherTicks')} tick hava cok uzun, tum dunyayi etkiliyor")
            check("dakika" in tr and "minute" in en,
                  f"{tid}: dunya havasini degistiriyor ama ipucu suresini yazmiyor")

        # (3) Yildirim yakar ve oldurur. Ipucu bunu yazmadan cagiramaz.
        if e.get("entity") == "minecraft:lightning_bolt" or e.get("weather") == "Thunder":
            check("yakar" in tr and "öldür" in tr,
                  f"{tid}: yildirim cagiriyor ama ipucu yakma/olum riskini yazmiyor")
            check("burns" in en and "kill" in en,
                  f"{tid}: ingilizce ipucu yildirim riskini yazmiyor")

        # (4) End kristali vurulunca buyuk patlar — ipucu uyarmali.
        if e.get("entity") == "minecraft:ender_crystal":
            check("vurursan" in tr, f"{tid}: kristalin patladigi ipucunda yazmiyor")
            check("hitting" in en, f"{tid}: ingilizce ipucu kristal patlamasini yazmiyor")

        # (5) Aninda olduren TNT'de "patlatan haric" iddiasi kodla ayni olmali.
        #     Kodda varsayilan patlatani AYIRIR (exceptIgniter !== false).
        if e.get("kind") == "instakill":
            ayirir = e.get("exceptIgniter") is not False
            check(ayirir == ("hariç" in tr),
                  f"{tid}: kod patlatani {'ayiriyor' if ayirir else 'ayirmiyor'}, ipucu tersini soyluyor")
            check(ayirir == ("except" in en),
                  f"{tid}: ingilizce ipucu patlatan istisnasini yanlis yaziyor")

        # (6) "Çevirir / boyar / kaplar" blok yazan bir is vaat eder. Cizgi TNT
        #     "her yeri deftere cevirir" diyordu ama yalnizca esya sacyordu.
        if any(w in tr for w in ("çevirir", "boyar", "kaplar")):
            check(e.get("kind") in BLOK_YAZAN,
                  f"{tid}: ipucu blok degistirmeyi vaat ediyor ama kind={e.get('kind')} blok yazmiyor")

        # (7) Ipucu ayri bir SES vaat ediyorsa o ses calinmali. Paket her TNT'de
        #     ayni patlama sesini calar; "cingirak sesiyle" bosa cikiyordu.
        if "sesiyle" in tr:
            check(e.get("sound"), f"{tid}: ipucu ayri bir ses vaat ediyor ama spec'te sound yok")

        # (8) Bedrock'ta "Snow" diye bir hava tipi YOK; kar yalnizca soguk
        #     biyomda yagisin gorunusudur. "Kar yağar" diyen ipucu yalan olur.
        check("kar yağar" not in tr, f"{tid}: Bedrock'ta Snow hava tipi yok, kar sozu verilemez")

        # (9) Iki dilin kapsami ayni olmali: TR "herkese" derken EN "players"
        #     diyorsa biri yaniltiyor demektir.
        if e.get("kind") == "heal":
            check("herkese" not in tr,
                  f"{tid}: kod yalnizca oyunculara veriyor, TR ipucu 'herkese' diyor")

    # --- 2026-11-29: ipucu kodun yaptigi yikimi ve sinirlari soylemeli. Her
    #     satir (kimler, TR'de gecmesi gerekenler, EN'de gecmesi gerekenler).
    def soyler(rid, row, tr_words, en_words):
        tr, en = row["trtip"].lower(), row["entip"].lower()
        for w in tr_words:
            check(w.lower() in tr, f"{rid}: ipucu '{w}' demiyor")
        for w in en_words:
            check(w.lower() in en, f"{rid}: ingilizce ipucu '{w}' demiyor")

    for t in build.TNTS:
        e = t.get("effect") or {}
        # Blogu geri donussuz degistiren TNT: sandigi da icindekilerle siler.
        if e.get("kind") == "transform" or (e.get("kind") == "place" and not e.get("onlyAir")):
            soyler(t["id"], t, ("kalıcı", "sandık"), ("permanent", "chest"))
        if e.get("kind") == "heal":
            soyler(t["id"], t, ("Can Artırıcı",), ("Health Booster",))
    blok_sozleri = {
        "owner_chest": (("saklamaz", "kırabilir"), ("stores nothing", "anyone can break")),
        "password_chest": (("saklamaz", "5 elmas", "ekranda görün"),
                           ("stores nothing", "5 diamonds", "on screen")),
        "owner_door": (("4 sn", "kırabilir"), ("4s", "can still break")),
        "portal_end": (("tek yön", "ejderha"), ("one way", "dragon")),
        "fake_tnt": (("yakındaki",), ("nearby",)),
    }
    for blk in build.BLOCKS:
        if blk.get("kind") in blok_sozleri:
            soyler(blk["id"], blk, *blok_sozleri[blk["kind"]])
            if blk.get("kind") == "fake_tnt":
                check("sadece" not in blk["trtip"].lower() and "only you" not in blk["entip"].lower(),
                      f"{blk['id']}: patlama yakindakine de hasar veriyor, ipucu 'sadece sen' diyor")
    for it in build.ITEMS:
        tur = (it.get("action") or {}).get("type")
        if tur in ("laser", "tunnel", "frisbee"):      # setType(air): esya dusmez
            soyler(it["id"], it, ("düşmez", "sandık"), ("no drops", "chest"))
        if it.get("kind") == "tnt_armor":
            soyler(it["id"], it, ("sen de",), ("you can get hurt",))
        if tur == "morph_reset":
            soyler(it["id"], it, ("blok kırar", "ateş"), ("break blocks", "fire"))
        if tur == "team_wand":
            soyler(it["id"], it, ("öldüren",), ("killing blow",))
        if tur == "heal_boost" and it["action"].get("forever"):
            soyler(it["id"], it, ("Temizleyici", "Kalp TNT"), ("Cleanse", "Heart TNT"))
        if it["id"] == "dev_creeper_yumurta":
            soyler(it["id"], it, ("blokları yıkar",), ("breaks blocks",))
    # Yalniz yaratici modda bulunan malzemeyle yapilan seyi ipucu soylemeli.
    yaratici = {"minecraft:bedrock", "minecraft:command_block"}
    for row in build.TNTS + build.ITEMS + build.BLOCKS:
        tarif = build.recipe_of(row["id"]) or {}
        if yaratici & set(tarif.get("key", {}).values()):
            soyler(row["id"], row, ("yaratıcı",), ("creative",))

    for it in build.ITEMS:
        a = it.get("action") or {}
        tip = it["trtip"]
        if a.get("type") == "heal_boost":
            check(str(a["hp"]) in tip, f"item {it['id']}: ipucu {a['hp']} canini yazmiyor")
            if not a.get("forever"):
                check(str(a["seconds"] // 60) in tip, f"item {it['id']}: ipucu sureyi yazmiyor")
        if a.get("type") == "heal_boost":
            # Bedrock'ta efekt amplifier tavani 255. Ustune cikan bir can
            # hedefi sessizce hic uygulanmaz — esya bosa tiklanir.
            check(a["amp"] <= 255,
                  f"item {it['id']}: amplifier {a['amp']} > 255, efekt uygulanmaz")
            check(build.POTION_BASE_HP + 4 * (a["amp"] + 1) == a["hp"],
                  f"item {it['id']}: amp {a['amp']} -> "
                  f"{build.POTION_BASE_HP + 4 * (a['amp'] + 1)} can, ipucu {a['hp']} diyor")
            if a.get("forever"):
                # "Suresiz" bir SOZ: efektin kendisi sonsuz olamaz, tazeleyen
                # bir dongu olmali. Yoksa ipucu yalan soyler.
                check(a["seconds"] == 0, f"item {it['id']}: forever ama seconds {a['seconds']}")
                check("Süresi yok" in tip or "hiç bitmez" in tip,
                      f"item {it['id']}: ipucu suresiz oldugunu yazmiyor")
                check("stnt:hpforever" in js and "FOREVER_PROP" in js,
                      f"item {it['id']}: suresiz isareti betikte yok")
                check(js.count("getDynamicProperty(FOREVER_PROP)") >= 1,
                      f"item {it['id']}: suresiz can tazeleme dongusu yok")
                # Geri alma yolu ipucunda yazmali ve kodda GERCEKTEN olmali.
                check("Temizleyici" in tip, f"item {it['id']}: ipucu geri alma yolunu yazmiyor")
                check(js.count("setDynamicProperty(FOREVER_PROP, undefined)") >= 1,
                      f"item {it['id']}: isareti silen hicbir yol yok — geri alinamaz")
        if it.get("unbreakable"):
            comps = jload(os.path.join(BP, "items", f"{it['id']}.json"))["minecraft:item"]["components"]
            check("minecraft:durability" not in comps,
                  f"item {it['id']}: kirilmaz denmis ama dayaniklilik bileseni duruyor")
            check("kırılmaz" in tip or "eskimez" in tip,
                  f"item {it['id']}: ipucu kirilmaz oldugunu yazmiyor")
        if a.get("type") == "rename":
            check(str(a["maxLen"]) in tip, f"item {it['id']}: ipucu {a['maxLen']} harf sinirini yazmiyor")
        # Dayanikliligi olan esya kullanim sayisini yazmali; sayi bilesenle ayni olmali.
        if it.get("durability"):
            check(f"{it['durability']} kullanım" in tip,
                  f"item {it['id']}: ipucu {it['durability']} kullanim yazmiyor")
            comps = jload(os.path.join(BP, "items", f"{it['id']}.json"))["minecraft:item"]["components"]
            check(comps.get("minecraft:durability", {}).get("max_durability") == it["durability"],
                  f"item {it['id']}: dayaniklilik bileseni ipucuyla ayni degil")
            # "Tamir buyusu basilabilir" sozu enchantable bileseni ister; onsuz
            # ors HICBIR buyuyu kabul etmez ve soz bosa cikar.
            if "Tamir" in tip:
                check("minecraft:enchantable" in comps,
                      f"item {it['id']}: ipucu Tamir buyusu diyor ama esya enchantable degil")
        if a.get("type") == "ender_fire":
            # Uc hedef turu de ipucunda olmali (agirliklari build.ENDER_FIRE'da);
            # Nether atesleri yakar, bu da yazmali.
            for w in ("Ender Ateşi", "ruh ateşi", "turuncu", "yakar"):
                check(w in tip, f"item {it['id']}: ipucu '{w}' demiyor")
            for w in ("Ender Fire", "soul fire", "orange", "burn"):
                check(w in it["entip"], f"item {it['id']}: ingilizce ipucu '{w}' demiyor")
            check(build.ENDER_FIRE["ender"] > build.ENDER_FIRE["soul"] > build.ENDER_FIRE["fire"],
                  f"item {it['id']}: agirlik sirasi ipucunun 'cogunlukla/bazen/cok seyrek' sirasiyla celisiyor")
            check("EF.cooldown" in js and "tickingarea add" in js,
                  f"item {it['id']}: ates dongusunde bekleme suresi ya da Nether yuklemesi yok")
        if a.get("type") == "gold_fire":
            for w in ("altın bloğuna çevirir", "sönmez", "yayılmaz", "yanar"):
                check(w in tip, f"item {it['id']}: ipucu '{w}' demiyor")
            for w in ("block of gold", "never goes out", "never spreads", "burns"):
                check(w in it["entip"], f"item {it['id']}: ingilizce ipucu '{w}' demiyor")
            # "Sonmez": ates blogunun zamanlanmis bir sondurme yolu OLMAMALI.
            check("GOLD_FIRE_ID" in js and 'scheduleRemoval("stnt:altin_atesi"' not in js,
                  f"item {it['id']}: altin ates icin sondurme yolu var, ipucu sonmez diyor")
        if a.get("type") == "sonic":
            check(str(a["range"]) in tip, f"item {it['id']}: ipucu {a['range']} blok menzili yazmiyor")
        if a.get("type") == "mega_tree":
            check(str(a["height"]) in tip, f"item {it['id']}: ipucu govde boyunu yazmiyor")
        if a.get("type") == "dragon_breath":
            # Bedrock'ta 1 kalp = 2 hasar. "bir bir gitsin" -> hasar CIFT olmali,
            # yoksa yarim kalpler gider ve ipucu yalan soyler.
            check(a["damage"] % 2 == 0,
                  f"item {it['id']}: hasar {a['damage']} tek sayi -> yarim kalp goturur")
            check(f"{a['damage'] // 2} kalb" in tip,
                  f"item {it['id']}: ipucu {a['damage'] // 2} kalbi yazmiyor")
            check(str(a["radius"]) in tip, f"item {it['id']}: ipucu {a['radius']} blok yaricapi yazmiyor")
            check(str(a["seconds"]) in tip, f"item {it['id']}: ipucu {a['seconds']} saniyeyi yazmiyor")
            check(a["pulse"] % 20 == 0, f"item {it['id']}: pulse {a['pulse']} tam saniye degil")
    for blk in build.BLOCKS:
        if blk.get("kind") == "anvil":
            check("TÜKENMEZ" in blk["trtip"] and "UNENDING" in blk["entip"],
                  f"blok {blk['id']}: ipucu tukenmezligi buyuk harfle vurgulamiyor")
            # Isaret lore'da; dongu onu okuyup yigini doldurmali ve onarmali.
            check("getLore().includes(UN.mark)" in js, f"blok {blk['id']}: betik lore isaretini okumuyor")
            check("it.amount = it.maxAmount" in js and "d.damage = 0" in js,
                  f"blok {blk['id']}: betik yigini doldurmuyor ya da onarmiyor")
        if blk.get("kind") == "explosive_sand":
            # "TNT gibi patlar" -> guc vanilla TNT'ninki (4) olmali. Guc bir
            # kez "cocuklar icin yumusatilirsa" ipucu yalan soyler. Blok
            # kirdigini hem ipucu soylemeli hem kod yapmali; kirilinca esya
            # dusurmemeli (dusurse tuzak, kazani odullendirir).
            pw = js_const(js, "KUM_POWER")
            check(pw == 4, f"blok {blk['id']}: KUM_POWER {pw}, TNT gucunde degil; ipucu 'TNT gibi' diyor")
            check("TNT gibi" in blk["trtip"] and "like TNT" in blk["entip"],
                  f"blok {blk['id']}: ipucu TNT gucunu soylemiyor")
            check("Blokları yıkar" in blk["trtip"] and "Breaks blocks" in blk["entip"],
                  f"blok {blk['id']}: ipucu blok yiktigini soylemiyor")
            check("createExplosion(c, KUM_POWER, { breaksBlocks: true, causesFire: false })" in js,
                  f"blok {blk['id']}: betik blok kiran, ates yakmayan patlama uretmiyor")
            comps = jload(os.path.join(BP, "blocks", f"{blk['id']}.json"))["minecraft:block"]["components"]
            check(comps.get("minecraft:loot") == "loot_tables/empty.json",
                  f"blok {blk['id']}: kirilinca esya dusuruyor, tuzak geri kazanilir")
            # Zincir: patlama olayi (F3) kumu kuyruga almali ve ipucu bunu
            # soylemeli — cocuk kum tarlasinin yanina TNT koyunca ne olacagini
            # ipucundan ogrenir.
            check("kumChain(dim, b.location)" in js,
                  f"blok {blk['id']}: patlama olayi kumu zincire almiyor")
            check("zincirleme" in blk["trtip"] and "chain" in blk["entip"],
                  f"blok {blk['id']}: kod zincirleme patlatiyor ama ipucu zinciri soylemiyor")
    # Lego: cikintilar geometride olmali. Doku duz govde oldugu icin geometri
    # duserse blok duz bir renkli kup olur ve "Lego" adi bosa cikar.
    legos = [b for b in build.BLOCKS if b.get("kind") == "lego"]
    if legos:
        geo = jload(os.path.join(RP, "models", "blocks", "stnt_lego.geo.json"))["minecraft:geometry"][0]
        cubes = [c for bone in geo["bones"] for c in bone["cubes"]]
        studs = [c for c in cubes if c["origin"][1] >= 16 and c["size"][1] > 0]
        check(len(studs) == 4, f"Lego geometrisi: ustte 4 cikinti olmali, {len(studs)} var")
        for blk in legos:
            comps = jload(os.path.join(BP, "blocks", f"{blk['id']}.json"))["minecraft:block"]["components"]
            check(comps.get("minecraft:geometry") == "geometry.stnt_lego",
                  f"blok {blk['id']}: Lego cikintisiz (geometry.stnt_lego bagli degil)")
    # Portal kemerleri: 2 blok yuksekliginde (alt + ust) 3B kemer + saydam donen girdap + yon donusu.
    portals = [b for b in build.BLOCKS if b.get("kind") == "portal_block"]
    if portals:
        for suffix in ("lower", "upper"):
            pgeo_path = os.path.join(RP, "models", "blocks", f"stnt_portal_{suffix}.geo.json")
            if check(os.path.exists(pgeo_path), f"stnt_portal_{suffix}.geo.json yok"):
                pgeo = jload(pgeo_path)["minecraft:geometry"][0]
                pcubes = [c for bone in pgeo["bones"] for c in bone["cubes"]]
                xs = [c["origin"][0] for c in pcubes] + [c["origin"][0] + c["size"][0] for c in pcubes]
                ys = [c["origin"][1] for c in pcubes] + [c["origin"][1] + c["size"][1] for c in pcubes]
                zs = [c["origin"][2] for c in pcubes] + [c["origin"][2] + c["size"][2] for c in pcubes]
                check(max(xs) - min(xs) <= 30 and max(ys) - min(ys) <= 16 and max(zs) - min(zs) <= 30,
                      f"portal_{suffix} geometrisi blok sinirini asiyor")
                mats = {f.get("material_instance") for c in pcubes if isinstance(c.get("uv"), dict)
                        for f in c["uv"].values() if isinstance(f, dict)}
                check({"frame", "vortex"} <= mats, f"portal_{suffix} geometrisi frame/vortex slotlari eksik: {mats}")
        terrain = jload(os.path.join(RP, "textures", "terrain_texture.json"))["texture_data"]
        for blk in portals:
            bdef = jload(os.path.join(BP, "blocks", f"{blk['id']}.json"))["minecraft:block"]
            comps = bdef["components"]
            check(comps.get("minecraft:geometry") == "geometry.stnt_portal_lower",
                  f"portal {blk['id']}: 3B portal geometrisi bagli degil")
            check("stnt:upper" in bdef["description"].get("states", {}),
                  f"portal {blk['id']}: 2 blokluk stnt:upper durumu yok")
            mi = comps.get("minecraft:material_instances", {})
            check(mi.get("vortex", {}).get("render_method") == "blend",
                  f"portal {blk['id']}: girdap saydam (blend) degil")
            check(mi.get("frame", {}).get("texture") in terrain,
                  f"portal {blk['id']}: cerceve dokusu terrain_texture.json'da yok")
            check(comps.get("minecraft:collision_box") is False,
                  f"portal {blk['id']}: icinden gecilemiyor")
            check(comps.get("minecraft:light_dampening") == 0,
                  f"portal {blk['id']}: isigi kesiyor")
            perms = bdef.get("permutations", [])
            check(len(perms) == 5, f"portal {blk['id']}: 4 yon + 1 ust yari permutasyonu (5) yok")
            check(any(p.get("components", {}).get("minecraft:geometry") == "geometry.stnt_portal_upper" for p in perms),
                  f"portal {blk['id']}: ust yari geometrisi permutasyonda yok")


# ---------------------------------------------------------------- 5. mega agac
def check_tree(js):
    """Ipucu metnindeki olculer ile betigin gercekten kurdugu agac ayni mi."""
    cy1_js = re.search(r"const cy1 = H \+ Math\.round\(CR \* ([0-9.]+)\);", js)
    check(bool(cy1_js), "megaTree: cy1 formulu bulunamadi (ipucu ile karsilastirilamadi)")
    if cy1_js:
        expect = build.TREE_H + round(build.TREE_CROWN * float(cy1_js.group(1)))
        check(expect == build.TREE_TOP,
              f"mega agac: ipucu {build.TREE_TOP} blok diyor, betik {expect} blok kuruyor")
    it = [i for i in build.ITEMS if i["id"] == "mega_gubre"][0]
    check(str(build.TREE_TOP) in it["trtip"] and str(2 * build.TREE_CROWN + 1) in it["trtip"],
          "mega agac: ipucu yukseklik/genislik sayilarini yazmiyor")
    check(it["action"]["perTick"] <= 800,
          f"mega agac: tick basina {it['action']['perTick']} blok — tablette takilir")


# ------------------------------------------------------------------ 6. duruslar
# Kolun nereye dustugu hicbir kimlik/dosya denetiminde gorunmez; ancak modeli
# GORUNCE anlasilir. mutant_warden'in ozgun bind pozunda iki on kol govdenin
# orta cizgisinde, bel altinda birlesiyordu — cocuklarin ekraninda edepsiz
# duruyordu. Omuzlara 15 derece disa aci verildi. Bu denetim onu kilitler:
# kutu koordinatlari yeniden hesaplanip "edepsiz kutu"ya giren var mi bakilir.
POSE_MODELS = {
    # model dosyasi: (kemikler, edepsiz kutu x0,x1,y0,y1,z0,z1)
    "mutant_warden.geo.json": (("right_arm", "left_arm"), (-6, 6, -4, 20, -16, 6)),
}


def _cube_box(bone, cube, pose):
    piv = cube.get("pivot", bone.get("pivot", [0, 0, 0]))
    m = pose.rot_matrix(*cube["rotation"]) if cube.get("rotation") else None
    faces = pose.cube_faces(cube["origin"], cube["size"], piv, m)
    if any(bone.get("rotation") or [0, 0, 0]):
        bm = pose.rot_matrix(*bone["rotation"])
        bp = bone.get("pivot", [0, 0, 0])
        faces = [[pose.rot_about(p, bp, bm) for p in f] for f in faces]
    pts = [p for f in faces for p in f]
    return tuple(fn(p[i] for p in pts) for i in range(3) for fn in (min, max))


def check_poses():
    spec = importlib.util.spec_from_file_location(
        "pose_render", os.path.join(HERE, "pose_render.py"))
    pose = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(pose)
    for fname, (bone_names, rude) in POSE_MODELS.items():
        path = os.path.join(BEDROCK, "custom", fname)
        if not check(os.path.exists(path), f"poz: {fname} yok"):
            continue
        geo = json.load(open(path, encoding="utf-8"))["minecraft:geometry"][0]
        bones = {b["name"]: b for b in geo["bones"]}
        for bname in bone_names:
            if not check(bname in bones, f"poz: {fname} icinde {bname} kemigi yok"):
                continue
            bone = bones[bname]
            for i, cube in enumerate(bone.get("cubes", [])):
                bx = _cube_box(bone, cube, pose)
                # Kutuya DEGMEK degil, ICINE GIRMEK aranir. Omuz kutusu koseyi
                # yarim birim siyiriyor; bu bir durus hatasi degil. Esik her
                # eksende 2 birim (1/8 blok) — gercek hata 6 x 22 x 20 birim
                # girmisti, iki tarafa da genis pay var.
                pen = [min(bx[2 * k + 1], rude[2 * k + 1]) - max(bx[2 * k], rude[2 * k])
                       for k in range(3)]
                hit = all(p >= 2.0 for p in pen)
                check(not hit,
                      f"poz: {fname} {bname}#{i} bacak arasi kutusuna giriyor "
                      f"— x[{bx[0]:.1f}..{bx[1]:.1f}] y[{bx[2]:.1f}..{bx[3]:.1f}] "
                      f"z[{bx[4]:.1f}..{bx[5]:.1f}]")


# ------------------------------------------------------ 7. oyuncunun kontrolu
def check_player_control(js):
    """Oyuncunun elinden HAREKET KONTROLUNU alan hicbir sey kalmamali.

    Kucultme/Buyutme POV kamerasi 'minecraft:free' kamerayi her tick surer.
    Bedrock'ta ilk-sahis goz yuksekligini oynatmanin baska yolu yok. Ama yanlis
    surulurse oyun oynanmaz hale gelir ve Bedrock bunun icin HATA VERMEZ; ancak
    tablette fark edilir. v1.40.0'da uc sey birden yanlisti, ucu de burada
    kilitli:
      - konum p.location + sabit 1.62 idi -> comelince goz inmiyordu,
      - easing yoktu -> kamera saniyede 20 kez zipliyordu,
      - one oteleme yoktu -> kamera oyuncunun kendi kafasinin icinde, ekran
        siyah.
    Ayrica hareketi gercekten kilitleyen sey /inputpermission'dir; serbest
    kamera tek basina kilitlemez. O yuzden inputpermission YASAK."""
    # YORUMLAR ATILIR. Bu denetimlerin hepsi bir kez yorum satirina takildi:
    # bloktaki aciklama "getHeadLocation() ile" yaziyor, kod onu kullanmasa da
    # kelime dosyada duruyor ve denetim bos geciyordu. Denetim KODA bakmali.
    # (Blokta // iceren metin sabiti yok; olsaydi bu kesme yanlis olurdu.)
    def kodu(metin):
        return "\n".join(satir.split("//")[0] for satir in metin.splitlines())

    kod = kodu(js)
    cam = re.search(r"POV kamerasi[\s\S]*?\}, 1\);", js)
    check(bool(cam), "POV kamerasi blogu main.js'te bulunamadi")
    blok = kodu(cam.group(0)) if cam else ""
    check("p.getHeadLocation()" in blok,
          "POV kamerasi goz yuksekligini getHeadLocation()'dan almiyor "
          "— comelince goz inmez")
    check("easeOptions" in blok,
          "POV kamerasi easing'siz suruluyor — kamera saniyede 20 kez zipliyor")
    check("SIZE_CAM_FWD[sz]" in blok,
          "POV kamerasi one otelenmiyor — kamera oyuncunun kafasinin icinde, "
          "ekran siyah olur")
    # Oteleme iki sinirin ARASINDA olmali: kafanin on yuzunun ilerisinde
    # (yoksa kendi modelinin icinde kalir) ve carpisma kutusunun gerisinde
    # (yoksa duvara dayaninca blogun icinde kalir). Ikisi de ekrani siyah yapar.
    for i, (olcek, cw, _ch) in build.SIZE_TABLE.items():
        fwd = build.SIZE_CAM_FWD[i]
        check(0.25 * olcek < fwd < cw / 2,
              f"kademe {i}: kamera otelemesi {fwd} — kafa on yuzu "
              f"{0.25 * olcek:.3f} ile carpisma kutusu {cw / 2:.3f} arasinda degil")
    check(not re.search(r"inputpermission|inputPermissions", kod, re.I),
          "main.js inputpermission kullaniyor — oyuncunun hareketini kilitler")
    check("camera.clear" in kod,
          "kamerayi birakan camera.clear() cagrisi yok — normal boyuta donen "
          "oyuncu scripted kamerada kalir")
    # Kucultmenin GORUNUR karsiligi tek blokluk bosluga girebilmektir. Bunun
    # icin carpisma yuksekligi 1.0'in ALTINDA olmali; tam 1.00 sinirda kalip
    # calismiyordu.
    check(build.SIZE_TABLE[1][2] < 1.0,
          f"kademe 1 carpisma yuksekligi {build.SIZE_TABLE[1][2]} — tek blokluk "
          "bosluga girilemez")
    # Blok kirmayan bir patlama cocugun ekraninda SESTEN ibarettir: patlama
    # oyuncunun ayagi dibinde olusur, hasar geri konur, ortada iz kalmaz.
    for m in build.MORPHS:
        if m.get("act") == "explode":
            check(m.get("pow", {}).get("breaks"),
                  f"morph {m['key']}: patlamasi blok kirmiyor — cocuk yalnizca "
                  "patlama sesi duyar, hicbir sey olmaz")
    # Slowness amp >= 6 hareket hizini SIFIRLAR. Iki yerde bilerek kullanilir
    # (Buz TNT, Dondurucu) ve ikisi de ipucunda "dondurur" der. Ucuncusu
    # cikarsa bilerek eklenmis olmali.
    donma = re.findall(r'addEffect\("slowness",[^)]*amplifier:\s*(\d+)', js)
    check(sum(1 for a in donma if int(a) >= 6) <= 2,
          f"slowness amplifier>=6 (tam felc) {sum(1 for a in donma if int(a) >= 6)} "
          "yerde — ipucu 'dondurur' demeyen bir yere eklenmis olabilir")
    # Buz TNT'nin dondurmasi YARICAPLA sinirli olmali; sinirsiz hali dunyanin
    # obur ucundaki kardesi sebepsiz 30 saniye kilitliyordu.
    freeze = re.search(r'case "freeze": \{[\s\S]*?getPlayers\(([^)]*)\)', js)
    check(bool(freeze) and "maxDistance" in freeze.group(1),
          "Buz TNT dondurmasi yaricapla sinirli degil (dunyadaki herkesi donduruyor)")


# ------------------------------------------------------------------ 8. ikonlar
# Bir ikonun arkaplaninin boyali kalmasi ya da hic cizilmemis olmasi baska
# hicbir denetimde gorunmez — ancak envanterde bakinca anlasilir.
# Gozle bakmak icin: python3 bedrock/tools/icon_sheet.py
def check_icons():
    # Okuyucu build.read_png; icon_sheet.py'nin read_png'si de odur. Eskiden
    # icon_sheet yukleniyordu, o da build.py'yi IKINCI kez derleyip
    # calistiriyordu (her check_pack kosusunda ~0.06 s).
    for it in build.ITEMS:
        p = os.path.join(RP, "textures", "items", f"stnt_{it['id']}.png")
        if not check(os.path.exists(p), f"ikon: {it['id']} dosyasi yok"):
            continue
        w, h, px = build.read_png(p)
        cizili = sum(1 for row in px for c in row if c[3] > 0)
        # Bos ikon = SYMBOL_IDS'e id eklenip ciziminin unutulmasi. En seyrek
        # gercek ikon 27 piksel; 10 esigi ikisini de rahatca ayirir.
        check(cizili >= 10, f"ikon: {it['id']} neredeyse bos ({cizili} piksel cizili)")
        if it['id'] in build.SYMBOL_BG:
            continue                      # arkaplani BILEREK boyali iki ikon
        kenar = ([px[0][x] for x in range(w)] + [px[h - 1][x] for x in range(w)]
                 + [px[y][0] for y in range(h)] + [px[y][w - 1] for y in range(h)])
        opak = sum(1 for c in kenar if c[3] > 0)
        # Boyali arkaplan kenarin %100'unu doldurur; gercek ikonlarin en
        # yuksegi %25 (cizmenin tabani). %50 ikisinin ortasinda.
        check(opak * 2 <= len(kenar),
              f"ikon: {it['id']} arkaplani boyali "
              f"(kenar pikselinin {opak * 100 // len(kenar)}%'i opak)")


# --------------------------------------------------- 8b. morph durus pozu
def check_morph_pose():
    """Bind pozu kotu olan vanilla model icin poz animasyonu.

    Vanilla geometry.warden'in kollarinda hicbir rotation yok ve kollar uzun
    (y 6..34); bacaklarin (y 0..13) x araligina TAM DEGIYOR — olculdu: sag kol
    x -17..-9, sag bacak x -9..-3, ortusme 0. Oyunda mob'un kollari surekli
    salindigi icin bu goze carpmaz; oyuncu morph'u ise statik bind pozunda
    durur ve kollar bacaklara yapisik kalir. Cocuk "hala bacaklarimizi
    tutuyoruz" diye bildirdi.
    """
    posed = [m for m in build.MORPHS if m.get("pose")]
    check(any(m["key"] == "warden" for m in posed),
          "vanilla warden morph'unun durus pozu yok — kollar bacaklara yapisir")
    if not posed:
        return
    anim_yol = os.path.join(RP, "animations", "morph_pose.animation.json")
    check(os.path.exists(anim_yol), "poz animasyon dosyasi uretilmemis")
    if not os.path.exists(anim_yol):
        return
    anims = jload(anim_yol)["animations"]
    pl = jload(os.path.join(RP, "entity", "player.json"))["minecraft:client_entity"]["description"]
    animate = pl["scripts"]["animate"]
    for m in posed:
        aid = f"animation.stnt.pose.{m['key']}"
        check(aid in anims, f"{m['key']}: poz animasyonu {aid} dosyada yok")
        check(m["pose"], f"{m['key']}: pose alani bos — hicbir kemik donmez")
        if aid in anims:
            kemikler = anims[aid].get("bones", {})
            check(set(kemikler) == set(m["pose"]),
                  f"{m['key']}: poz kemikleri spec ile ayni degil")
        # Oyuncuya BAGLANMIS olmali: kayit + st:morph ile kapili animate girdisi.
        # Kayit olmadan animasyon dosyada durur ve hicbir zaman kosmaz.
        check(pl["animations"].get(f"pose_{m['key']}") == aid,
              f"{m['key']}: poz animasyonu player.json'a kaydedilmemis")
        gecerli = [e for e in animate if isinstance(e, dict) and f"pose_{m['key']}" in e]
        check(len(gecerli) == 1, f"{m['key']}: poz animate listesine eklenmemis")
        if gecerli:
            kosul = gecerli[0][f"pose_{m['key']}"]
            check(f"== {m['n']}" in kosul,
                  f"{m['key']}: poz kosulu yanlis morph sayisini kullaniyor: {kosul}")
        # Poz KENDI geometrimizde degil, VANILLA modelde duzeltme yapar.
        # Kendi modelimizde dogru yer geometrinin rotation alani (bkz. v1.40).
        check(not m.get("ns"),
              f"{m['key']}: kendi modelimiz — poz animasyonu degil, geometriye yazilmali")


# ------------------------------------------------ 8b2. morph yuruyusu
def check_morph_walk():
    """Donusmus oyuncu yururken kol ve bacaklari oynamali.

    Oyuncuyu oyuncunun client entity'si cizer; mob'un kendi yuruyus
    animasyonu calismaz. Oyuncunun yuruyusu (move.arms/move.legs) yalniz
    rightArm/leftArm/rightLeg/leftLeg adli kemikleri oynatir (ad buyuk/kucuk
    harf duyarsiz). 1.68.1'e kadar warden, mutant warden ve dort ayaklilarin
    uzuvlari yururken kaskati kaliyordu. Burada her mob morph'unun adinda
    leg/arm gecen yan uzuvlari (pivot x != 0) icin, o morph'un st:morph
    sayisina bagli bir animasyonun o kemigi ya da bir atasini oynattigi
    ARANIR — uretilen player.json ve animasyon dosyalarindan, build.py'nin
    kuralina bakmadan."""
    pl = jload(os.path.join(RP, "entity", "player.json"))["minecraft:client_entity"]["description"]
    for k in ("move.arms", "move.legs"):
        check(k in pl["animations"], f"player.json oyuncunun kendi yuruyusunu ({k}) kaybetmis")
    player_walk = {"rightarm", "leftarm", "rightleg", "leftleg"}
    anims = {}
    for p in glob.glob(os.path.join(RP, "animations", "*.json")):
        anims.update(jload(p).get("animations", {}))
    by_n = {}
    for e in pl["scripts"]["animate"]:
        if not isinstance(e, dict):
            continue
        for key, cond in e.items():
            for n in re.findall(r"query\.property\('st:morph'\) == (\d+)\b", cond):
                aid = pl["animations"].get(key)
                bones = (anims.get(aid) or {}).get("bones", {}) if aid else {}
                # Sabit sayili donus (durus pozu) hareket degildir: yalniz
                # zamanla/hizla degisen bir ifade sayilir.
                by_n.setdefault(int(n), set()).update(
                    b.lower() for b, v in bones.items()
                    if re.search(r"(query|variable|math)\.", json.dumps(v.get("rotation", ""))))
    for m in build.MORPHS:
        if "blocks" in m:
            continue
        bones = build.geo_bones(m["geo"])
        if not check(bool(bones), f"morph {m['key']}: '{m['geo']}' kemikleri bilinmiyor "
                                  "— bedrock/tools/fetch_vanilla_bones.py calistir"):
            continue
        parent = {b[0]: b[1] for b in bones}
        moving = player_walk | by_n.get(m["n"], set())
        for name, _par, pivot, _box in bones:
            if not re.search(r"leg|arm", name, re.I) or pivot[0] == 0:
                continue
            chain, p = [name], parent.get(name)
            while p:
                chain.append(p)
                p = parent.get(p)
            check(any(c.lower() in moving for c in chain),
                  f"morph {m['key']}: '{name}' yururken oynamiyor (ne kendisi ne atasi animasyonlu)")


# ------------------------------------------------ 8f. mutantlar (1.70.0)
def check_mutants(js):
    """Dort mutant (build.MUTANTS): ust can cubuklu, takimda dost olan mob;
    pakette ship edilen kendi modeli, dokusu ve yuruyusu; yaratici menude
    yumurtasi ve ikonu; donusumu (dondurulmus numara, yuruyus) ve yumurta
    ipucunun SAYILARI. Sayilar tablodan yeniden okunup ipucunda aranir: ipucu
    sozlesmesinde eksik ya da yanlis sayi hatadir."""
    mutants = build.MUTANTS
    check(len(mutants) == 4, f"MUTANTS dort mutant degil ({len(mutants)})")
    rp_pl = jload(os.path.join(RP, "entity", "player.json"))["minecraft:client_entity"]["description"]
    block_ns = [m["n"] for m in build.MORPHS if "blocks" in m]
    mob_js = js_const(js, "MUTANT_MOB")
    check(set(mob_js) == {f"stnt:{m['id']}" for m in mutants},
          f"main.js MUTANT_MOB mutantlarla ayni kumeyi vermiyor ({sorted(mob_js)})")
    tr_lang, en_lang = lang("tr_TR"), lang("en_US")
    items = {it["id"]: it for it in build.ITEMS}
    for m in mutants:
        mid = m["id"]
        # --- davranis: can, vurus, ust can cubugu, takimdaki dost hal
        bp_p = os.path.join(BP, "entities", f"{mid}.json")
        if not check(os.path.exists(bp_p), f"{mid}: BP/entities/{mid}.json yok"):
            continue
        ent = jload(bp_p)["minecraft:entity"]
        c = ent["components"]
        check((c.get("minecraft:health") or {}).get("max") == m["hp"], f"{mid}: can {m['hp']} degil")
        check((c.get("minecraft:attack") or {}).get("damage") == m["dmg"], f"{mid}: vurus {m['dmg']} degil")
        boss = c.get("minecraft:boss") or {}
        check(bool(boss.get("name")) and boss.get("hud_range", 0) >= 32, f"{mid}: ust can cubugu (minecraft:boss) yok")
        check("monster" in (c.get("minecraft:type_family") or {}).get("family", []),
              f"{mid}: canavar ailesinde degil — takimdaki Lego Robot ona saldirmaz")
        check(ent["description"].get("properties", {}).get("stnt:takimli", {}).get("type") == "bool",
              f"{mid}: stnt:takimli ozelligi yok (betik dost halini buradan okur)")
        ev = ent.get("events", {}).get("stnt:dost_ol", {})
        check("stnt:dost" in ev.get("add", {}).get("component_groups", []) and ev.get("reset_target") == {},
              f"{mid}: stnt:dost_ol dost grubunu eklemiyor ya da eldeki hedefi birakmiyor")
        dost = json.dumps(ent.get("component_groups", {}).get("stnt:dost", {}))
        check('"monster"' in dost and build.TAKIMLI_TAG in dost and '"player"' not in dost,
              f"{mid}: takimdaki mutantin yumrugu yalniz takimsiz canavarlari hedeflemiyor")
        check('"player"' in json.dumps(c.get("minecraft:behavior.nearest_attackable_target", {})),
              f"{mid}: takimsiz mutant oyunculari hedeflemiyor — ipucu 'sana saldirir' diyor")
        # --- gorunus: model, doku, yuruyus pakette
        cl_p = os.path.join(RP, "entity", f"{mid}.json")
        if not check(os.path.exists(cl_p), f"{mid}: RP/entity/{mid}.json yok"):
            continue
        cl = jload(cl_p)["minecraft:client_entity"]["description"]
        geo_p = os.path.join(RP, "models", "entity", f"{mid}.geo.json")
        tex_p = os.path.join(RP, "textures", "entity", f"{mid}.png")
        anim_p = os.path.join(RP, "animations", f"{mid}.animation.json")
        if not check(os.path.exists(geo_p) and os.path.exists(tex_p) and os.path.exists(anim_p),
                     f"{mid}: model, doku ya da yuruyus pakette yok — mob gorunmez ya da kaskati kalir"):
            continue
        g = jload(geo_p)["minecraft:geometry"][0]
        check(cl["geometry"]["default"] == g["description"]["identifier"] == f"geometry.stnt_{mid}",
              f"{mid}: client entity'nin modeli pakettekiyle ayni degil")
        check(cl["textures"]["default"] == f"textures/entity/{mid}", f"{mid}: doku yolu yanlis")
        with open(tex_p, "rb") as f:
            hdr = f.read(24)
        tw, th = int.from_bytes(hdr[16:20], "big"), int.from_bytes(hdr[20:24], "big")
        check((tw, th) == (g["description"]["texture_width"], g["description"]["texture_height"]),
              f"{mid}: doku {tw}x{th}, model {g['description']['texture_width']}x{g['description']['texture_height']} bekliyor")
        aid = f"animation.stnt_{mid}.move"
        anims = jload(anim_p)["animations"]
        check(cl.get("animations", {}).get("move") == aid and "move" in cl.get("scripts", {}).get("animate", []),
              f"{mid}: mob yuruyus animasyonunu oynatmiyor")
        moving = {b for b, v in anims.get(aid, {}).get("bones", {}).items()
                  if "query.modified_distance_moved" in json.dumps(v.get("rotation", ""))}
        bones = g["bones"]
        parent = {b["name"]: b.get("parent") for b in bones}
        uzuv = [b["name"] for b in bones if re.search(r"leg|arm", b["name"], re.I) and b.get("pivot", [0])[0] != 0]
        check(len(uzuv) >= 4, f"{mid}: modelde dort uzuv yok ({uzuv})")
        for n in uzuv:
            zincir, q = [n], parent.get(n)
            while q:
                zincir.append(q)
                q = parent.get(q)
            check(any(z in moving for z in zincir), f"{mid}: '{n}' yururken (mob olarak) oynamiyor")
        check(not any(b["name"].lower() in {"rightarm", "leftarm", "rightleg", "leftleg"} for b in bones),
              f"{mid}: oyuncu yuruyusunun kemik adi kullanilmis — donusunce salinim iki kat olur")
        # --- yumurta: yaratici menude, bu mob'u cagirir, ikonu cizili
        it = items.get(f"{mid}_yumurta")
        if not check(it is not None, f"{mid}: yumurtasi yok"):
            continue
        check(it.get("spawn") == f"stnt:{mid}" and not it.get("hidden"), f"{mid}: yumurta bu mob'u cagirmiyor ya da menude gizli")
        ip = jload(os.path.join(BP, "items", f"{it['id']}.json"))["minecraft:item"]
        check(ip["components"].get("minecraft:entity_placer", {}).get("entity") == f"stnt:{mid}",
              f"{mid}: yumurta esyasinda entity_placer yok")
        check(ip["description"].get("menu_category", {}).get("group") == "itemGroup.name.super_tnt",
              f"{mid}: yumurta Super TNT menusunde degil")
        check(it["id"] in build.SYMBOL_IDS, f"{mid}: yumurtanin ikonu cizilmiyor")
        # --- donusum
        mo = next((x for x in build.MORPHS if x["key"] == mid), None)
        if check(mo is not None, f"{mid}: donusumu yok"):
            check(mo["n"] == m["n"] and mo["n"] > max(block_ns),
                  f"{mid}: morph numarasi {mo['n']} blok kiliklarindan sonra degil — eski dunyalarda kayar")
            check(mo["cat"] == "Süper TNT", f"{mid}: donusum Super TNT kategorisinde degil")
            check(rp_pl["animations"].get(f"anim_{mid}") == aid
                  and any(isinstance(x, dict) and f"== {mo['n']}" in str(x.get(f"anim_{mid}", ""))
                          for x in rp_pl["scripts"]["animate"]),
                  f"{mid}: donusmus oyuncu yururken kol/bacak sallamiyor (anim_{mid} bagli degil)")
        check(tr_lang.get(f"entity.stnt:{mid}.name") == m["tr"] and en_lang.get(f"entity.stnt:{mid}.name") == m["en"],
              f"{mid}: dil dosyasinda varlik adi yok")
        # --- ipucu: soyledigi her sey ve tablodaki her sayi
        trt, ent_ = it["trtip"], it["entip"]
        for soz in ("sana saldırır", "Takım Asası", "hiçbir oyuncuya saldırmaz", "canavarlarla savaşır",
                    "Dönüşüm Asası", f"{m['hp']} can", build.kalp(m["dmg"], "tr")):
            check(soz in trt, f"{mid}: ipucu '{soz}' demiyor")
        for soz in ("attacks you", "Team Wand", "never attacks players", "fights only monsters",
                    "Morph Wand", f"{m['hp']} HP", build.kalp(m["dmg"], "en")):
            check(soz in ent_, f"{mid}: ingilizce ipucu '{soz}' demiyor")
        for blok, lng in ((m["mob"], "mob"), (m["pow"], "donusum")):
            for k in ("r", "far", "range", "throw", "n"):
                if k in blok and not (lng == "donusum" and k == "range"):
                    sayi = rf"(?<![\d.,]){blok[k]}(?![\d.,])"
                    check(bool(re.search(sayi, trt)) and bool(re.search(sayi, ent_)),
                          f"{mid}: {lng} ipucu {k}={blok[k]} sayisini soylemiyor")
            if "dmg" in blok:
                check(build.kalp(blok["dmg"], "tr") in trt and build.kalp(blok["dmg"], "en") in ent_,
                      f"{mid}: {lng} ipucu {blok['dmg']} hasari ({build.kalp(blok['dmg'], 'tr')}) soylemiyor")
        if m["mob"]["kind"] == "leap":
            check("blok kırmaz" in trt and "does not break blocks" in ent_,
                  f"{mid}: ipucu patlamanin blok kirmadigini soylemiyor")
        if m["mob"]["kind"] == "ender":
            check("blok sökmez" in trt and "never digs up blocks" in ent_,
                  f"{mid}: ipucu yerden blok sokmedigini soylemiyor")

# ------------------------------------------------ 8c. oyuncu hizi ve Sari Araba
def check_vehicle_and_player():
    """Oyuncu normal vanilla hizinda (0.1) yurumeli; tum Murat 131 renkleri binilebilir ve hizli olmali."""
    pl = jload(os.path.join(BP, "entities", "player.json"))["minecraft:entity"]["components"]
    mv = (pl.get("minecraft:movement") or {}).get("value")
    check(mv == 0.1, f"player.json: minecraft:movement 0.1 degil ({mv}) — oyuncu cok hizli yurur")
    fam = (pl.get("minecraft:type_family") or {}).get("family") or []
    check("player" in fam, "player.json: type_family icinde 'player' yok — binekler kabul etmez")

    rp_pl = jload(os.path.join(RP, "entity", "player.json"))["minecraft:client_entity"]["description"]
    pre_a = " ".join(rp_pl.get("scripts", {}).get("pre_animation", []))

    for car in build.CARS:
        cid = car["id"]
        car_p = os.path.join(BP, "entities", f"{cid}.json")
        if not check(os.path.exists(car_p), f"BP/entities/{cid}.json yok"):
            continue
        car_doc = jload(car_p)["minecraft:entity"]
        cc = car_doc["components"]
        cprops = (car_doc.get("description") or {}).get("properties") or {}
        spd_p = cprops.get("st:speed") or {}
        check(spd_p.get("type") == "float" and spd_p.get("client_sync") is True,
              f"{cid}: st:speed client_sync float ozelligi yok — surerken suspansiyon/hiz senkronu bozulur")
        whl_p = cprops.get("st:wheel") or {}
        check(whl_p.get("type") == "float" and whl_p.get("client_sync") is True,
              f"{cid}: st:wheel client_sync float ozelligi yok — surerken tekerlekler donmez")
        rp_car = jload(os.path.join(RP, "entity", f"{cid}.json"))["minecraft:client_entity"]["description"]
        rp_pre = " ".join(rp_car.get("scripts", {}).get("pre_animation", []))
        check("st:wheel" in rp_pre and "wheel_ang" in rp_pre and "st:speed" in rp_pre and "wheel_spd" in rp_pre,
              f"RP/entity/{cid}.json: pre_animation st:wheel/st:speed ile wheel_ang/wheel_spd surmiyor")
        ride = cc.get("minecraft:rideable") or {}
        check(ride.get("seat_count", 0) >= 1 and "player" in (ride.get("family_types") or []),
              f"{cid}: minecraft:rideable koltuk/oyuncu tanimi eksik")
        seats = ride.get("seats") or []
        check(bool(seats) and all(-0.25 <= s["position"][1] <= 0.35 for s in seats),
              f"{cid}: koltuk y yuksekligi oturma araligi disinda ({[s['position'][1] for s in seats]})")
        check(f"'stnt:{cid}'" in pre_a and "riding_y_offset" in pre_a,
              f"player.json: riding_y_offset icinde stnt:{cid} yok — maden arabasi gibi oturmaz")
        check("minecraft:input_ground_controlled" in cc,
              f"{cid}: minecraft:input_ground_controlled yok — surulemez")
        check("minecraft:is_saddled" in cc and "minecraft:is_tamed" in cc
              and "minecraft:behavior.player_ride_tamed" in cc,
              f"{cid}: is_saddled/is_tamed/player_ride_tamed eksik")
        cmv = (cc.get("minecraft:movement") or {}).get("value", 0)
        check(cmv > 0.25, f"{cid}: araba hizi yurumeden hizli degil ({cmv})")
        step = (cc.get("minecraft:variable_max_auto_step") or {}).get("controlled_value", 0)
        check(step >= 1.0, f"{cid}: auto_step 1 bloktan kucuk ({step}) — basamakta takilir")
        lt = (cc.get("minecraft:loot") or {}).get("table", "")
        check(bool(lt) and os.path.exists(os.path.join(BP, lt)),
              f"{cid}: ganimet tablosu yok ({lt})")
        tex_p = os.path.join(RP, "textures", "entity", f"{cid}.png")
        if check(os.path.exists(tex_p), f"{cid}: doku dosyasi yok"):
            d = open(tex_p, "rb").read(24)
            tw = int.from_bytes(d[16:20], "big")
            th = int.from_bytes(d[20:24], "big")
            check(tw >= 512 and th >= 512, f"{cid}: doku cozunurlugu dusuk ({tw}x{th})")

    geo = jload(os.path.join(RP, "models", "entity", "sari_araba.geo.json"))["minecraft:geometry"][0]
    by_name = {b["name"]: b for b in geo.get("bones", [])}
    for wn in ("wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr"):
        wb = by_name.get(wn)
        check(wb is not None and len(wb.get("cubes", [])) >= 6,
              f"sari_araba: '{wn}' cok dilimli yuvarlak tekerlek degil")
    check("glass_cabin" in by_name, "sari_araba: yari saydam glass_cabin kemigi yok")
    if "glass_cabin" in by_name and len(by_name["glass_cabin"].get("cubes", [])) >= 2:
        gc = by_name["glass_cabin"]["cubes"]
        # Bedrock'ta -rx +Y'yi geriye (+Z), +rx one (-Z) yatirir:
        # on cam geriye (-), arka cam one (+) egimli olmali.
        check(gc[0].get("rotation", [0])[0] < -10,
              f"sari_araba: on cam egimi ters ({gc[0].get('rotation')})")
        check(gc[1].get("rotation", [0])[0] > 10,
              f"sari_araba: arka cam egimi ters ({gc[1].get('rotation')})")

    anim = jload(os.path.join(RP, "animations", "sari_araba.animation.json"))["animations"]["animation.stnt_sari_araba.drive"]
    abones = anim.get("bones") or {}
    for wn in ("wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr"):
        rot = (abones.get(wn) or {}).get("rotation") or []
        check(bool(rot) and "wheel_ang" in str(rot[0]),
              f"sari_araba.animation.json: '{wn}' wheel_ang ile donmuyor ({rot})")

    # Araba ses tanimlari + OGG Vorbis dosyalari
    sdef_p = os.path.join(RP, "sounds", "sound_definitions.json")
    if check(os.path.exists(sdef_p), "RP/sounds/sound_definitions.json yok"):
        sdefs = jload(sdef_p).get("sound_definitions") or {}
        for ev in ("stnt.car.start", "stnt.car.idle", "stnt.car.drive", "stnt.car.horn"):
            entry = sdefs.get(ev)
            if not check(isinstance(entry, dict) and entry.get("sounds"),
                         f"sound_definitions.json: '{ev}' tanimi eksik"):
                continue
            for item in entry["sounds"]:
                rel = (item["name"] if isinstance(item, dict) else item) + ".ogg"
                fp = os.path.join(RP, rel)
                if check(os.path.exists(fp), f"ses dosyasi yok: RP/{rel}"):
                    hdr = open(fp, "rb").read(4)
                    check(hdr == b"OggS", f"gecersiz OGG basligi: RP/{rel}")


def check_lego_robot():
    """Lego Robot: hareketli kol/bacak, ejderha tarzi can cubugu, 5.5 kalp vurus,
    3 kalp mor goz lazeri, 4 blok ziplama, yari canda yenilenme, bos elle blok al/firlat."""
    lr_p = os.path.join(BP, "entities", "lego_robot.json")
    if not check(os.path.exists(lr_p), "BP/entities/lego_robot.json yok"):
        return
    lrc = jload(lr_p)["minecraft:entity"]["components"]
    check((lrc.get("minecraft:health") or {}).get("max") == 200, "lego_robot: can 200 degil")
    check((lrc.get("minecraft:attack") or {}).get("damage") == 11,
          "lego_robot: elle vurus 11 (5.5 kalp) degil")
    boss = lrc.get("minecraft:boss") or {}
    check(bool(boss.get("name")) and boss.get("hud_range", 0) >= 32,
          "lego_robot: minecraft:boss (ust can cubugu) eksik")
    check((lrc.get("minecraft:jump.static") or {}).get("jump_power", 0) >= 0.80,
          "lego_robot: 4 blok ziplama icin jump_power >= 0.80 degil")

    # Morphed oyuncunun ust can cubugu yardimci varligi (gorunmez, carpisma 0x0, boss barli)
    hud_p = os.path.join(BP, "entities", "lego_robot_hud.json")
    if check(os.path.exists(hud_p), "BP/entities/lego_robot_hud.json yok"):
        hc = jload(hud_p)["minecraft:entity"]["components"]
        check(bool((hc.get("minecraft:boss") or {}).get("name")),
              "lego_robot_hud: minecraft:boss yok — donusmus oyuncuda ust can cubugu cikmaz")
        cb = hc.get("minecraft:collision_box") or {}
        check(cb.get("width") == 0.0 and cb.get("height") == 0.0,
              "lego_robot_hud: carpisma kutusu 0x0 degil")

    # Geometri + animasyon (hem mob'da hem donusmus oyuncuda 4 uzuv hareketli)
    geo = jload(os.path.join(RP, "models", "entity", "lego_robot.geo.json"))["minecraft:geometry"][0]
    bones = {b["name"]: b for b in geo.get("bones", [])}
    limbs = ("robot_right_leg", "robot_left_leg", "robot_right_arm", "robot_left_arm")
    for bname in limbs:
        check(bname in bones and len(bones[bname].get("cubes", [])) > 0,
              f"lego_robot.geo.json: '{bname}' kemigi/kupu yok")
    anim_p = os.path.join(RP, "animations", "lego_robot.animation.json")
    if check(os.path.exists(anim_p), "RP/animations/lego_robot.animation.json yok"):
        ab = jload(anim_p)["animations"]["animation.stnt_lego_robot.move"]["bones"]
        for bname in limbs:
            check(bname in ab and "rotation" in ab[bname],
                  f"lego_robot.animation.json: '{bname}' hareket etmiyor")

    # player.json hem 5.5 kalp (11) saldiri grubunu hem kol/bacak animasyonunu baglamali
    bp_pl = jload(os.path.join(BP, "entities", "player.json"))["minecraft:entity"]
    cgs = bp_pl.get("component_groups") or {}
    check((cgs.get("st:atk_lego_robot") or {}).get("minecraft:attack", {}).get("damage") == 11,
          "player.json: st:atk_lego_robot saldiri hasari 11 (5.5 kalp) degil")
    check((cgs.get("st:atk_default") or {}).get("minecraft:attack", {}).get("damage") == 1,
          "player.json: st:atk_default saldiri hasari 1 degil")
    lr_ev = bp_pl["events"].get("st:morph_lego_robot") or {}
    check("st:atk_lego_robot" in (lr_ev.get("add") or {}).get("component_groups", []),
          "player.json: st:morph_lego_robot 5.5 kalp saldiri grubunu eklemiyor")
    hu_ev = bp_pl["events"].get("st:morph_human") or {}
    check("st:atk_default" in (hu_ev.get("add") or {}).get("component_groups", []),
          "player.json: st:morph_human normal saldiri hasarina donmuyor")

    lr_mo = next((m for m in build.MORPHS if m["key"] == "lego_robot"), None)
    if check(lr_mo is not None, "MORPHS icinde lego_robot yok"):
        check(lr_mo.get("pas") == ["jump_boost", 3],
              f"lego_robot morph: 4 blok ziplama icin jump_boost amp 3 degil ({lr_mo.get('pas')})")
        check(lr_mo.get("act") == "purple_laser" and (lr_mo.get("pow") or {}).get("damage") == 6,
              "lego_robot morph: mor lazer yetenegi veya 6 (3 kalp) hasari eksik")
        rp_pl = jload(os.path.join(RP, "entity", "player.json"))["minecraft:client_entity"]["description"]
        check(rp_pl["animations"].get("anim_lego_robot") == "animation.stnt_lego_robot.move",
              "RP/entity/player.json: anim_lego_robot kayitli degil — donusunce kol/bacak hareket etmez")
        anim_list = rp_pl["scripts"]["animate"]
        check(any(isinstance(x, dict) and f"== {lr_mo['n']}" in str(x.get("anim_lego_robot", ""))
                  for x in anim_list),
              "RP/entity/player.json: anim_lego_robot morph kosuluna bagli degil")

    # Mor lazer parcacigi + dokusu + robot sesleri (OGG)
    pp = os.path.join(RP, "particles", "purple_laser.particle.json")
    if check(os.path.exists(pp), "RP/particles/purple_laser.particle.json yok"):
        pd = jload(pp)["particle_effect"]["description"]
        check(pd["identifier"] == "stnt:purple_laser", "purple_laser kimligi yanlis")
        ptex = os.path.join(RP, pd["basic_render_parameters"]["texture"] + ".png")
        check(os.path.exists(ptex), f"mor lazer parcacik dokusu yok: {ptex}")

    sdef_p = os.path.join(RP, "sounds", "sound_definitions.json")
    sdefs = (jload(sdef_p).get("sound_definitions") or {}) if os.path.exists(sdef_p) else {}
    for ev in ("stnt.robot.laser", "stnt.robot.heal"):
        entry = sdefs.get(ev)
        if check(isinstance(entry, dict) and entry.get("sounds"), f"sound_definitions.json: '{ev}' eksik"):
            for item in entry["sounds"]:
                rel = (item["name"] if isinstance(item, dict) else item) + ".ogg"
                fp = os.path.join(RP, rel)
                if check(os.path.exists(fp), f"robot ses dosyasi yok: RP/{rel}"):
                    check(open(fp, "rb").read(4) == b"OggS", f"gecersiz OGG basligi: RP/{rel}")

    # Bos elle blok al & firlat esyasi (stnt:robot_blogu)
    rb = next((i for i in build.ITEMS if i["id"] == "robot_blogu"), None)
    check(rb is not None and (rb.get("action") or {}).get("type") == "robot_throw",
          "robot_blogu esyasi veya robot_throw eylemi eksik")
    # Yaratici menuden alinan Tutulan Blok firlatacak blok tasimaz; cocuk onu
    # alip "kullanamiyoruz" dedi (1.68). Esya yalniz blok alininca var olur.
    rb_p = os.path.join(BP, "items", "robot_blogu.json")
    if check(os.path.exists(rb_p), "BP/items/robot_blogu.json yok"):
        mc = jload(rb_p)["minecraft:item"]["description"].get("menu_category") or {}
        check(mc.get("category") == "none",
              "robot_blogu yaratici menude gorunuyor — menuden alinan bos Tutulan Blok hicbir sey yapmaz")
    check(os.path.exists(os.path.join(RP, "textures", "items", "stnt_robot_blogu.png")),
          "robot_blogu ikonu (stnt_robot_blogu.png) yok")


# ---------------------------------------------------------------- calistir
def main():
    js = open(os.path.join(BP, "scripts", "main.js"), encoding="utf-8").read()
    check_parse()
    check_manifest()
    check_items(js)
    check_tnts()
    check_glyphs()
    check_side_distance()
    check_flipbook()
    check_changes(js)
    check_pack_icon()
    check_morphs(js)
    check_ids(js)
    check_client_entities()
    check_pack_integrity()
    check_recipes()
    check_guide(js)
    check_tooltip_contract(js)
    check_tree(js)
    check_poses()
    check_morph_pose()
    check_morph_walk()
    check_player_control(js)
    check_vehicle_and_player()
    check_lego_robot()
    check_mutants(js)
    check_icons()
    if FAILS:
        print(f"HATA — {CHECKS[0]} denetimden {len(FAILS)} tanesi gecmedi:")
        for f in FAILS:
            print("  -", f)
        return 1
    print(f"gecti — {CHECKS[0]} denetim")
    return 0


if __name__ == "__main__":
    sys.exit(main())
