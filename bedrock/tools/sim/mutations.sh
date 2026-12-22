#!/bin/bash
# run.mjs gercekten bir sey yakaliyor mu?
#
#     bash bedrock/tools/sim/mutations.sh
#
# Hep gecen bir test, gecmesi anlamsiz bir testtir. Bu betik build.py'yi kasten
# bozup run.mjs'in dustugunu dogrular, sonra geri alir. Her mutasyon GERCEKTEN
# yasanmis bir hatanin ta kendisi; yanlarindaki sayilar mutasyonlu kosudan
# olculmustur, tahmin degildir.
#
# Calisma agacina HIC yazmaz: her mutasyon $BAK/build.bak'tan okur, mutantini
# $BAK/mutant.py'ye yazar, run() onu kendi is klasorune tasir. Bu yuzden
# test.sh bu betigi statik mutasyonlarla (bedrock/build.py'yi yerinde bozan)
# AYNI ANDA kosturabilir. Istege bagli arguman: mutasyonlarin kaynagi olan
# build.py (varsayilan bedrock/build.py); test.sh onu bastan kopyalayip verir.
set -u
cd "$(dirname "$0")/../../.." || exit 1
KAYNAK=${1:-bedrock/build.py}
BAK=$(mktemp -d)
trap 'rm -rf "$BAK"' EXIT
trap 'exit 143' TERM
trap 'exit 130' INT
cp "$KAYNAK" "$BAK/build.bak" || exit 1
mkdir -p "$BAK/jobs"
JOB_N=0

run() {   # run <ad> <beklenen metin parcasi> — paralel kuyruga al
  JOB_N=$((JOB_N + 1))
  local jdir
  jdir=$(printf "%s/jobs/%03d" "$BAK" "$JOB_N")
  mkdir -p "$jdir"
  # Mutasyon mutant.py'yi yazamadiysa mv hata verir; is build.py'siz kalir ve
  # KACIRDI olarak gorunur (bozulmamis kaynagi sessizce sinamaz).
  mv "$BAK/mutant.py" "$jdir/build.py"
  printf '%s' "$1" > "$jdir/ad"
  printf '%s' "$2" > "$jdir/beklenen"
}

echo "sim mutasyonlari:"

# 1) tick butcesi yeniden DEGISTIRILEN blogu saysin (olculdu: 113 323 getBlock/tick)
python3 - "$BAK" <<'PY'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
a = '''                d++;
                try {
                  const b = dim.getBlock({ x: cx + bx, y: cy + by, z: cz + bz }); if (!b) continue;'''
assert s.count(a) == 1, s.count(a)
s = s.replace(a, a.replace("                d++;\n", "", 1), 1)
a = '''                  b.setType(yerine);
                } catch (e) {}'''
assert s.count(a) == 1, s.count(a)
s = s.replace(a, a.replace("b.setType(yerine);", "b.setType(yerine); d++;", 1), 1)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s)
PY
run "tick butcesi sonucu sayiyor (donma)" "tick basina is sinirli"

# 2) applyKnockback'in 2.x nesne bicimi (Ziplatan TNT hic firlatmiyordu)
python3 - "$BAK" <<'PY'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
s = s.replace('''              try { e.applyKnockback(rnd(0.6), rnd(0.6), 0.9, s.force * 1.2); }
              catch (e2) { e.applyKnockback({ x: rnd(0.6), z: rnd(0.6) }, s.force * 1.2); }''',
              '''              e.applyKnockback({ x: rnd(0.6), z: rnd(0.6) }, s.force * 1.2);''', 1)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s)
PY
run "yanlis applyKnockback imzasi" "Ziplatan TNT oyuncuyu firlatiyor"

# 3) creeper morph'u kendi patlamasinda olsun (olculdu: can 0.0)
python3 - "$BAK" <<'PY'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
s = s.replace('    try { p.addEffect("resistance", 60, { amplifier: 4, showParticles: false }); } catch (e) {}\n', '', 1)
s = s.replace('''    if (hp !== null) {
      system.runTimeout(() => {''', '''    if (false) {
      system.runTimeout(() => {''', 1)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s)
PY
run "creeper morph'u kendini olduruyor" "kendi patlamasinda olmuyor"

# 4) Kara Delik'te cekme yeniden try'in ilk satiri olsun (korluk+hasar dusuyordu)
python3 - "$BAK" <<'PY'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
s = s.replace('''            try {
              if (e.typeId === "minecraft:player") e.applyKnockback(dx / len, dz / len, 0.5, 0.1);
              else e.applyImpulse({ x: dx / len * 0.5, y: 0.1, z: dz / len * 0.5 });
            } catch (e2) {}''',
              '''            e.applyImpulse({ x: dx / len * 0.5, y: 0.1, z: dz / len * 0.5 });''', 1)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s)
PY
run "Kara Delik oyuncuda sessizce dusuyor" "Kara Delik oyuncuyu kor ediyor"

# 5) takma ad donusum dongusunde okunmasin (isim bes tick sonra kaybolurdu)
python3 - "$BAK" <<'PY'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
s = s.replace('''(nickOf(p) || p.name);''', '''p.name;''', 1)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s)
PY
run "takma adi dongu siliyor" "donusum dongusu takma adi SILMIYOR"

# 6) Craft Axe hacim tavani kalksin (25 milyon pozisyon tek tick'te)
python3 - "$BAK" <<'PY'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
s = s.replace("const CRAFT_AXE_MAX = 20000;", "const CRAFT_AXE_MAX = 99999999;", 1)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s)
PY
run "Craft Axe hacim tavani yok" "cok buyuk alan reddediliyor"

# 7) Temizleyici TNT boyutu sifirlamasin (ipucunun ikinci yarisi:
#    "efektleri VE BOYUT degisikliklerini temizler")
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
line = '              if (e.typeId === "minecraft:player") { try { e.triggerEvent("st:size___SIZE_DEFAULT__"); } catch (x) {} }\n'
assert s.count(line) == 1
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(line, "", 1))
PYX
run "Temizleyici TNT boyutu birakiyor" "boyutu normale donduruyor"

# 8) blok kirinca kiliga girme kancasi elde esya aramasin -> her kirmada donusur
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = '    if (held !== "stnt:blok_kiligi") return;'
assert s.count(old) == 1
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, "", 1))
PYX
run "blok kiligi elde olmadan da donusturuyor" "esya elde degilken blok kirmak donusturmuyor"

# 9) yerlesme izgaraya hizalanmasin -> blok gibi durmaz, yarim karede kalir
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = '        return { x: x + dx + 0.5, y: y + dy, z: z + dz + 0.5 };'
new = '        return { x: x + dx, y: y + dy, z: z + dz };'
assert s.count(old) == 1
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, new, 1))
PYX
run "yerlesme kare ortasina hizalamiyor" "kare ortasina hizalaniyor"

# 10) cikis yolu kapansin -> cocuk blok kiliginda MAHSUR kalir
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = '''    morphTo(pl, "st:morph_human", "İnsana geri döndün");\n    return;'''
assert s.count(old) == 1, s.count(old)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, '    return;', 1))
PYX
run "blok kiligindan cikis yolu yok" "insana donuluyor"

# 11) sinirsiz can tazeleme dongusu kalksin -> "hic bitmez" sozu tutulmaz
python3 - "$BAK" <<'PYX'
import io, sys, re
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = 'p.addEffect("health_boost", __FOREVER_TICKS__, { amplifier: __BOOST_AMP__, showParticles: false });'
assert s.count(old) == 1
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, 'void 0;', 1))
PYX
run "sinirsiz can tazelenmiyor" "dongu efekti tazeliyor"

# 12) geri alma yolu kapansin -> cocuk sinirsiz candan bir daha cikamaz
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = '              try { e.setDynamicProperty(FOREVER_PROP, undefined); } catch (x) {}\n'
assert s.count(old) == 1
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, '', 1))
PYX
run "Temizleyici sinirsiz cani geri alamiyor" "suresiz cani geri aliyor"

# 13) Among Us Rapor yine harcanmasin -> "Tek kullanimlik" diyen ipucu yalan
#     olur; cocuk kardesini 3 saniyede bir sinirsiz oldurur
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = '          consumeHeld(player, "stnt:among_us_report");\n'
assert s.count(old) == 1
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, '', 1))
PYX
run "rapor harcanmiyor" "envanterden dusuyor"

# 14) olum boyutu/kiligi sifirlamasin -> minicik olen cocuk minicik uyanir ve
#     geri donmenin yolunu bulamayabilir
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = '      if (p.getProperty("st:size") !== __SIZE_DEFAULT__) p.triggerEvent("st:size___SIZE_DEFAULT__");'
assert s.count(old) == 1
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, '      void 0;', 1))
PYX
run "olunce boyut sifirlanmiyor" "olunce boyut normale dondu"

# 15) dunyaya girerken kilik SIFIRLANSIN -> her acilista cocugun kiligi bozulur
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = '    if (ev.initialSpawn) return;\n'
assert s.count(old) == 1
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, '', 1))
PYX
run "dunyaya girerken kilik bozuluyor" "dunyaya girerken kilik korunuyor"

# 16) POV kamerasinin goz yuksekligi olceklenmesin -> kucukken dunya buyuk
#     gorunmez, kamera sadece normal goz hizasinda durur
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = "const eye = loc.y + (head.y - loc.y) * scale;"
assert s.count(old) == 1
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(
    s.replace(old, "const eye = head.y;", 1))
PYX
run "POV kamerasi olceklenmiyor" "kucukken goz ALCALIYOR"

# 17) normale donunce kamera birakilmasin -> cocuk scripted kamerada mahsur
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = "      if (camState.has(p.id)) releaseCamera(p);"
assert s.count(old) == 1
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, "      void 0;", 1))
PYX
run "normale donunce kamera birakilmiyor" "normal boyutta kamera birakiliyor"

# 18) bir esyanin eylemi sessizce hicbir sey yapmasin -> "gorunur bir sey
#     yapiyor" taramasi bunu yakalamali (kod calisir, cocuk hicbir sey gormez)
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
# Ayni satir dosyada uc yerde geciyor; hedef 'case "tunnel"' blogundaki.
i = s.index('case "tunnel": {')
j = s.index("\n", i) + 1
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s[:j] + "        break;\n" + s[j:])
PYX
run "Delici sessizce hicbir sey yapmiyor" "sessiz kalan"

# 19) Craft Axe'in tick butcesi kalksin -> kabul edilen alanin tamami TEK
#     tick'te taranir; masif tasin icini doldurmaya calisan cocukta 8000
#     getBlock tek callback'te ve tablet takilir
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = "const CRAFT_AXE_PER_TICK = 700;"
assert s.count(old) == 1
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(
    s.replace(old, "const CRAFT_AXE_PER_TICK = 999999;", 1))
PYX
run "Craft Axe tick butcesi yok" "tick'e bolunerek taraniyor"

# 20) buyume tavan kontrolu kalksin -> cocuk bir bloklik boslukta buyuyup
#     bloklarin icinde sikisir
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = "          if (SIZE_H[hedef] > SIZE_H[sz] && !tavanVarMi(player, SIZE_H[hedef])) {"
assert s.count(old) == 1
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, "          if (false) {", 1))
PYX
run "tavan kontrolu yok" "tavan altinda buyume reddediliyor"

# 21) blok kiligi yine bellekteki tabloya bagli olsun -> dunya yeniden
#     yuklenince cocuk blok gorunur ama ne yerlesebilir ne insana donebilir
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = "  return BLOCK_MORPH_BY_N[m] || BLOCK_MORPH_BY_N[String(m)] || null;"
assert s.count(old) == 1
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(
    s.replace(old, "  return (blockNickTmp && blockNickTmp.get(pl.id)) || null;", 1))
PYX
run "blok kiligi yeniden yuklemede kayboluyor" "insana donulebiliyor"

# 22) Kalp Baltasi oyuncuya yine ek hasar versin -> tek vurusta oldurur,
#     oysa ipucu "agir hasar" diyor
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = '        if (ev.hurtEntity.typeId !== "minecraft:player") ev.hurtEntity.applyDamage(1000);'
assert s.count(old) == 1
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(
    s.replace(old, "        ev.hurtEntity.applyDamage(1000);", 1))
PYX
run "Kalp Baltasi oyuncuyu tek vurusta olduruyor" "oyuncuyu tek vurusta oldurmuyor"

# 23) Su TNT yine ates blogunu atlasin -> ipucu "atesleri sondurur" diyor ama
#     cocuk atesin ustune atinca hicbir sey olmuyor
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = ('                if (s.onlyAir && t !== "minecraft:air"\n'
       '                    && !(s.douses && t === "minecraft:fire")) continue;')
assert s.count(old) == 1
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(
    s.replace(old, '                if (s.onlyAir && t !== "minecraft:air") continue;', 1))
PYX
run "Su TNT atesi sondurmuyor" "ates blogunu gercekten sonduruyor"

# 24) ipucunun vaat ettigi ses calinmasin -> "cingirak sesiyle" bos bir soz olur
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = '        if (s.sound) { try { dim.playSound(s.sound, c, { volume: 1.2 }); } catch (e) {} }'
assert s.count(old) == 1
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, "", 1))
PYX
run "vaat edilen ses calinmiyor" "cingirak sesini caliyor"

# 25) firtina yine 20 dakika sursun -> haritanin obur ucundeki kardesin de
#     basina yildirim iner
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = "if (s.weather) { try { dim.setWeather(s.weather, s.weatherTicks || 1200); } catch (e) {} }"
assert s.count(old) == 1
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(
    s.replace(old, 'if (s.weather) { try { dim.setWeather(s.weather, 24000); } catch (e) {} }', 1))
PYX
run "firtina 20 dakika suruyor" "2 dakikadan uzun hava birakmiyor"

# 26) transform TNT'leri hicbir blok yazmasin -> Gokkusagi, Makarna, Seker,
#     Gulen Yuz, Karisik Kurusuk, Elmas Diyari ve Lego TNT ici bos kalir.
#     Bu yedisi ESKIDEN testi geciyordu: "blok degisti" olcumu TNT'nin KENDI
#     blogunu sayiyordu, o yuzden her zaman dogruydu.
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = "                b.setType(pal[Math.abs(tx * 7 + ty * 13 + tz * 17) % pal.length]);"
assert s.count(old) == 1
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, "                ;", 1))
PYX
run "transform TNT'leri hicbir blok degistirmiyor" "rainbow_tnt (transform: blok yok)"

# 27) place TNT'leri hicbir blok koymasin -> Buz, Olumcul Su, Mob Dondurucu,
#     Nether, End ve Dag TNT bos patlar
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = "                b.setType(s.block);"
assert s.count(old) == 1
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, "                ;", 1))
PYX
run "place TNT'leri hicbir blok koymuyor" "freeze_tnt (place: blok yok)"

# 28) status TNT'leri hicbir efekt uygulamasin -> Nukleer, Redstone, Pirt ve
#     Uyku TNT yalnizca patlar. Sahte createExplosion'un hasari bunu
#     ortuyordu; artik PATLAMA DISI vurus araniyor.
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = "              e.addEffect(ef.id, ef.seconds * 20, { amplifier: ef.amp || 0, showParticles: true });"
assert s.count(old) == 1
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, "              ;", 1))
PYX
run "status TNT'leri hicbir efekt uygulamiyor" "nuclear_tnt (status: etki yok)"

# 29) anlik olduren TNT kimseyi oldurmesin -> Zeynep Redstone (r=30) ve Elmas
#     Zirh (r=40) TNT kimseyi olduremeden testi geciyordu
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = "            e.applyDamage(1000);"
assert s.count(old) == 1
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, "            ;", 1))
PYX
run "anlik olduren TNT kimseyi oldurmuyor" "elmas_zirh_tnt (instakill: hasar yok)"

# 30) blok kiran TNT hicbir blok kirmasin -> Bedrock, Cam, Kiyamet, Odun ve
#     Komut TNT. Eskiden ONCEKI TNT'nin hala calisan isi bunlarin blok
#     sayisini degistiriyor ve bes TNT birden bedavaya geciyordu.
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = '                b.setType(yerine);'
assert s.count(old) == 1
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, "                ;", 1))
PYX
run "blok kiran TNT hicbir blok kirmiyor" "bedrock_tnt (break: blok yok)"

# 31) Kutu isinin tick butcesi kalksin -> duz bir duvar secildiginde tek
#     tick'te 10 000 getBlock, tablet takilir
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = "    const end = Math.min(vol, i + step);"
assert s.count(old) == 1
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, "    const end = vol;", 1))
PYX
run "Craft Axe duz secimde tek tick'te kosuyor" "DUZ secimde de tick'e bolunuyor"

# 31b) Kutu isi butce dolunca x-diliminin kalanini atlasin (eski uc ic ice
#      dongu) -> 15x15x15'lik kutunun 600 konumu bos kalir
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = "    for (; i < end && changed < limit; i++) {"
assert s.count(old) == 1
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(
    old, "    if (i % (ny * nz)) i += ny * nz - i % (ny * nz);\n    for (; i < end && changed < limit; i++) {", 1))
PYX
run "kutu isi dilim atliyor" "kutunun tamamini dolduruyor"

# 32) Ejderha Nefesi yine yakalanan oyuncudan kimlik okusun -> cocuk cikinca
#     bulut her atisinda istisna atar. (Dongunun KALICI oldugu iddiasi
#     olculdu ve dogru cikmadi: bitis kosulu `t >= total` oldugu icin bir
#     sonraki atis-disi tick bitisi calistiriyor.)
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = "        if (e.id === pid) { try { e.applyDamage(a.damage); } catch (err) {} continue; }"
assert s.count(old) == 1
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(
    old, "        if (e.id === player.id) { try { e.applyDamage(a.damage); } catch (err) {} continue; }", 1))
PYX
run "Ejderha Nefesi bulutu cikan sahibinde istisna atiyor" "sahibi oyundan cikinca istisna atmiyor"

# 33) Mega Agac yine yakalanan oyuncudan kimlik okusun -> cocuk cikinca
#     treeBusy'de kimlik kalir, ayni kimlikle geri girse de esya calismaz
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = "      treeBusy.delete(treePid);"
assert s.count(old) == 1
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(
    s.replace(old, "      treeBusy.delete(player.id);", 1))
PYX
run "Mega Agac cikan oyuncudan sonra kilitleniyor" "cikan oyuncudan sonra kilitlenmiyor"

# 34) gecici blok kaydi dunyaya yazilmasin -> geri alma yine yalnizca
#     bellekte kalir: cocuk 10 saniye dolmadan oyundan cikinca su sonsuza
#     kadar durur (buz TNT'de pencere 30 saniye)
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = "          const tid = tempEkle(dim.id, cx, cy, cz, r, s.block, s.tempSeconds);"
assert s.count(old) == 1
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(
    s.replace(old, '          const tid = "kayitsiz";', 1))
PYX
run "gecici blok kaydi dunyaya yazilmiyor" "yeniden yuklemeden sonra su geri aliniyor"

# 35) sure dunya saati yerine tick sayacina baglansin -> iki saat farkli
#     taban kullaniyor: supurge kaydi ANINDA suresi dolmus sayar ve suyu
#     konar konmaz siler. (Gercekte de ayni sinif: tick sayaci yeniden
#     yuklemede sifirlanir, dunya saati sifirlanmaz.)
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = "  a.push({ i: id, d: dimId, x, y, z, r, b: blok, t: wclock() + saniye * 20, m: 1 });"
assert s.count(old) == 1
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(
    s.replace(old, "  a.push({ i: id, d: dimId, x, y, z, r, b: blok, t: system.currentTick + saniye * 20, m: 1 });", 1))
PYX
run "gecici blok suresi tick sayacina bagli" "gecici blok suresi DUNYA saatine gore yaziliyor"

# 36) varis kaydi olmasin -> bekleme suresi dolunca iki ates arasinda ping-pong
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = "      if (arr && arr.d === p.dimension.id && arr.x === at.x && arr.y === at.y && arr.z === at.z) continue;"
assert s.count(old) == 1
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, "", 1))
PYX
run "ender atesi varista geri isinliyor (ping-pong)" "varista geri sicramiyor"

# 37) tasinan totem baska yuvada mi diye bakilmasin -> her tasimada KOPYA
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = "          if (gone && !anySlotHas(con, eq, gone)) { try { con.setItem(i, restoreUnending(gone)); next[i] = gone; } catch (e) {} }"
assert s.count(old) == 1
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(
    s.replace(old, "          if (gone) { try { con.setItem(i, restoreUnending(gone)); next[i] = gone; } catch (e) {} }", 1))
PYX
run "tasinan tukenmez totem kopyalaniyor" "KOPYALANMIYOR"

# 38) Nether taramasi butcesiz olsun -> tek tick'te 17 bin getBlock, tablet donar
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = "    if (++n >= EF.perTick) return false;"
assert s.count(old) == 1
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, "", 1))
PYX
run "Nether taramasi tek tick'te bitiyor (donma)" "tick basina butceli"

# 39) Patlayici Kum'un patlamasi blok kirmasin -> ipucu "Blokları yıkar" diyor,
#     kazan cocuk sadece ses duyar, kum yerinde kalmis gibi olur
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = "  try { dim.createExplosion(c, KUM_POWER, { breaksBlocks: true, causesFire: false }); } catch (e) {}"
assert s.count(old) == 1
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(
    s.replace(old, "  try { dim.createExplosion(c, KUM_POWER, { breaksBlocks: false, causesFire: false }); } catch (e) {}", 1))
PYX
run "Patlayici Kum blok kirmiyor" "Patlayici Kum blok yikiyor"

# 40) patlama olayi kumu zincire almasin -> yandaki kum sessizce silinir,
#     "zincirleme patlatir" sozu bos kalir
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = """        if (b.typeId === "stnt:patlayici_kum") {  // zincir: kum da patlar (bkz. kumChain)
          kumChain(dim, b.location);
          lit++;
          continue;
        }
"""
assert s.count(old) == 1
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, "", 1))
PYX
run "patlama kumu zincire almiyor" "bir sonraki turda patliyor"

# 41) zincir tavani kalksin -> kum tarlasi tek turda patlar, tablet donar
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = "  const n0 = Math.min(KUM_PER_TICK, kumQueue.length);"
assert s.count(old) == 1
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, "  const n0 = kumQueue.length;", 1))
PYX
run "kum zinciri tek turda patliyor (donma)" "tur basina"

echo
# Yenilikler ekrani: gorulen surum YAZILMASIN -> ekran her giriste acilir
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = "    try { pl.setDynamicProperty(SEEN_PROP, VER); } catch (e) {}\n  }).catch(() => {});"
assert s.count(old) == 1, s.count(old)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(
    s.replace(old, "  }).catch(() => {});", 1))
PYX
run "yenilikler ekrani her giriste aciliyor" "ikinci giriste ekran acilmiyor"

# Yenilikler ekrani olup dirilmede DE acilsin -> her olumde ekranla karsilasir
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = "    if (!ev.initialSpawn) return;\n    // Dunya daha yuklenirken form acilmaz"
assert s.count(old) == 1
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(
    s.replace(old, "    // Dunya daha yuklenirken form acilmaz", 1))
PYX
run "yenilik ekrani olup dirilmede de aciliyor" "olup dirilince yenilik ekrani acilmiyor"

# Rehber sayfalanmasin -> tek formda 174 dugme. Minecraft boyle bir formu
# acmakta zorlaniyor; kilik menusu 135 kayitla zaten sinirda.
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = "const GUIDE_PAGE = 24;"
assert s.count(old) == 1
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(
    s.replace(old, "const GUIDE_PAGE = 999;", 1))
PYX
run "rehber sayfalanmiyor" "ilk sayfada 24 kayit + ileri + geri dugmesi var"

# Rehber ayrintisinda aciklama yerine yalniz ad -> cocuk ne yaptigini ve
# nasil yapildigini hicbir yerde okuyamaz
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = '    .body(TIPS[id] || "\u2014")'
assert s.count(old) == 1, s.count(old)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(
    s.replace(old, '    .body(NAMES[id] || "\u2014")', 1))
PYX
run "rehber ayrintisi aciklamasiz" "ayrintida yapilis cumlesi var"

# Lav Kupu TNT'nin altina degil cevresine kazsin -> ustundeki ev de lav olur
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = '        const y0 = s.down ? -2 * r - 1 : -r, y1 = s.down ? -1 : r;'
assert s.count(old) == 1, s.count(old)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, '        const y0 = -r, y1 = r;', 1))
PYX
run "Lav Kupu yukariyi da kaziyor" "ustune hic dokunmuyor"

# Lav Kupu bosluklari atlasin -> magara ve tunel olan yerde lav golu delik desik kalir
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = '                  if (t === yerine) continue;'
assert s.count(old) == 1, s.count(old)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, '                  if (t === yerine || t === "minecraft:air") continue;', 1))
PYX
run "Lav Kupu boslugu doldurmuyor" "boslugu da lavla dolduruyor"

# Buz Kupu kar tozu yerine normal kar blogu koysun -> icine batilmaz, ozelligi bozulur
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = 'block="minecraft:powder_snow"'
assert s.count(old) == 1, s.count(old)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, 'block="minecraft:snow"', 1))
PYX
run "Buz Kupu kar tozu yerine duz kar koyuyor" "kar tozuyla dolduruyor"

# Lav Kupu acik havayi da doldursun -> yamaca atilinca havada asili lav duvari
# kurulur ve asagiya lav seli akar
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = '              let zemin = !s.block;'
assert s.count(old) == 1, s.count(old)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, '              let zemin = true;', 1))
PYX
run "Lav Kupu acik havayi da dolduruyor" "yamactaki acik havayi doldurmuyor"

# Portal Silahi kapiyi oyuncuya cevirmesin -> hep ayni yone (kuzeye) bakar
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = '  if (perm && b.setPermutation) b.setPermutation(perm); else b.setType(pid);'
assert s.count(old) == 1, s.count(old)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, '  b.setType(pid);', 1))
PYX
run "Portal Silahi kapiyi oyuncuya cevirmiyor" "oyuncuya donuk yerlestiriyor"

# Portal Silahi yalniz 1 blok koysun -> 2 blok yuksekliginde kapi olusmaz
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = '            portalYariKoy(b1, pid, dir, true);'
assert s.count(old) == 1, s.count(old)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, '            ;', 1))
PYX
run "Portal Silahi 2 yerine 1 blok koyuyor" "2 blok yuksekliginde"

# Kopyalama Cubugu hedefteki anakayayi ezsin -> dunyanin tabani delinebilir
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = '                if (!dst || dst.typeId === "minecraft:bedrock") continue;'
assert s.count(old) == 1, s.count(old)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, '                if (!dst) continue;', 1))
PYX
run "Kopyalama Cubugu hedef anakayayi eziyor" "hedef anakayayi ezmiyor"

# Kopyalama Cubugu blok durumunu korumasin -> merdiven/kapi yonleri bozulur
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = '                  if (c.perm && dst.setPermutation) dst.setPermutation(c.perm);'
assert s.count(old) == 1, s.count(old)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, '                  if (false) dst.setPermutation(c.perm);', 1))
PYX
run "Kopyalama Cubugu blok durumunu koruyamiyor" "blok durumunu koruyor"

# Sari Araba comelip vurunca toplanmasin -> cocuk arabayi kaldirmak icin 40 can kirmak zorunda kalir
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = '    if (!car || !CAR_IDS.has(car.typeId)) return;'
assert s.count(old) == 1, s.count(old)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, '    return;', 1))
PYX
run "Sari Araba comelip vurunca toplanmiyor" "comelip vurunca toplaniyor"

# Murat 131 binince motor sesi calmasin -> araba sessiz kalir
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = '      try { dim.playSound("stnt.car.start", loc, { volume: 1.0, pitch: 1.0 }); } catch (e) {}'
assert s.count(old) == 1, s.count(old)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, '', 1))
PYX
run "Murat 131 binince mars sesi calmiyor" "mars sesi caliyor"

# Murat 131 mob'a carpinca hasar vermesin
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = '    if (spd >= 0.08) {'
assert s.count(old) == 1, s.count(old)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, '    if (false && spd >= 0.08) {', 1))
PYX
run "Murat 131 mob'a carpinca hasar vermiyor" "mob'a carpinca hasar veriyor"

# Murat 131 giderken st:speed guncellenmesin
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = '      try { car.setProperty("st:speed", propSpd); }'
assert s.count(old) == 1, s.count(old)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, '      try {}', 1))
PYX
run "Murat 131 tekerlek hizi senkronlanmiyor" "st:speed pozitif"

# Murat 131 giderken st:wheel guncellenmesin -> tekerlekler donmez
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = '      try { car.setProperty("st:wheel", ang); }'
assert s.count(old) == 1, s.count(old)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, '      try {}', 1))
PYX
run "Murat 131 tekerlek acisi senkronlanmiyor" "st:wheel donuyor"

# Craft Baltasi merdiveni duvar destegi olmadan koysun -> oyunda kirilir
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = '            if (!d || !ladderPerms[d]) { skipped++; return false; }'
assert s.count(old) == 1, s.count(old)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(
    s.replace(old, '            const f = d || 2; if (!ladderPerms[f]) return false; b.setPermutation(ladderPerms[f]); return true;', 1))
PYX
run "Craft Baltasi bos havaya merdiven koyuyor" "bos havaya merdiven koymuyor"

# Craft Baltasi merdiven yonunu korumasin (duz setType) -> facing_direction=0 ile kirilir
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = '        if (fill === "minecraft:ladder") {'
assert s.count(old) == 1, s.count(old)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, '        if (false && fill === "minecraft:ladder") {', 1))
PYX
run "Craft Baltasi merdiven duvar kontrolu kapali" "komsu duvar yonune"

# Lego Robot mor lazer hasari 3 kalp (6) yerine 2 olsun
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = 'const LEGO_LASER_DMG = 6;'
assert s.count(old) == 1, s.count(old)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, 'const LEGO_LASER_DMG = 2;', 1))
PYX
run "Lego Robot mor lazer hasari 3 kalp degil" "tam 3 kalp (6) hasar veriyor"

# Lego Robot yari canda can yenileme kapansin
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = '  if (!job && cur <= maxHp * 0.5 && (robotRegenCd.get(ent.id) || 0) <= now) {'
assert s.count(old) == 1, s.count(old)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, '  if (false && !job && cur <= maxHp * 0.5) {', 1))
PYX
run "Lego Robot yari canda yenilenmiyor" "yari canda kendini yeniliyor"

# Donusmus Lego Robot'un ust can cubugu (stnt:lego_robot_hud) olusmasin
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = '    syncLegoRobotHud(p, isLegoRobot, blokTutanKilik(m));'
assert s.count(old) == 1, s.count(old)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, '    // syncLegoRobotHud kapali', 1))
PYX
run "Donusmus Lego Robot ust can cubugu yok" "ust can cubugu (stnt:lego_robot_hud) olusuyor"

# Lego Robot bos elle blok alma kapali -> blok yerden alinmaz
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = 'function robotPickupBlock(pl, block, perm, alreadyBroken) {'
assert s.count(old) == 1, s.count(old)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, old + ' return false;', 1))
PYX
run "Lego Robot bos elle blok almiyor" "dokundugu blogu yerden aliyor"

# Block.isSolid 1.14.0'da yok (oyunda undefined). Uc yerin her biri ona geri
# donerse: lazer duvardan gecer / robot duvar arkasina ates eder / firlatilan
# blok duvardan gecip kaybolur (1.68.0'da oyunda boyleydi).
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = """      const b = dim.getBlock(pt);
      if (katiBlok(b)) {"""
assert s.count(old) == 1, s.count(old)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, old.replace("katiBlok(b)", "b && b.isSolid"), 1))
PYX
run "mor lazer isSolid ile duvar ariyor" "duvar arkasindaki mob'a hasar vermiyor"

python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = "          if (katiBlok(b)) { blocked = true; break; }"
assert s.count(old) == 1, s.count(old)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, old.replace("katiBlok(b)", "b && b.isSolid"), 1))
PYX
run "Lego Robot gorus hatti isSolid ile" "hic ates etmiyor"

python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = """        if (katiBlok(b)) {
          if (o.yerles) placeLand(lastAir);"""
assert s.count(old) == 1, s.count(old)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, old.replace("katiBlok(b)", "b.isSolid"), 1))
PYX
run "firlatilan blok isSolid ile duvar ariyor" "duvara carpinca onune yerlesiyor"

# Takimdaki Lego Robot hedefi 1.68 kurali: takimi disinda her canli (oyuncu dahil)
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old, new = 'if (!e || e.typeId === "minecraft:player" || teamOf(e) === rTeam) return false;', 'if (!e || teamOf(e) === rTeam) return false;'
assert s.count(old) == 1, s.count(old)
s = s.replace(old, new, 1)
old, new = 'try { return e.matches({ families: ["monster"] }); } catch (x) { return false; }', 'return true;'
assert s.count(old) == 1, s.count(old)
s = s.replace(old, new, 1)
old, new = 'canavarlar = dim.getEntities({ location: r.location, maxDistance: 24, families: ["monster"] })', 'canavarlar = dim.getEntities({ location: r.location, maxDistance: 24 })'
assert s.count(old) == 1, s.count(old)
s = s.replace(old, new, 1)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s)
PYX
run "Takimdaki Lego Robot oyuncuya lazer atiyor" "hicbir oyuncuya lazer atmiyor"

# Takimdaki Lego Robot oyuncu disinda her canliya atar (canavar kurali yok)
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old, new = 'try { return e.matches({ families: ["monster"] }); } catch (x) { return false; }', 'return true;'
assert s.count(old) == 1, s.count(old)
s = s.replace(old, new, 1)
old, new = 'canavarlar = dim.getEntities({ location: r.location, maxDistance: 24, families: ["monster"] })', 'canavarlar = dim.getEntities({ location: r.location, maxDistance: 24 })'
assert s.count(old) == 1, s.count(old)
s = s.replace(old, new, 1)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s)
PYX
run "Takimdaki Lego Robot inek ve koyluye lazer atiyor" "inege ve koyluye lazer atmiyor"

# Takimdaki Lego Robot hicbir canavari hedef secmesin
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old, new = 'if (m.id === r.id || !robotHedefiMi(rTeam, m)) continue;', 'continue;'
assert s.count(old) == 1, s.count(old)
s = s.replace(old, new, 1)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s)
PYX
run "Takimdaki Lego Robot zombiye atmiyor" "zombiye 3 kalp (6) mor lazer atiyor"

# Takimsiz Lego Robot da dost haline gecsin
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old, new = '        if (rTeam) {\n          try { if (r.getProperty', '        if (true) {\n          try { if (r.getProperty'
assert s.count(old) == 1, s.count(old)
s = s.replace(old, new, 1)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s)
PYX
run "Takimsiz Lego Robot dost oluyor" "takimsiz Lego Robot oyunculari hedeflemeye devam ediyor"

# Takima alinan Lego Robot'a stnt:dost_ol olayi atilmasin (yumruk oyunculara devam eder)
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old, new = 'try { if (r.getProperty("stnt:takimli") !== true) r.triggerEvent("stnt:dost_ol"); } catch (e) {}', '// olay yok'
assert s.count(old) == 1, s.count(old)
s = s.replace(old, new, 1)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s)
PYX
run "Takimdaki Lego Robot dost haline gecmiyor" "takima alinan Lego Robot dost haline geciyor"

# Takimdaki robotun lazeri yolundakileri ayirt etmesin
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old, new = '    if (st && !robotHedefiMi(st, e)) continue;\n', ''
assert s.count(old) == 1, s.count(old)
s = s.replace(old, new, 1)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s)
PYX
run "Takimdaki robotun lazeri yoldaki oyuncuyu yakiyor" "yolundaki oyuncuya ve inege degmiyor"

# 1.69.0 oncesi takimlilara ortak etiket eklenmesin
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old, new = 'try { if (teamOf(m) && !m.hasTag(TAKIMLI_TAG)) m.addTag(TAKIMLI_TAG); } catch (e) {}', '// isaret yok'
assert s.count(old) == 1, s.count(old)
s = s.replace(old, new, 1)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s)
PYX
run "Eski takimlilar ortak etiketi almiyor" "ortak takimli etiketini aliyor"

# Takim Asasi ortak takimli etiketini vermesin
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old, new = '  target.addTag(tag);\n  target.addTag(TAKIMLI_TAG);\n', '  target.addTag(tag);\n'
assert s.count(old) == 1, s.count(old)
s = s.replace(old, new, 1)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s)
PYX
run "Takim Asasi ortak etiketi vermiyor" "ortak takimli etiketini veriyor"

# Insana donunce Tutulan Blok yine silinsin (1.68: alinan blok dunyadan gidiyordu)
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old, new = 'if (bid && !returned) { try { back = new ItemStack(bid, 1); } catch (e) {} }', '// geri verme yok'
assert s.count(old) == 1, s.count(old)
s = s.replace(old, new, 1)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s)
PYX
run "Insana donunce tutulan blok kayboluyor" "Tutulan Blok alinan blogun kendisine donuyor"

# Insanken kullanilan Tutulan Blok once harcansin (1.68 sirasi: esya sessizce gidiyordu)
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = 'function robotThrowBlock(pl) {\n  if (!blokTutarMi(pl)) {'
new = 'function robotThrowBlock(pl) {\n  consumeHeld(pl, "stnt:robot_blogu");\n  if (!blokTutarMi(pl)) {'
assert s.count(old) == 1, s.count(old)
s = s.replace(old, new, 1)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s)
PYX
run "Insanken Tutulan Blok harcaniyor" "kayitli Tutulan Blok blok olarak eline geri geliyor"


# ---- 1.70.0 mutantlari: her imza hareketi, takimdaki dost hal ve donusum gucleri
python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old = '  if (e.typeId === "minecraft:player" && oyunDisiKip(e)) return false;\n'
assert s.count(old) == 1, s.count(old)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, "", 1))
PYX
run "Mutantlar yaratici kipteki oyuncuya da saldiriyor" "Mutant Zombi creative kipteki oyuncuya yere vurmuyor"

python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old, new = '  sokDalgasi(m, l, a.r, a.dmg, a.knock);\n  return a.cd;', '  return a.cd;'
assert s.count(old) == 1, s.count(old)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, new, 1))
PYX
run "Mutant Zombi yere vurusu hasar vermiyor (yalniz ses ve toz)" "Mutant Zombi yere vurusu yakindaki oyuncuya 3 kalp"

python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old, new = '  inisteePatla(m, a, 6, 30);\n  return a.cd;', '  return a.cd;'
assert s.count(old) == 1, s.count(old)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, new, 1))
PYX
run "Mutant Creeper sicrar ama inince patlamaz" "Mutant Creeper inince patlayip"

python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old, new = '  return sokDalgasi(src, c, r, dmg, knock);\n}', '  dim.createExplosion(c, r, { breaksBlocks: true, causesFire: false });\n  return 0;\n}'
assert s.count(old) == 1, s.count(old)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, new, 1))
PYX
run "Mutant Creeper patlamasi gercek patlama olsun (blok kirar)" "gercek patlama (createExplosion) kullanmiyor"

python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old, new = '    okUcur(src, dim, { x: o.x + d.x, y: o.y + d.y, z: o.z + d.z }, d, a.dmg);', ''
assert s.count(old) == 1, s.count(old)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, new, 1))
PYX
run "Mutant Iskelet ok yagmurunda ok ucmuyor" "Mutant Iskelet ok yagmuru tam karsidaki"

python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old, new = '    if (gorus && !gorusAcik(dim, goz, { x: q.x, y: q.y + 1.0, z: q.z })) continue;', ''
assert s.count(old) == 1, s.count(old)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, new, 1))
PYX
run "Mutant Iskelet duvarin arkasina da atiyor (gorus hatti yok)" "Mutant Iskelet duvar arkasina hic ates etmiyor"

python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old, new = '  try { m.teleport(yer); } catch (x) { return; }', ''
assert s.count(old) == 1, s.count(old)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, new, 1))
PYX
run "Mutant Enderman isinlanmiyor" "Mutant Enderman uzaklasan oyuncunun yanina isinlaniyor"

python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old, new = '    yerles: false, carpma: a.dmg, duvar: 0, iz: "minecraft:mob_portal",', '    yerles: true, carpma: a.dmg, duvar: 0, iz: "minecraft:mob_portal",'
assert s.count(old) == 1, s.count(old)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, new, 1))
PYX
run "Mutant Enderman'in firlattigi blok yere oturuyor (dunyayi bozar)" "Mutant Enderman'in firlattigi blok dunyada kalmiyor"

python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old, new = '  return st ? robotHedefiMi(st, e) : true;\n}', '  return true;\n}'
assert s.count(old) == 1, s.count(old)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, new, 1))
PYX
run "Takimdaki mutant herkese vuruyor (oyuncu dahil)" "takimdaki Mutant Zombi'nin sok dalgasi yanindaki oyuncuya"

python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old, new = '    try { if (m.getProperty("stnt:takimli") !== true) m.triggerEvent("stnt:dost_ol"); } catch (x) {}\n  }\n  if (a.kind', '  }\n  if (a.kind'
assert s.count(old) == 1, s.count(old)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, new, 1))
PYX
run "Takima alinan mutant dost haline gecmiyor" "takima alinan Mutant Zombi dost haline geciyor"

python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old, new = '  if (!e || e.id === src.id || SONIC_SKIP[e.typeId] || !canliMi(e)) return false;', '  if (!e || SONIC_SKIP[e.typeId] || !canliMi(e)) return false;'
assert s.count(old) == 1, s.count(old)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, new, 1))
PYX
run "Mutant kendi patlamasina yakalaniyor" "Mutant Creeper kendi patlamasindan zarar gormuyor"

python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old, new = '    okYagmuru(p, { x: eye.x + v.x * 0.6, y: eye.y + v.y * 0.6, z: eye.z + v.z * 0.6 }, v, pw);', ''
assert s.count(old) == 1, s.count(old)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, new, 1))
PYX
run "Mutant Iskelet kiliginda comelince ok cikmiyor" "Mutant Iskelet kiliginda comelince ok yagmuru"

python3 - "$BAK" <<'PYX'
import io, sys
s = io.open(sys.argv[1] + "/build.bak", encoding="utf-8").read()
old, new = '    const geri = tutabilir ? null : returnRobotCarry(pl);', '    const geri = returnRobotCarry(pl);'
assert s.count(old) == 1, s.count(old)
io.open(sys.argv[1] + "/mutant.py", "w", encoding="utf-8").write(s.replace(old, new, 1))
PYX
run "Mutant Enderman kiliginda tutulan blok her turda geri veriliyor" "Mutant Enderman kiliginda tutulan blok elde kaliyor"

# Kuyruktaki tum mutasyonlari paralel kos (--script-only ~0.04s + paralel sim)
python3 - "$BAK/jobs" <<'PYRUN'
import concurrent.futures, os, subprocess, sys

jobs_root = sys.argv[1]
repo_root = os.getcwd()
bedrock_dir = os.path.join(repo_root, "bedrock")
env_base = os.environ.copy()
env_base["STNT_BEDROCK_DIR"] = bedrock_dir
env_base["STNT_REPO_ROOT"] = repo_root
env_base["PYTHONDONTWRITEBYTECODE"] = "1"

job_dirs = sorted(os.path.join(jobs_root, d) for d in os.listdir(jobs_root))
workers = max(1, min(os.cpu_count() or 4, 8))

def run_one(jdir):
    meta = {k: open(os.path.join(jdir, f), encoding="utf-8").read()
            for k, f in (("name", "ad"), ("expect", "beklenen"))}
    b = subprocess.run(
        [sys.executable, os.path.join(jdir, "build.py"), "--script-only", "--out-dir", jdir],
        capture_output=True, text=True, env=env_base,
    )
    if b.returncode != 0:
        out = (b.stdout or "") + (b.stderr or "")
    else:
        # --single-threaded: V8 derleme ve cop toplama yardimci is parcaciklarini
        # acmaz. Havuz zaten her cekirdege bir node koyuyor; yardimcilar ayni
        # isi daha pahaliya yapiyordu (olculen: havuzun CPU'su 103 s -> 90 s,
        # duvar degismedi). JS davranisini degistirmez.
        r = subprocess.run(
            ["node", "--single-threaded", os.path.join(repo_root, "bedrock/tools/sim/run.mjs"),
             "--bp", os.path.join(jdir, "super_tnt_BP"),
             "--stop-on", meta["expect"]],
            capture_output=True, text=True, env=env_base,
        )
        out = (r.stdout or "") + (r.stderr or "")
    ok = meta["expect"] in out
    return meta["name"], meta["expect"], ok, out

passed = failed = 0
with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as ex:
    for name, expect, ok, out in ex.map(run_one, job_dirs):
        if ok:
            print(f"  YAKALADI  {name}")
            passed += 1
        else:
            print(f"  KACIRDI   {name}  (beklenen: {expect})")
            for ln in out.strip().splitlines()[-4:]:
                print(f"            {ln}")
            failed += 1

print(f"yakalanan {passed} / kacirilan {failed}")
sys.exit(0 if failed == 0 else 1)
PYRUN
