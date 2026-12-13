#!/bin/bash
# check_pack.py gercekten bir sey yakaliyor mu?
#
#     bash bedrock/tools/mutation_test.sh
#
# Hep gecen bir denetim, gecmesi anlamsiz bir denetimdir. Bu betik paketi ve
# build.py'yi kasten bozup check_pack.py'nin her birini yakaladigini dogrular,
# sonra her seyi geri alir. Yeni bir denetim eklerken buraya da onu tetikleyen
# bir mutasyon ekle; yoksa denetimin ise yarayip yaramadigini kimse bilmez.
#
# Mutasyon 5, gercekten yasanmis bir hatanin ta kendisi: ghast morph'unun
# dokusu "textures/entity/ghast" yazilmisti, dogrusu ".../ghast/ghast".
set -u
cd "$(dirname "$0")/../.." || exit 1
RP=bedrock/super_tnt_RP
BP=bedrock/super_tnt_BP
BAK=$(mktemp -d)
cp bedrock/build.py "$BAK/build.bak"
cp bedrock/tools/check_pack.py "$BAK/check_pack.bak"
mkdir -p "$BAK/jobs" "$BAK/ref"
# Yarida kesilen bir kosu mutasyonlu build.py/check_pack.py/RP birakmasin.
trap 'cp "$BAK/build.bak" bedrock/build.py; cp "$BAK/check_pack.bak" bedrock/tools/check_pack.py;
      if [ -f "$BAK/ref/super_tnt_RP/sounds/sound_definitions.json" ] && [ ! -f "$RP/sounds/sound_definitions.json" ]; then
        cp "$BAK/ref/super_tnt_RP/sounds/sound_definitions.json" "$RP/sounds/sound_definitions.json"
      fi
      rm -rf bedrock/__pycache__ "$BAK"' EXIT

# Referans paketi hardlinkle yedekle ve ozetini al (boylece bir mutasyon dosya silse bile ref bozulmaz)
python3 - "$BAK/base_snap.json" "$BAK/ref" <<'PYSNAP'
import hashlib, json, os, sys
snap = {}
ref_dir = sys.argv[2]
for root_rel in ("bedrock/super_tnt_BP", "bedrock/super_tnt_RP", "bedrock/custom"):
    for dp, _, fs in os.walk(root_rel):
        rel_sub = dp[len("bedrock/"):]
        os.makedirs(os.path.join(ref_dir, rel_sub), exist_ok=True)
        for fn in fs:
            fp = os.path.join(dp, fn)
            os.link(fp, os.path.join(ref_dir, rel_sub, fn))
            st = os.stat(fp)
            h = hashlib.blake2b(open(fp, "rb").read(), digest_size=16).hexdigest()
            snap[fp] = [st.st_size, st.st_mtime_ns, h]
json.dump(snap, open(sys.argv[1], "w", encoding="utf-8"))
PYSNAP

JOB_N=0
NEED_BUILD=0
mut_build() { NEED_BUILD=1; }

# Kuyruga alma: o anki build.py/check_pack.py/paket durumunu is klasorune
# yazar. Eskiden her run() ayri bir python baslatip ayni yedekleri yeniden
# okuyordu (68 kez); bu evre tek is parcacikli ve kritik yolda. Simdi TEK bir
# python sureci iki FIFO uzerinden istek aliyor.
#   istek: "<is klasoru>\t<ad>\t<beklenen>\t<0|1>"   yanit: "tamam"
# Iki uc da bash tarafinda okuma-yazma acilir, acilis beklemez. Surec olurse
# read -t zaman asimiyla duser ve betik hata verir (sessizce takilmaz).
# Python 3/4'u miras ALMAZ (3>&- 4>&-): alsaydi istek ucunun yazari kendisi
# de olurdu ve hic EOF gormezdi. bash istek ucunu kapatinca (kuyruk sonu ya
# da yarida cikis) surec EOF gorup kendiliginden biter.
mkfifo "$BAK/istek" "$BAK/yanit" || exit 1
exec 3<>"$BAK/istek" 4<>"$BAK/yanit"
python3 - "$BAK/base_snap.json" "$BAK/build.bak" "$BAK/check_pack.bak" "$BAK/istek" "$BAK/yanit" <<'PYQ' 3>&- 4>&- &
import hashlib, json, os, shutil, sys
snap = json.load(open(sys.argv[1], encoding="utf-8"))
build_bak = open(sys.argv[2], "rb").read()
chk_bak = open(sys.argv[3], "rb").read()


def kuyruga_al(jdir, name, expect, need_build):
    cur_build = open("bedrock/build.py", "rb").read()
    build_changed = (cur_build != build_bak)
    if build_changed:
        open(os.path.join(jdir, "build.py"), "wb").write(cur_build)
    cur_chk = open("bedrock/tools/check_pack.py", "rb").read()
    chk_changed = (cur_chk != chk_bak)
    if chk_changed:
        open(os.path.join(jdir, "check_pack.py"), "wb").write(cur_chk)

    changed, deleted = [], []
    if not need_build:
        seen = set()
        for root_rel in ("bedrock/super_tnt_BP", "bedrock/super_tnt_RP", "bedrock/custom"):
            for dp, _, fs in os.walk(root_rel):
                for fn in fs:
                    fp = os.path.join(dp, fn)
                    seen.add(fp)
                    st = os.stat(fp)
                    old = snap.get(fp)
                    if old and old[0] == st.st_size and old[1] == st.st_mtime_ns:
                        continue
                    h = hashlib.blake2b(open(fp, "rb").read(), digest_size=16).hexdigest()
                    if not old or old[2] != h:
                        dst = os.path.join(jdir, "overlay", fp)
                        os.makedirs(os.path.dirname(dst), exist_ok=True)
                        shutil.copy2(fp, dst)
                        changed.append(fp)
        for fp in snap:
            if fp not in seen:
                deleted.append(fp)
    json.dump({
        "name": name, "expect": expect, "need_build": need_build,
        "build_changed": build_changed, "chk_changed": chk_changed,
        "changed": changed, "deleted": deleted,
    }, open(os.path.join(jdir, "meta.json"), "w", encoding="utf-8"), ensure_ascii=False)


yanit = open(sys.argv[5], "w", encoding="utf-8")
for line in open(sys.argv[4], encoding="utf-8"):
    jdir, name, expect, need = line.rstrip("\n").split("\t")
    kuyruga_al(jdir, name, expect, need == "1")
    yanit.write("tamam\n")
    yanit.flush()
PYQ
QPID=$!

run() {   # run <ad> <beklenen metin parcasi> — paralel kuyruga al
  JOB_N=$((JOB_N + 1))
  local jdir ack=""
  jdir=$(printf "%s/jobs/%03d" "$BAK" "$JOB_N")
  mkdir -p "$jdir"
  printf '%s\t%s\t%s\t%s\n' "$jdir" "$1" "$2" "$NEED_BUILD" >&3
  read -r -t 120 ack <&4
  if [ "$ack" != tamam ]; then
    echo "kuyruk sureci yanit vermedi: $1" >&2
    exit 1
  fi
  NEED_BUILD=0
}

echo "mutasyon testleri:"

# 1) dil satiri silinirse -> oyunda ham anahtar gorunur
cp "$RP/texts/tr_TR.lang" "$BAK/lang.bak"
grep -v "^stnt.tip.mega_gubre=" "$BAK/lang.bak" > "$RP/texts/tr_TR.lang"
run "eksik tr ipucu satiri" "tr_TR ipucu yok"
cp "$BAK/lang.bak" "$RP/texts/tr_TR.lang"

# 2) render controller olmayan bir doku kaydina bakarsa -> gorunmez model
cp "$RP/render_controllers/morph.render_controllers.json" "$BAK/rc.bak"
python3 - <<'PY'
import json
p = "bedrock/super_tnt_RP/render_controllers/morph.render_controllers.json"
d = json.load(open(p, encoding="utf-8"))
d["render_controllers"]["controller.render.morph.creeper.third_person"]["textures"] = ["Texture.yok"]
json.dump(d, open(p, "w", encoding="utf-8"))
PY
run "cozulmeyen doku kaydi" "doku kaydi yok"
cp "$BAK/rc.bak" "$RP/render_controllers/morph.render_controllers.json"

# 3) item ikonu doku atlasindan silinirse -> mor-siyah kare
cp "$RP/textures/item_texture.json" "$BAK/itex.bak"
python3 - <<'PY'
import json
p = "bedrock/super_tnt_RP/textures/item_texture.json"
d = json.load(open(p, encoding="utf-8"))
del d["texture_data"]["stnt_ses_saldirisi"]
json.dump(d, open(p, "w", encoding="utf-8"))
PY
run "ikon atlasta yok" "item_texture.json'da yok"
cp "$BAK/itex.bak" "$RP/textures/item_texture.json"

# 4) betikte olmayan bir parcacik -> sessizce hicbir sey olmaz
cp "$BP/scripts/main.js" "$BAK/main.bak"
sed 's/minecraft:sonic_explosion/minecraft:olmayan_parcacik/' "$BAK/main.bak" > "$BP/scripts/main.js"
run "olmayan parcacik" "diye bir parcacik yok"
cp "$BAK/main.bak" "$BP/scripts/main.js"

# 5) morph tablosunda yanlis doku adi -> gorunmez oyuncu (yasanmis ghast hatasi)
sed 's|tex="textures/entity/ghast/ghast"|tex="textures/entity/ghast"|' "$BAK/build.bak" > bedrock/build.py
run "morph dokusu vanilla'da yok (eski ghast hatasi)" "doku 'textures/entity/ghast' ne vanilla"
cp "$BAK/build.bak" bedrock/build.py

# 6) ipucu ile davranis ayrisirsa -> tooltip sozlesmesi bozulur
sed 's/^BOOST_HP = POTION_BASE_HP + 4 \* (BOOST_AMP + 1).*$/BOOST_HP = POTION_BASE_HP + 8 * (BOOST_AMP + 1)/' "$BAK/build.bak" > bedrock/build.py
run "can matematigi ipucu ile uyusmuyor" "can, ipucu"   # BOOST_HP degisse de tutar
cp "$BAK/build.bak" bedrock/build.py

# 7) menuden bir kategori duserse -> o mob'lara ulasilamaz
sed 's/for c in MORPH_CATS\]/for c in MORPH_CATS][:3]/' "$BAK/build.bak" > bedrock/build.py
mut_build
run "menude eksik kategori" "menude"
cp "$BAK/build.bak" bedrock/build.py

# 8) spray() yardimcisina olmayan parcacik -> hicbir gorsel efekt yok
cp "$BP/scripts/main.js" "$BAK/main2.bak"
sed 's/minecraft:mob_portal/minecraft:mob_portal_yok/' "$BAK/main2.bak" > "$BP/scripts/main.js"
run "spray() parcacigi yok (yasanmis portal_particle hatasi)" "diye bir parcacik yok"
cp "$BAK/main2.bak" "$BP/scripts/main.js"

# 9) veri tablosundaki parcacik kimligi bozulursa -> TNT efektsiz patlar
sed 's/particle="minecraft:mob_portal"/particle="minecraft:yok_boyle"/' "$BAK/build.bak" > bedrock/build.py
run "TNT tablosunda olmayan parcacik" "diye bir parcacik yok"
cp "$BAK/build.bak" bedrock/build.py

# 10) paketin kendi morph modeli RP'ye konmazsa -> gorunmez oyuncu
mv "$RP/models/entity/ender_send.geo.json" "$BAK/geo.bak"
run "kendi modelimiz ship edilmiyor" "ne RP.de ship ediliyor"
mv "$BAK/geo.bak" "$RP/models/entity/ender_send.geo.json"

# 11) donusum ipucu yetenegi yazmazsa -> cocuk gucunu ogrenemez
sed 's/    return " · ".join(parts)/    return ""/' "$BAK/build.bak" > bedrock/build.py
mut_build
run "ipucu yetenegi yazmiyor" "ipucu"
cp "$BAK/build.bak" bedrock/build.py

# 12) tek sayili hasar -> yarim kalp gider, ipucu "1 kalp" diyor: sozlesme kirilir
sed 's/type="dragon_breath", radius=5, damage=2/type="dragon_breath", radius=5, damage=3/' "$BAK/build.bak" > bedrock/build.py
run "tek sayili hasar (yarim kalp)" "yarim kalp goturur"
cp "$BAK/build.bak" bedrock/build.py

# 13) ipucundaki yaricap koddan ayrilirsa -> cocuk yanlis mesafeye gore kacar
sed 's/radius=14, onlyAir=True, tempSeconds=30/radius=9, onlyAir=True, tempSeconds=30/' "$BAK/build.bak" > bedrock/build.py
run "ipucu yaricapi koddan farkli" "blok yaricap diyor"
cp "$BAK/build.bak" bedrock/build.py

# 14) can hedefi Bedrock'un amplifier tavanini asarsa -> esya sessizce bos tiklar
sed 's/^BOOST_AMP = 255 .*$/BOOST_AMP = 400/' "$BAK/build.bak" > bedrock/build.py
run "amplifier 255 tavanini asiyor" "efekt uygulanmaz"
cp "$BAK/build.bak" bedrock/build.py

# 15) isim sinirini ipucu yazmazsa -> cocuk kesilen ismi hata sanir
sed 's/type="rename", maxLen=20/type="rename", maxLen=32/' "$BAK/build.bak" > bedrock/build.py
run "isim siniri ipucunda yok" "harf sinirini yazmiyor"
cp "$BAK/build.bak" bedrock/build.py

# 16) iki esya ayni ikonu tasirsa -> envanterde ayirt edilemez
cp "$RP/textures/items/stnt_ejderha_nefesi.png" "$BAK/icon.bak"
cp "$RP/textures/items/stnt_mega_gubre.png" "$RP/textures/items/stnt_ejderha_nefesi.png"
run "iki esyanin ikonu ayni" "ikon tekrari"
cp "$BAK/icon.bak" "$RP/textures/items/stnt_ejderha_nefesi.png"

# 17) BP bagimliligi RP'yi gostermezse -> kaynak paketi HIC yuklenmez
cp "$BP/manifest.json" "$BAK/bpman.bak"
python3 - <<'PYX'
import json
p = "bedrock/super_tnt_BP/manifest.json"
d = json.load(open(p))
for dep in d["dependencies"]:
    if "uuid" in dep:
        dep["uuid"] = "00000000-0000-4000-8000-000000000000"
json.dump(d, open(p, "w"))
PYX
run "BP bagimliligi RP'yi gostermiyor" "RP header uuid'ini gostermiyor"
cp "$BAK/bpman.bak" "$BP/manifest.json"

# 18) iki sey ayni adi tasirsa -> envanterde hangisi oldugu belli olmaz
sed 's/tr="Pembe Lego Parçası"/tr="Pembe Lego Tuğla"/' "$BAK/build.bak" > bedrock/build.py
mut_build
run "iki seyin adi ayni" "adi hem"
cp "$BAK/build.bak" bedrock/build.py

# 19) kilik degistirme listesi bosalirsa -> Gizli TNT yakalanmali (liste
#     gercekten is goruyor mu, yoksa denetim bos mu geciyor?)
cp bedrock/tools/check_pack.py "$BAK/chk.bak"
sed 's/^DISGUISES = \[$/DISGUISES = [] and [/' "$BAK/chk.bak" > bedrock/tools/check_pack.py
run "kilik listesi bos (denetim bos gecmiyor mu)" "yan yuzu ayni"
cp "$BAK/chk.bak" bedrock/tools/check_pack.py

# 20) esya yaratici menu grubunu kaybederse -> menude HIC gorunmez
cp "$BP/items/ejderha_nefesi.json" "$BAK/it.bak"
python3 - <<'PYX'
import json
p = "bedrock/super_tnt_BP/items/ejderha_nefesi.json"
d = json.load(open(p))
del d["minecraft:item"]["description"]["menu_category"]
json.dump(d, open(p, "w"))
PYX
run "esya yaratici menude yok" "menude gorunmez"
cp "$BAK/it.bak" "$BP/items/ejderha_nefesi.json"

# 22) Mutant Warden'in omuz acisi geri alinsin -> on kollar bel altinda,
#     govde orta cizgisinde birlesir; cocuklarin ekraninda edepsiz durur.
cp bedrock/custom/mutant_warden.geo.json "$BAK/geo.bak"
python3 - <<'PYX'
import io
p = "bedrock/custom/mutant_warden.geo.json"
s = io.open(p, encoding="utf-8").read()
for v in ("15", "-15"):
    s = s.replace('"rotation": [\n            0,\n            0,\n            %s\n          ],' % v,
                  '"rotation": [\n            0,\n            0,\n            0\n          ],', 1)
io.open(p, "w", encoding="utf-8").write(s)
PYX
run "Warden kollari bacak arasinda" "bacak arasi kutusuna giriyor"
cp "$BAK/geo.bak" bedrock/custom/mutant_warden.geo.json

# 21) Kalp Baltasi'na dayaniklilik geri konsun -> hayatta kalmada kirilir
sed 's/^            if not it.get("unbreakable"):$/            if True:/' "$BAK/build.bak" > bedrock/build.py
mut_build
run "Kalp Baltasi yine kiriliyor" "dayaniklilik bileseni duruyor"
cp "$BAK/build.bak" bedrock/build.py

# 23) POV kamerasi yine ayak konumundan surulsun -> comelince goz inmez.
#     Gercekten yasanmis hata: v1.40.0'da cocuk "egilemiyorum" diyordu.
cp "$BP/scripts/main.js" "$BAK/main.bak"
mutate_js() {   # mutate_js <eski> <yeni>   (main.js icinde tek yer degistirir)
  python3 - "$1" "$2" <<'PYX'
import io, sys
p = "bedrock/super_tnt_BP/scripts/main.js"
s = io.open(p, encoding="utf-8").read()
assert s.count(sys.argv[1]) == 1, f"beklenen tek eslesme: {sys.argv[1]!r}"
io.open(p, "w", encoding="utf-8").write(s.replace(sys.argv[1], sys.argv[2], 1))
PYX
}
mutate_js "head = p.getHeadLocation();" "head = { y: loc.y + 1.62 };"
run "POV kamerasi comelmeyi izlemiyor" "comelince goz inmez"
cp "$BAK/main.bak" "$BP/scripts/main.js"

# 28) easing kaldirilsin -> kamera saniyede 20 kez ziplayarak arkadan yetisir
mutate_js "easeOptions: { easeTime: 0.05" "noEase: { easeTime: 0.05"
run "POV kamerasi easing'siz" "kamera saniyede 20 kez zipliyor"
cp "$BAK/main.bak" "$BP/scripts/main.js"

# 29) one oteleme kaldirilsin -> kamera oyuncunun kafasinin icinde, ekran siyah
mutate_js "const fwd = SIZE_CAM_FWD[sz] || SIZE_CAM_FWD[String(sz)] || 0.2;" "const fwd = 0;"
run "POV kamerasi kafanin icinde" "ekran siyah olur"
cp "$BAK/main.bak" "$BP/scripts/main.js"

# 30) hareketi kilitleyen /inputpermission eklensin
mutate_js 'const eye = loc.y' 'p.runCommand("inputpermission set @s movement disabled");\n    const eye = loc.y'
run "oyuncunun hareketi kilitleniyor" "hareketini kilitler"
cp "$BAK/main.bak" "$BP/scripts/main.js"

# 31) kademe 1 carpisma yuksekligi tam 1.00'e donsun -> tek blokluk bosluga
#     girilemez (cocuk "kuculdum ama giremiyorum" diyordu)
sed 's/^    1: (0.53, 0.50, 0.95).*$/    1: (0.53, 0.50, 1.00),/' "$BAK/build.bak" > bedrock/build.py
run "tek blokluk bosluga girilemiyor" "tek blokluk"
cp "$BAK/build.bak" bedrock/build.py

# 32) creeper patlamasi yine blok kirmasin -> cocuk yalnizca ses duyar
sed 's/^         pow=dict(r=3, breaks=True, cd=100)),$/         pow=dict(r=3, breaks=False, cd=100)),/' "$BAK/build.bak" > bedrock/build.py
run "creeper patlamasi iz birakmiyor" "yalnizca"
cp "$BAK/build.bak" bedrock/build.py

# 24) Buz TNT'nin yaricapi kaldirilsin -> dunyanin obur ucundaki kardes de
#     30 saniye yerinden kimildayamaz (slowness amp 6 = tam felc).
python3 - <<'PYX'
import io
# Ayni cagri metni dosyada bes yerde geciyor; korlemesine ilk esleseni
# degistirmek baska bir TNT'yi bozar ve mutasyon hedefini isabet ETTIRMEZ.
# Bu yuzden once "case \"freeze\"" bulunur, sonra ONDAN SONRAKI cagri.
p = "bedrock/super_tnt_BP/scripts/main.js"
s = io.open(p, encoding="utf-8").read()
i = s.index('case "freeze": {')
j = s.index("dim.getPlayers(", i)
k = s.index(")", j) + 1
io.open(p, "w", encoding="utf-8").write(s[:j] + "dim.getPlayers()" + s[k:])
PYX
run "Buz TNT butun dunyayi donduruyor" "yaricapla sinirli degil"
cp "$BAK/main.bak" "$BP/scripts/main.js"

# 25) Ikon arkaplani yine boyansin -> envanterde esya degil renkli kare gorunur
cp "$BAK/build.bak" bedrock/build.py
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
s = s.replace('    bg = SYMBOL_BG.get(item_id)',
              '    bg = SYMBOL_BG.get(item_id) or (60, 30, 12)', 1)
io.open(p, "w", encoding="utf-8").write(s)
PYX
mut_build
run "ikon arkaplani yine boyali" "arkaplani boyali"
cp "$BAK/build.bak" bedrock/build.py

# 27) Blok kiliginin ust/alt yuz gecisi kaldirilsin -> cim blogunun ustu de
#     yan dokusuyla cizilir (kutu her yuzde ayni dokuyu ornekler)
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = "        layers=[dict(geo=BLOCK_GEO_TOP"
i = s.index(old)
j = s.index("\n", s.index("mat=BLOCK_MAT)])", i))
io.open(p, "w", encoding="utf-8").write(s[:i] + "        )" + s[j:])
PYX
mut_build
run "blok kiliginin ustu yan dokusu" "ust/alt yuz gecisi yok"
cp "$BAK/build.bak" bedrock/build.py

# 26) Bir ikonun cizimi silinsin -> SYMBOL_IDS'te var ama bos kare uretiliyor
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
s = s.replace('    elif iid == "lightning_spell":', '    elif iid == "__yok__":', 1)
io.open(p, "w", encoding="utf-8").write(s)
PYX
mut_build
run "ikonun cizimi unutulmus" "neredeyse bos"
cp "$BAK/build.bak" bedrock/build.py

# 33) kamera otelemesi eski FORMULE donsun (0.25*olcek + 0.10) -> dort
#     kademenin ucunde carpisma kutusunun disina tasar, duvara dayaninca ekran
#     yine siyah olur. Hem build.py'nin assert'i hem check_pack yakalamali.
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = "SIZE_CAM_FWD = {i: round((0.25 * s + cw / 2) / 2, 3)\n                for i, (s, cw, _ch) in SIZE_TABLE.items()}"
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(s.replace(
    old, "SIZE_CAM_FWD = {i: round(0.25 * s + 0.10, 3)\n                for i, (s, cw, _ch) in SIZE_TABLE.items()}", 1))
PYX
run "kamera otelemesi kutunun disinda" "arasinda degil"
cp "$BAK/build.bak" bedrock/build.py

# 34) Su TNT'nin douses bayragi kalksin -> ipucu "atesleri sondurur" der,
#     kod ates blogunu atlar. Statik denetim ipucu ile spec'i karsilastirmali.
cp bedrock/build.py "$BAK/b34.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = "onlyAir=True, tempSeconds=10,\n                     douses=True,"
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(s.replace(old, "onlyAir=True, tempSeconds=10,\n                     ", 1))
PYX
run "ipucu sondurmeyi vaat ediyor, kod atliyor" "kod ates blogunu atliyor"
cp "$BAK/b34.bak" bedrock/build.py

# 35) Cizgi TNT yine "her yeri deftere cevirir" desin -> hicbir blok
#     degismiyor, cocuk soz verilen defteri ariyor
cp bedrock/build.py "$BAK/b35.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = 'trtip="Etrafa kağıt, mürekkep ve tüy saçar — kendi defterini topla!",'
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(
    s.replace(old, 'trtip="Her yeri el yazısı defterine çevirir — kağıt saçar!",', 1))
PYX
run "ipucu blok degisimi vaat ediyor, kod sacmakla yetiniyor" "blok yazmiyor"
cp "$BAK/b35.bak" bedrock/build.py

# 36) Gizli TNT yine "her canliyi" desin -> patlatan aslinda ayriliyor
cp bedrock/build.py "$BAK/b36.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = "25 blok yarıçapında patlatan hariç her canlıyı anında öldürür!"
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(
    s.replace(old, "25 blok yarıçapındaki tüm canlıları anında öldürür!", 1))
PYX
run "ipucu patlatani da olduruyor sanisi veriyor" "ipucu tersini soyluyor"
cp "$BAK/b36.bak" bedrock/build.py

# 37) warden morph'unun durus pozu kalksin -> vanilla model bind pozunda
#     kalir, kollar bacaklara yapisir (cocugun bildirdigi hata)
cp bedrock/build.py "$BAK/b37.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = '         pose={"right_arm": [0, 0, 15], "left_arm": [0, 0, -15]}),'
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(s.replace(old, "         ),", 1))
PYX
mut_build
run "warden morph'unun durus pozu yok" "kollar bacaklara yapisir"
cp "$BAK/b37.bak" bedrock/build.py

# 38) poz animasyonu uretilsin ama oyuncuya BAGLANMASIN -> dosya durur,
#     hicbir zaman kosmaz; oyunda hicbir sey degismez
cp bedrock/build.py "$BAK/b38.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = """                rp_desc["scripts"]["animate"].append(
                    {f"pose_{mo['key']}": f"query.property('st:morph') == {mo['n']}"})"""
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(s.replace(old, "                pass", 1))
PYX
mut_build
run "poz animasyonu oyuncuya baglanmamis" "animate listesine eklenmemis"
cp "$BAK/b38.bak" bedrock/build.py

# 39) cakmagin ipucu kullanim sayisini yanlis yazsin -> cocuk 64 bekler, 32'de kirilir
cp bedrock/build.py "$BAK/b39.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = 'color=(240, 190, 60), durability=64, enchant_slot="flintsteel",'
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(s.replace(old, 'color=(240, 190, 60), durability=32, enchant_slot="flintsteel",', 1))
PYX
mut_build
run "cakmak ipucu kullanim sayisi kodla celisiyor" "32 kullanim yazmiyor"
cp "$BAK/b39.bak" bedrock/build.py

# 40) "Tamir buyusu basilabilir" desin ama enchantable bileseni olmasin ->
#     ors hicbir buyuyu kabul etmez, soz bosa cikar
cp bedrock/build.py "$BAK/b40.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = 'color=(240, 190, 60), durability=64, enchant_slot="flintsteel",'
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(s.replace(old, 'color=(240, 190, 60), durability=64,', 1))
PYX
mut_build
run "Tamir sozu var, enchantable yok" "enchantable degil"
cp "$BAK/b40.bak" bedrock/build.py

# 41) Patlayici Kum'un gucu "cocuklar icin" 2'ye insin -> ipucu hala
#     "TNT gibi patlar" der, kazan cocuk ufak bir puf gorur
cp bedrock/build.py "$BAK/b41.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = "const KUM_POWER = 4;   // vanilla TNT"
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(s.replace(old, "const KUM_POWER = 2;   // vanilla TNT", 1))
PYX
mut_build
run "Patlayici Kum TNT gucunde degil" "TNT gucunde degil"
cp "$BAK/b41.bak" bedrock/build.py

# 42) Patlayici Kum'un ipucu zinciri soylemesin -> cocuk kum tarlasinin yanina
#     TNT koyar, hepsi gider, "ipucunda yazmiyordu"
cp bedrock/build.py "$BAK/b42.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = "TNT'leri ve patlayıcı kumları da zincirleme patlatır."
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(s.replace(old, "", 1))
PYX
mut_build
run "Patlayici Kum ipucu zinciri soylemiyor" "zinciri soylemiyor"
cp "$BAK/b42.bak" bedrock/build.py

# 43) Lego bloklari geometrisiz kalsin -> duz renkli kup, cikinti yok
cp bedrock/build.py "$BAK/b43.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = '            comps["minecraft:geometry"] = "geometry.stnt_lego"'
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(s.replace(old, "            pass", 1))
PYX
mut_build
run "Lego bloklari cikintisiz" "Lego cikintisiz"
cp "$BAK/b43.bak" bedrock/build.py

# 44) bir TNT'nin amblemi dusurulsun -> doku uretilir, hata cikmaz, o TNT
#     komsusundan ayirt edilemez hale gelir
cp bedrock/build.py "$BAK/b44.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = '    "kalp_tnt": "kalp",\n'
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(s.replace(old, "", 1))
PYX
mut_build
run "bir TNT amblemsiz kalmis" "amblemi yok"
cp "$BAK/b44.bak" bedrock/build.py

# 45) amblem sablonu yeniden renklendirmeden ONCE degil SONRA basilsin diye
#     degil — amblem hic basilmasin: butun yan yuzler yalniz renkle ayrilir
cp bedrock/build.py "$BAK/b45.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = "    if glyph:\n        draw_glyph(rows, glyph, base)\n"
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(s.replace(old, "", 1))
PYX
mut_build
run "amblemler hic basilmiyor" "ayirt edilemeyecek kadar benzer"
cp "$BAK/b45.bak" bedrock/build.py

# 46) ates dokusu tek kare kalsin -> flipbook girdisi durur, ates kipirdamaz
cp bedrock/build.py "$BAK/b46.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = "FIRE_FRAMES = 8 "
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(s.replace(old, "FIRE_FRAMES = 1 ", 1))
PYX
mut_build
run "ates dokusu tek kare" "animasyon yok"
cp "$BAK/b46.bak" bedrock/build.py

# 47) kareler uretilsin ama hepsi AYNI olsun -> doku uzun, denetimler gecer,
#     ates yine kipirdamaz
cp bedrock/build.py "$BAK/b47.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = "        kay = [int(round(1.6 * math.sin(faz + x * 0.8))) for x in range(16)]"
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(
    s.replace(old, "        kay = [0 for x in range(16)]\n        nabiz_kapali = True", 1)
     .replace("        nabiz = 1.0 + 0.10 * math.sin(faz * 2)", "        nabiz = 1.0", 1))
PYX
mut_build
run "ates kareleri birbirinin ayni" "butun kareler ayni"
cp "$BAK/b47.bak" bedrock/build.py

# 48) iki TNT ayni malzemeyi kullansin -> tarifleri harfi harfine ayni olur,
#     Bedrock birini sessizce yutar ve o TNT hic yapilamaz. 2026-09-28'de
#     70 TNT'nin 25'i tam bu yuzden yapilamiyordu; kimse fark etmemisti.
cp bedrock/build.py "$BAK/b48.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = 'mat="minecraft:cookie"'
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(s.replace(old, 'mat="minecraft:emerald"', 1))
PYX
mut_build
run "iki TNT ayni tarife dusuyor" "ayni tarif"
cp "$BAK/b48.bak" bedrock/build.py

# 49) bir tarifte olmayan bir vanilla kimligi -> Bedrock tarifi sessizce
#     yok sayar, masada hicbir sey cikmaz. chain/magma_block ikisi de boyleydi.
cp bedrock/build.py "$BAK/b49.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = '"W": "minecraft:wooden_sword"'
assert s.count(old) == 1
s = s.replace(old, '"W": "minecraft:wood_sword"', 1)
# adi da ekle: gercek hata tam boyleydi (chain/magma icin ad yazilmisti ama
# Bedrock'ta o kimlikler yoktu), yoksa build ad bulamayip hic uretmiyor
s = s.replace('VANILLA = {', 'VANILLA = {\n    "minecraft:wood_sword": ("tahta kilic", "wood sword"),', 1)
io.open(p, "w", encoding="utf-8").write(s)
PYX
mut_build
run "tarifte olmayan malzeme" "vanilla esya/blok yok"
cp "$BAK/b49.bak" bedrock/build.py

# 50) tarif cumlesi ipucuna eklenmesin -> cocuk eşyayi gorur, nasil
#     yapildigini hicbir yerde okuyamaz
cp bedrock/build.py "$BAK/b50.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = '        metin += " " + recipe_text(tarif, lang)'
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(s.replace(old, "        pass", 1))
PYX
mut_build
run "ipucunda tarif cumlesi yok" "tarif cumlesi yok"
cp "$BAK/b50.bak" bedrock/build.py

# 51) tariflerden unlock dussun -> tarif kitabi onlari hic gostermez, cocuk
#     51 tarifin varligindan haberdar olmaz. Bu alan eskiden hic yoktu.
cp bedrock/build.py "$BAK/b51.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = '                "unlock": recipe_unlock(r),\n'
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(s.replace(old, "", 1))
PYX
mut_build
run "tarifte unlock yok" "unlock yok"
cp "$BAK/b51.bak" bedrock/build.py

# 52) bir esyanin tarifi tablodan dussun -> survival'da hic yapilamaz,
#     hicbir yerde hata cikmaz, cocuk da eksikligi bize soyleyemez
cp bedrock/build.py "$BAK/b52.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = '    "grappling_hook":     dict('
i = s.index(old)
j = s.index("\n", i) + 1
io.open(p, "w", encoding="utf-8").write(s[:i] + s[j:])
PYX
mut_build
run "bir esyanin tarifi yok" "NO_RECIPE"
cp "$BAK/b52.bak" bedrock/build.py

# 53) esyanin ad anahtarina '.name' geri eklensin -> oyun adi bulamaz ve
#     envanterde "item.stnt:rehber" gibi cig anahtar yazar. Hicbir hata cikmaz.
cp bedrock/build.py "$BAK/b53.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = 'lines.append(f"item.stnt:{it[\'id\']}={it[nk]}")'
assert s.count(old) == 1
new = 'lines.append(f"item.stnt:{it[\'id\']}.name={it[nk]}")'
io.open(p, "w", encoding="utf-8").write(s.replace(old, new, 1))
PYX
mut_build
run "esya ad anahtari .name ekli" "ad satiri yok"
cp "$BAK/b53.bak" bedrock/build.py

# 54) rehber dugmesine §7 geri gelsin -> acik gri zeminde gri yazi gorunmez,
#     cocuk bos bir dugme gorur
cp bedrock/build.py "$BAK/b54.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = 'f.button("« Rehbere dön");'
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(s.replace(old, 'f.button("§7« Rehbere dön");', 1))
PYX
mut_build
run "form dugmesinde §7" "gorunmez"
cp "$BAK/b54.bak" bedrock/build.py

# 55) eylem cubugu esya/blok ayrimini birakip her seye 'tile.<id>.name' desin
#     -> esya elde tutulunca cubukta cig anahtar yazar
cp bedrock/build.py "$BAK/b55.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = 'const adKey = ITEM_IDS.has(s) ? `item.stnt:${s}` : `tile.stnt:${s}.name`;'
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(s.replace(old, 'const adKey = `tile.stnt:${s}.name`;', 1))
PYX
mut_build
run "eylem cubugu esya/blok ayrimi yok" "ITEM_IDS kullanilmiyor"
cp "$BAK/b55.bak" bedrock/build.py

# 56) portal bloklari duz kup olarak kalsin -> 3B kemer yerine duz renkli kup gorunur
cp bedrock/build.py "$BAK/b56.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = '            comps["minecraft:geometry"] = "geometry.stnt_portal_lower"'
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(s.replace(old, '            # geometry kaldirildi', 1))
PYX
mut_build
run "portal bloklari geometrisiz (duz kup)" "3B portal geometrisi bagli degil"
cp "$BAK/b56.bak" bedrock/build.py

# 57) portal girdabi tek kare kalsin -> flipbook durur, portal donmez
cp bedrock/build.py "$BAK/b57.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = "PORTAL_FRAMES = 16"
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(s.replace(old, "PORTAL_FRAMES = 1", 1))
PYX
mut_build
run "portal girdabi tek kare" "animasyon yok"
cp "$BAK/b57.bak" bedrock/build.py

# 58) PLAYER_BASE'ten minecraft:movement=0.1 silinsin -> oyuncu cok hizli kosar
cp bedrock/build.py "$BAK/b58.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = '    "minecraft:movement": {"value": 0.1},\n'
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(s.replace(old, "", 1))
PYX
mut_build
run "oyuncu movement bileseni eksik" "minecraft:movement 0.1 degil"
cp "$BAK/b58.bak" bedrock/build.py

# 59) Sari Araba'dan input_ground_controlled kaldirilsin -> binilir ama surulemez
cp bedrock/build.py "$BAK/b59.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = '                    "minecraft:input_ground_controlled": {},\n'
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(s.replace(old, "", 1))
PYX
mut_build
run "Sari Araba surus bileseni eksik" "input_ground_controlled yok"
cp "$BAK/b59.bak" bedrock/build.py

# 60) Sari Araba yurume hizina (0.1) dussun -> hizli ilerleme sozu bozulur
cp bedrock/build.py "$BAK/b60.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = '                    "minecraft:movement": {"value": 0.42},'
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(s.replace(old, '                    "minecraft:movement": {"value": 0.1},', 1))
PYX
mut_build
run "Sari Araba yurume hizinda" "araba hizi yurumeden hizli degil"
cp "$BAK/b60.bak" bedrock/build.py

# 61) player.json'da riding_y_offset Sari Araba'yi icermesin -> karakter yuksekte kalir
cp bedrock/build.py "$BAK/b61.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = """        line.replace("'minecraft:minecart',", f"'minecraft:minecart', {car_ride_args},")"""
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(s.replace(old, "        line", 1))
PYX
mut_build
run "Sari Araba riding_y_offset eksik" "riding_y_offset icinde stnt:sari_araba yok"
cp "$BAK/b61.bak" bedrock/build.py

# 62) sound_definitions.json eksik olsun -> araba sesleri oyun icinde hic calismaz
rm -f bedrock/super_tnt_RP/sounds/sound_definitions.json
run "araba sound_definitions.json eksik" "sound_definitions.json yok"
cp "$BAK/ref/super_tnt_RP/sounds/sound_definitions.json" bedrock/super_tnt_RP/sounds/sound_definitions.json

# 63) araba entity'sinden st:speed ozelligi kaldirilsin -> suspansiyon/hiz senkronu bozulur
cp bedrock/build.py "$BAK/b63.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = '                        "st:speed": {"type": "float", "range": [-2.0, 2.0],\n                                     "default": 0.0, "client_sync": True},\n'
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(s.replace(old, "", 1))
PYX
mut_build
run "araba st:speed ozelligi eksik" "st:speed client_sync float ozelligi yok"
cp "$BAK/b63.bak" bedrock/build.py

# 64) araba entity'sinden st:wheel ozelligi kaldirilsin -> surerken tekerlekler donmez
cp bedrock/build.py "$BAK/b64.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = '                        "st:wheel": {"type": "float", "range": [0.0, 360.0],\n                                     "default": 0.0, "client_sync": True},\n'
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(s.replace(old, "", 1))
PYX
mut_build
run "araba st:wheel ozelligi eksik" "st:wheel client_sync float ozelligi yok"
cp "$BAK/b64.bak" bedrock/build.py

# 65) Lego Robot boss bari (minecraft:boss) kaldirilsin -> ustte ejderha gibi can cubugu cikmaz
cp bedrock/build.py "$BAK/b65.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = '             "minecraft:knockback_resistance": {"value": 0.75},\n             "minecraft:boss": {"should_darken_sky": False, "hud_range": 55, "name": "Lego Robot"},\n'
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(s.replace(old, '             "minecraft:knockback_resistance": {"value": 0.75},\n', 1))
PYX
mut_build
run "Lego Robot boss bari eksik" "minecraft:boss"
cp "$BAK/b65.bak" bedrock/build.py

# 66) Lego Robot donusumunde 5.5 kalp (11) yerine 1 hasar verilsin
cp bedrock/build.py "$BAK/b66.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = '        "st:atk_lego_robot": {"minecraft:attack": {"damage": 11}},'
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(s.replace(old, '        "st:atk_lego_robot": {"minecraft:attack": {"damage": 1}},', 1))
PYX
mut_build
run "Lego Robot morph elle vurus 11 degil" "st:atk_lego_robot saldiri hasari 11"
cp "$BAK/b66.bak" bedrock/build.py

# 67) Lego Robot kol/bacak animasyonu player.json'dan silinsin -> donusunce uzuvlar donuk kalir
cp bedrock/build.py "$BAK/b67.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = '         anim="animation.stnt_lego_robot.move",\n'
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(s.replace(old, "", 1))
PYX
mut_build
run "Lego Robot morph animasyonu bagli degil" "anim_lego_robot kayitli degil"
cp "$BAK/b67.bak" bedrock/build.py

# 68) Lego Robot tutulan blok esyasi (robot_blogu) silinsin -> bos elle blok firlatilamaz
cp bedrock/build.py "$BAK/b68.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = 'color=(132, 90, 210), action=dict(type="robot_throw")),'
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(s.replace(old, 'color=(132, 90, 210), action=dict(type="noop_broken")),', 1))
PYX
mut_build
run "Lego Robot robot_blogu eylemi bozuk" "robot_blogu esyasi veya robot_throw eylemi eksik"
cp "$BAK/b68.bak" bedrock/build.py

# 69) Lego Robot Yumurtasi ipucu robotun oyunculara saldirdigini soylemesin (1.68.0'daki eksik)
cp bedrock/build.py "$BAK/b69.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = 'DİKKAT: sana saldırır — gözünden 3 kalp mor lazer atar, 5,5 kalp yumruk vurur. '
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(s.replace(old, 'Gözünden 3 kalp mor lazer, 5,5 kalp yumruk. ', 1))
PYX
mut_build
run "Lego Robot ipucu saldiriyi soylemiyor" "robotun sana saldirdigini"
cp "$BAK/b69.bak" bedrock/build.py

# 70) Takima alinan Lego Robot'un yumrugu yine oyunculari hedeflesin (1.68'deki hata)
cp bedrock/build.py "$BAK/b70.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = '{"test": "is_family", "subject": "other", "value": "monster"},\n                {"none_of"'
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(s.replace(old, '{"test": "is_family", "subject": "other", "value": "player"},\n                {"none_of"', 1))
PYX
mut_build
run "Takimdaki Lego Robot yumrugu oyunculari hedefliyor" "yalniz takimsiz canavarlari hedeflemiyor"
cp "$BAK/b70.bak" bedrock/build.py

# 71) Takimdaki robot takimlilari ayirmasin (TAKIMLI_TAG filtresi yok)
cp bedrock/build.py "$BAK/b71.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = '{"none_of": [{"test": "has_tag", "subject": "other", "value": TAKIMLI_TAG}]}]},'
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(s.replace(old, '{"test": "is_family", "subject": "other", "value": "mob"}]},', 1))
PYX
mut_build
run "Takimdaki Lego Robot yumrugu takimlilari ayirmiyor" "yalniz takimsiz canavarlari hedeflemiyor"
cp "$BAK/b71.bak" bedrock/build.py

# 72) Lego Robot Yumurtasi ipucu 1.68 sozune donsun ("lazerini ... oyunculara degil, ... yaratiklara atar")
cp bedrock/build.py "$BAK/b72.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = 'artık hiçbir oyuncuya saldırmaz, yalnız canavarlarla savaşır — hayvanlara ve köylülere dokunmaz! "\n               "200 can'
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(s.replace(old, 'lazerini oyunculara değil, öbür yaratıklara atar! "\n               "200 can', 1))
PYX
mut_build
run "Lego Robot ipucu takimdaki dostlugu soylemiyor" "takimdayken oyunculara saldirmayip"
cp "$BAK/b72.bak" bedrock/build.py

# 73) Takima alinan robot eldeki oyuncu hedefini birakmasin (reset_target yok)
cp bedrock/build.py "$BAK/b73.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = '                                  "reset_target": {}}'
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(s.replace(old, '                                  }', 1))
PYX
mut_build
run "Takimdaki Lego Robot eldeki hedefi birakmiyor" "eldeki hedefi birakmiyor"
cp "$BAK/b73.bak" bedrock/build.py

# 75) Warden'in yuruyus animasyonu uretilmesin (1.68: Warden olunca kol/bacak kaskati)
cp bedrock/build.py "$BAK/b75.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = "    if mo.get('anim') or \"blocks\" in mo:\n        return {}"
assert s.count(old) == 1
new = "    if mo.get('anim') or \"blocks\" in mo or mo['key'] == \"warden\":\n        return {}"
io.open(p, "w", encoding="utf-8").write(s.replace(old, new, 1))
PYX
mut_build
run "Warden morph'u yururken kaskati" "morph warden: 'right_leg' yururken oynamiyor"
cp "$BAK/b75.bak" bedrock/build.py

# 74) Ilk sahis eli yine st:morph'a baglansin (1.68: donusunce sag el gorunmuyordu)
cp bedrock/build.py "$BAK/b74.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = 'name.endswith((".map", "first_person", "first_person_spectator"))'
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(s.replace(old, 'name.endswith(".map")', 1))
PYX
mut_build
run "Donusunce ilk sahis eli gizli" "ilk sahis eli st:morph'a bagli"
cp "$BAK/b74.bak" bedrock/build.py

# 76) Tutulan Blok yine yaratici menude dursun (1.68: menuden alinan bos esya kullanilamiyordu)
cp bedrock/build.py "$BAK/b76.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = 'en="Held Block", kind="raycast", hidden=True,'
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(s.replace(old, 'en="Held Block", kind="raycast",', 1))
PYX
mut_build
run "Tutulan Blok yaratici menude" "robot_blogu yaratici menude gorunuyor"
cp "$BAK/b76.bak" bedrock/build.py

# 77) Yeni bir morph blok kiliklarinin onune girsin (1.68'de Lego Robot 88'e girip 48 numarayi kaydirdi)
cp bedrock/build.py "$BAK/b77.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = "         pow=dict(range=28, damage=6, cd=20)),\n]"
assert s.count(old) == 1
new = ("         pow=dict(range=28, damage=6, cd=20)),\n"
       "    dict(key=\"dev_creeper_iki\", n=89, tr=\"Dev Creeper 2\", cat=\"Süper TNT\", ns=\"stnt\",\n"
       "         geo=\"geometry.creeper.v1.8\", tex=\"textures/entity/creeper/creeper\",\n"
       "         mat=\"creeper\", scale=2.0),\n]")
io.open(p, "w", encoding="utf-8").write(s.replace(old, new, 1))
PYX
mut_build
run "Yeni morph araya girip numaralari kaydiriyor" "morph blok_tas: numarasi 89 iken 90 oldu"
cp "$BAK/b77.bak" bedrock/build.py

# 78) Ilk sahis elinin 1.26.70'te baktigi degisken hesaplanmasin (taban 1.26.50'den kopyaydi)
cp bedrock/build.py "$BAK/b78.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = "        \"v.mainhand_map_or_photo = q.get_equipped_item_name('main_hand') == 'filled_map' || q.get_equipped_item_name('main_hand') == 'photo_item';\",\n"
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(s.replace(old, "", 1))
PYX
mut_build
run "1.26.70 ilk sahis degiskeni eksik" "v.mainhand_map_or_photo'i hesaplamiyor"
cp "$BAK/b78.bak" bedrock/build.py

# 79) Morph'un ucuncu sahis govdesi butun kemikleri gizlesin (mob gorunmez, yalniz yetenek kalir)
cp bedrock/build.py "$BAK/b79.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = '                morph_rc[f"{name}.third_person"] = base\n'
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(s.replace(old, '                morph_rc[f"{name}.third_person"] = dict(base, part_visibility=[{"*": False}])\n', 1))
PYX
mut_build
run "Morph govdesi gizli" "govde gecisi butun kemikleri gizliyor"
cp "$BAK/b79.bak" bedrock/build.py

# 80) Mutantlarin ust can cubugu kalksin (ipucu "ustte can cubugu" diyor)
cp bedrock/build.py "$BAK/b80.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = '               "minecraft:boss": {"should_darken_sky": False, "hud_range": 55, "name": m["tr"]},\n'
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(s.replace(old, "", 1))
PYX
mut_build
run "Mutantin can cubugu yok" "mutant_zombi: ust can cubugu"
cp "$BAK/b80.bak" bedrock/build.py

# 81) Mutantlar takimda dost olamasin (Lego Robot'un 1.69.0 kurali onlarda yok)
cp bedrock/build.py "$BAK/b81.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = "           cw=1.6, ch=3.6, takim_dostu=True,\n"
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(s.replace(old, "           cw=1.6, ch=3.6,\n", 1))
PYX
mut_build
run "Takimdaki mutant dost degil" "mutant_creeper: stnt:takimli ozelligi yok"
cp "$BAK/b81.bak" bedrock/build.py

# 82) Mutant Zombi'nin sag kolu yururken oynamasin (paketteki animasyondan kemik duser)
cp "$RP/animations/mutant_zombi.animation.json" "$BAK/mzanim.bak"
python3 - <<'PYX'
import json
p = "bedrock/super_tnt_RP/animations/mutant_zombi.animation.json"
d = json.load(open(p, encoding="utf-8"))
del d["animations"]["animation.stnt_mutant_zombi.move"]["bones"]["mz_arm_r"]
json.dump(d, open(p, "w", encoding="utf-8"), indent=1)
PYX
run "Mutant Zombi kolu kaskati" "mutant_zombi: 'mz_arm_r' yururken"
cp "$BAK/mzanim.bak" "$RP/animations/mutant_zombi.animation.json"

# 83) Mutant morph'lari blok kiliklarinin ONUNE girsin (1.68.0 hatasinin tekrari)
cp bedrock/build.py "$BAK/b83.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = "MORPHS = MORPHS_VANILLA + MORPHS_OWN + BLOCK_MORPHS + MORPHS_MUTANT\n"
assert s.count(old) == 1
new = ("for _i, _m in enumerate(MORPHS_MUTANT):\n"
       "    _m['n'] = len(MORPHS_VANILLA) + len(MORPHS_OWN) + 1 + _i\n"
       "for _m in BLOCK_MORPHS:\n"
       "    _m['n'] += len(MORPHS_MUTANT)\n"
       "MORPHS = MORPHS_VANILLA + MORPHS_OWN + MORPHS_MUTANT + BLOCK_MORPHS\n")
io.open(p, "w", encoding="utf-8").write(s.replace(old, new, 1))
PYX
mut_build
run "Mutant morph'lari numaralari kaydiriyor" "morph blok_tas: numarasi 89 iken 93 oldu"
cp "$BAK/b83.bak" bedrock/build.py

# 84) Yumurta ipucu sicrama menzilini yanlis soylesin (sayi tablodan gelmiyor)
cp bedrock/build.py "$BAK/b84.bak"
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
old = "{mb['far']} bloğa kadar uzaktan"
assert s.count(old) == 1
io.open(p, "w", encoding="utf-8").write(s.replace(old, "20 bloğa kadar uzaktan", 1))
PYX
mut_build
run "Mutant Creeper ipucu menzili yanlis" "mutant_creeper: mob ipucu far=12"
cp "$BAK/b84.bak" bedrock/build.py

cp "$BAK/build.bak" bedrock/build.py
exec 3>&- 4>&-            # istek ucu kapaninca kuyruk sureci biter
wait "$QPID" || { echo "kuyruk sureci hata ile bitti" >&2; exit 1; }

# Kuyruktaki tum statik mutasyonlari paralel kos (hardlink + --no-zip + --reuse-tex)
python3 - "$BAK/jobs" "$BAK/build.bak" "$BAK/ref" <<'PYRUN'
import concurrent.futures, difflib, json, os, re, shutil, subprocess, sys

jobs_root = sys.argv[1]
base_build_src = open(sys.argv[2], encoding="utf-8").read().splitlines()
ref_root = sys.argv[3]
repo_root = os.getcwd()
bedrock_dir = os.path.join(repo_root, "bedrock")
ref_bp = os.path.join(ref_root, "super_tnt_BP")
ref_rp = os.path.join(ref_root, "super_tnt_RP")
ref_custom = os.path.join(ref_root, "custom")

TEX_RE = re.compile(r'tex|png|icon|GLYPH|SYMBOL|color|PORTAL|FIRE|DISGUISES|pack_icon|tnt_face|compose|BLOCK_FACES|decor_texture|flipbook|araba|frame|phase|faz|nabiz|flicker|vortex|spark', re.I)

def overlay_tree(src, dst, rels):
    """dst'yi src'nin gorunumu olarak kur. Dokunulan yollarin (rels, src'ye
    gore) uzerindeki klasorler gercek klasor, geri kalan her girdi src'ye
    symlink. Dokunulan dosyanin kendisi baglanmaz: cagiran onu ya yazar ya da
    silinmis birakir. Eskiden butun BP ya da RP agaci dosya dosya hardlink
    ediliyordu (~500 baglanti/mutasyon, sonunda da ~500 silme); simdi yalniz
    yol uzerindeki klasorlerin girdileri. check_pack os.walk'u followlinks ile
    yapar, ayni dosya kumesini gorur."""
    os.makedirs(dst, exist_ok=True)
    alt = {}
    for r in rels:
        bas, _, kalan = r.partition("/")
        alt.setdefault(bas, []).append(kalan)
    for ad in os.listdir(src):
        s, d = os.path.join(src, ad), os.path.join(dst, ad)
        if ad not in alt:
            os.symlink(s, d)
        elif os.path.isdir(s) and not os.path.islink(s):
            overlay_tree(s, d, [k for k in alt[ad] if k])
        # else: dokunulan dosya — cagiran yazar ya da silinmis birakir.
    # src'de olmayan (yeni) bir yolun klasorlerini cagiran makedirs ile kurar.

def can_reuse_tex(mut_build_path):
    cur = open(mut_build_path, encoding="utf-8").read().splitlines()
    for ln in difflib.unified_diff(base_build_src, cur, n=0):
        if ln.startswith("@@"):
            m = re.search(r'-(\d+)', ln)
            if m and 1790 <= int(m.group(1)) <= 3850:
                return False
            continue
        if ln.startswith(("+++", "---")):
            continue
        if TEX_RE.search(ln):
            return False
    return True

env_base = os.environ.copy()
env_base["STNT_BEDROCK_DIR"] = bedrock_dir
env_base["STNT_REPO_ROOT"] = repo_root
env_base["STNT_TOOLS_DIR"] = os.path.join(bedrock_dir, "tools")
env_base["PYTHONDONTWRITEBYTECODE"] = "1"

job_dirs = sorted(os.path.join(jobs_root, d) for d in os.listdir(jobs_root))
workers = max(1, min(os.cpu_count() or 4, 8))

def run_one(jdir):
    meta = json.load(open(os.path.join(jdir, "meta.json"), encoding="utf-8"))
    pack = os.path.join(jdir, "pack")
    os.makedirs(pack, exist_ok=True)
    build_py = os.path.join(jdir, "build.py") if meta["build_changed"] else os.path.join(bedrock_dir, "build.py")
    out = ""
    if meta["need_build"]:
        os.symlink(ref_custom, os.path.join(pack, "custom"))
        cmd = [sys.executable, build_py, "--no-zip", "--out-dir", pack]
        if meta["build_changed"] and can_reuse_tex(build_py):
            cmd += ["--reuse-tex", ref_rp]
        b = subprocess.run(cmd, capture_output=True, text=True, env=env_base)
        if b.returncode != 0:
            out = (b.stdout or "") + (b.stderr or "")
    else:
        all_touch = meta["changed"] + meta["deleted"]
        for side, ref_side in (("super_tnt_BP", ref_bp), ("super_tnt_RP", ref_rp), ("custom", ref_custom)):
            pre = f"bedrock/{side}/"
            rels = [p[len(pre):] for p in all_touch if p.startswith(pre)]
            if rels:
                overlay_tree(ref_side, os.path.join(pack, side), rels)
            else:
                os.symlink(ref_side, os.path.join(pack, side))
        for fp in meta["deleted"]:
            rel = fp[len("bedrock/"):]
            tp = os.path.join(pack, rel)
            if os.path.exists(tp):
                os.unlink(tp)
        for fp in meta["changed"]:
            rel = fp[len("bedrock/"):]
            tp = os.path.join(pack, rel)
            os.makedirs(os.path.dirname(tp), exist_ok=True)
            if os.path.exists(tp):
                os.unlink(tp)
            shutil.copy2(os.path.join(jdir, "overlay", fp), tp)
    if not out:
        chk_py = os.path.join(jdir, "check_pack.py") if meta.get("chk_changed") else os.path.join(repo_root, "bedrock/tools/check_pack.py")
        r = subprocess.run(
            [sys.executable, chk_py,
             "--pack-root", pack, "--build-py", build_py],
            capture_output=True, text=True, env=env_base,
        )
        out = (r.stdout or "") + (r.stderr or "")
    # Is paketini isci hemen silsin: yeniden uretilen paket ~1000 dosya.
    # Eskiden hepsi en sonda, cikis trap'inin tek bir rm -rf'inde siliniyordu
    # (yuklu makinede ~7 s, tek is parcacigi). symlink'ler izlenmez.
    shutil.rmtree(pack, ignore_errors=True)
    ok = bool(re.search(meta["expect"], out))
    return meta["name"], meta["expect"], ok, out

passed = failed = 0
with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as ex:
    for name, expect, ok, out in ex.map(run_one, job_dirs):
        if ok:
            print(f"  YAKALADI  {name}")
            passed += 1
        else:
            print(f"  KACIRDI   {name}  (beklenen: {expect})")
            for ln in out.strip().splitlines()[:4]:
                print(f"            {ln}")
            failed += 1

print()
print("paket yeniden uretildi")
print(f"yakalanan {passed} / kacirilan {failed}")
sys.exit(0 if failed == 0 else 1)
PYRUN
