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
# Yarida kesilen bir kosu mutasyonlu build.py birakiyordu (sim/mutations.sh
# bunu zaten yapiyordu). Cikista kaynagi geri al ve paketi yeniden uret.
trap 'cp "$BAK/build.bak" bedrock/build.py; rm -rf bedrock/__pycache__;
      python3 bedrock/build.py > /dev/null 2>&1; rm -rf "$BAK"' EXIT
pass=0
fail=0

run() {   # run <ad> <beklenen metin parcasi>
  rm -rf bedrock/__pycache__          # bkz. check_pack.py: bayat .pyc tuzagi
  out=$(python3 bedrock/tools/check_pack.py 2>&1)
  if echo "$out" | grep -q "$2"; then
    echo "  YAKALADI  $1"
    pass=$((pass + 1))
  else
    echo "  KACIRDI   $1  (beklenen: $2)"
    echo "$out" | head -3 | sed 's/^/            /'
    fail=$((fail + 1))
  fi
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
python3 bedrock/build.py > /dev/null 2>&1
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
python3 bedrock/build.py > /dev/null 2>&1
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
python3 bedrock/build.py > /dev/null 2>&1
run "iki seyin adi ayni" "adi hem"
cp "$BAK/build.bak" bedrock/build.py
python3 bedrock/build.py > /dev/null 2>&1      # paketi geri getir, sonraki mutasyon temiz bassin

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
python3 bedrock/build.py > /dev/null 2>&1
run "Kalp Baltasi yine kiriliyor" "dayaniklilik bileseni duruyor"
cp "$BAK/build.bak" bedrock/build.py
python3 bedrock/build.py > /dev/null 2>&1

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
python3 bedrock/build.py > /dev/null 2>&1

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
python3 bedrock/build.py > /dev/null 2>&1
run "ikon arkaplani yine boyali" "arkaplani boyali"
cp "$BAK/build.bak" bedrock/build.py
python3 bedrock/build.py > /dev/null 2>&1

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
python3 bedrock/build.py > /dev/null 2>&1
run "blok kiliginin ustu yan dokusu" "ust/alt yuz gecisi yok"
cp "$BAK/build.bak" bedrock/build.py
python3 bedrock/build.py > /dev/null 2>&1

# 26) Bir ikonun cizimi silinsin -> SYMBOL_IDS'te var ama bos kare uretiliyor
python3 - <<'PYX'
import io
p = "bedrock/build.py"
s = io.open(p, encoding="utf-8").read()
s = s.replace('    elif iid == "lightning_spell":', '    elif iid == "__yok__":', 1)
io.open(p, "w", encoding="utf-8").write(s)
PYX
python3 bedrock/build.py > /dev/null 2>&1
run "ikonun cizimi unutulmus" "neredeyse bos"
cp "$BAK/build.bak" bedrock/build.py
python3 bedrock/build.py > /dev/null 2>&1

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
python3 bedrock/build.py > /dev/null 2>&1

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
python3 bedrock/build.py > /dev/null 2>&1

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
python3 bedrock/build.py > /dev/null 2>&1
run "warden morph'unun durus pozu yok" "kollar bacaklara yapisir"
cp "$BAK/b37.bak" bedrock/build.py
python3 bedrock/build.py > /dev/null 2>&1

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
python3 bedrock/build.py > /dev/null 2>&1
run "poz animasyonu oyuncuya baglanmamis" "animate listesine eklenmemis"
cp "$BAK/b38.bak" bedrock/build.py
python3 bedrock/build.py > /dev/null 2>&1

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
python3 bedrock/build.py > /dev/null 2>&1
run "cakmak ipucu kullanim sayisi kodla celisiyor" "32 kullanim yazmiyor"
cp "$BAK/b39.bak" bedrock/build.py
python3 bedrock/build.py > /dev/null 2>&1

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
python3 bedrock/build.py > /dev/null 2>&1
run "Tamir sozu var, enchantable yok" "enchantable degil"
cp "$BAK/b40.bak" bedrock/build.py
python3 bedrock/build.py > /dev/null 2>&1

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
python3 bedrock/build.py > /dev/null 2>&1
run "Patlayici Kum TNT gucunde degil" "TNT gucunde degil"
cp "$BAK/b41.bak" bedrock/build.py
python3 bedrock/build.py > /dev/null 2>&1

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
python3 bedrock/build.py > /dev/null 2>&1
run "Patlayici Kum ipucu zinciri soylemiyor" "zinciri soylemiyor"
cp "$BAK/b42.bak" bedrock/build.py
python3 bedrock/build.py > /dev/null 2>&1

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
python3 bedrock/build.py > /dev/null 2>&1
run "Lego bloklari cikintisiz" "Lego cikintisiz"
cp "$BAK/b43.bak" bedrock/build.py
python3 bedrock/build.py > /dev/null 2>&1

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
python3 bedrock/build.py > /dev/null 2>&1
run "bir TNT amblemsiz kalmis" "amblemi yok"
cp "$BAK/b44.bak" bedrock/build.py
python3 bedrock/build.py > /dev/null 2>&1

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
python3 bedrock/build.py > /dev/null 2>&1
run "amblemler hic basilmiyor" "ayirt edilemeyecek kadar benzer"
cp "$BAK/b45.bak" bedrock/build.py
python3 bedrock/build.py > /dev/null 2>&1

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
python3 bedrock/build.py > /dev/null 2>&1
run "ates dokusu tek kare" "animasyon yok"
cp "$BAK/b46.bak" bedrock/build.py
python3 bedrock/build.py > /dev/null 2>&1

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
python3 bedrock/build.py > /dev/null 2>&1
run "ates kareleri birbirinin ayni" "butun kareler ayni"
cp "$BAK/b47.bak" bedrock/build.py
python3 bedrock/build.py > /dev/null 2>&1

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
python3 bedrock/build.py > /dev/null 2>&1
run "iki TNT ayni tarife dusuyor" "ayni tarif"
cp "$BAK/b48.bak" bedrock/build.py
python3 bedrock/build.py > /dev/null 2>&1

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
python3 bedrock/build.py > /dev/null 2>&1
run "tarifte olmayan malzeme" "vanilla esya/blok yok"
cp "$BAK/b49.bak" bedrock/build.py
python3 bedrock/build.py > /dev/null 2>&1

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
python3 bedrock/build.py > /dev/null 2>&1
run "ipucunda tarif cumlesi yok" "tarif cumlesi yok"
cp "$BAK/b50.bak" bedrock/build.py
python3 bedrock/build.py > /dev/null 2>&1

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
python3 bedrock/build.py > /dev/null 2>&1
run "tarifte unlock yok" "unlock yok"
cp "$BAK/b51.bak" bedrock/build.py
python3 bedrock/build.py > /dev/null 2>&1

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
python3 bedrock/build.py > /dev/null 2>&1
run "bir esyanin tarifi yok" "NO_RECIPE"
cp "$BAK/b52.bak" bedrock/build.py
python3 bedrock/build.py > /dev/null 2>&1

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
python3 bedrock/build.py > /dev/null 2>&1
run "esya ad anahtari .name ekli" "ad satiri yok"
cp "$BAK/b53.bak" bedrock/build.py
python3 bedrock/build.py > /dev/null 2>&1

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
python3 bedrock/build.py > /dev/null 2>&1
run "form dugmesinde §7" "gorunmez"
cp "$BAK/b54.bak" bedrock/build.py
python3 bedrock/build.py > /dev/null 2>&1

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
python3 bedrock/build.py > /dev/null 2>&1
run "eylem cubugu esya/blok ayrimi yok" "ITEM_IDS kullanilmiyor"
cp "$BAK/b55.bak" bedrock/build.py
python3 bedrock/build.py > /dev/null 2>&1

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
python3 bedrock/build.py > /dev/null 2>&1
run "portal bloklari geometrisiz (duz kup)" "3B portal geometrisi bagli degil"
cp "$BAK/b56.bak" bedrock/build.py
python3 bedrock/build.py > /dev/null 2>&1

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
python3 bedrock/build.py > /dev/null 2>&1
run "portal girdabi tek kare" "animasyon yok"
cp "$BAK/b57.bak" bedrock/build.py
python3 bedrock/build.py > /dev/null 2>&1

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
python3 bedrock/build.py > /dev/null 2>&1
run "oyuncu movement bileseni eksik" "minecraft:movement 0.1 degil"
cp "$BAK/b58.bak" bedrock/build.py
python3 bedrock/build.py > /dev/null 2>&1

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
python3 bedrock/build.py > /dev/null 2>&1
run "Sari Araba surus bileseni eksik" "input_ground_controlled yok"
cp "$BAK/b59.bak" bedrock/build.py
python3 bedrock/build.py > /dev/null 2>&1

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
python3 bedrock/build.py > /dev/null 2>&1
run "Sari Araba yurume hizinda" "araba hizi yurumeden hizli degil"
cp "$BAK/b60.bak" bedrock/build.py
python3 bedrock/build.py > /dev/null 2>&1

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
python3 bedrock/build.py > /dev/null 2>&1
run "Sari Araba riding_y_offset eksik" "riding_y_offset icinde stnt:sari_araba yok"
cp "$BAK/b61.bak" bedrock/build.py
python3 bedrock/build.py > /dev/null 2>&1

# 62) sound_definitions.json eksik olsun -> araba sesleri oyun icinde hic calismaz
rm -f bedrock/super_tnt_RP/sounds/sound_definitions.json
run "araba sound_definitions.json eksik" "sound_definitions.json yok"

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
python3 bedrock/build.py > /dev/null 2>&1
run "araba st:speed ozelligi eksik" "st:speed client_sync float ozelligi yok"
cp "$BAK/b63.bak" bedrock/build.py
python3 bedrock/build.py > /dev/null 2>&1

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
python3 bedrock/build.py > /dev/null 2>&1
run "araba st:wheel ozelligi eksik" "st:wheel client_sync float ozelligi yok"
cp "$BAK/b64.bak" bedrock/build.py
python3 bedrock/build.py > /dev/null 2>&1

echo
python3 bedrock/build.py > /dev/null && echo "paket yeniden uretildi"
echo "yakalanan $pass / kacirilan $fail"
[ "$fail" -eq 0 ]
