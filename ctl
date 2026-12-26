#!/usr/bin/env bash
# Bu depodaki Minecraft modlari icin tek komut: derleme, test, dagitim.
# Hangi modlar oldugu asagidaki MODLAR tablosunda; yeni mod = yeni satir.
#
# Ne yaptigini ./ctl --list soyler; islemler ajans.toml'da tanimli, her biri
# asagida bir op_<fiil>[_<hedef>] fonksiyonu (sozlesme:
# ajans/docs/project-contract.md). Hedefler: ./ctl deploy --list
#
# Gonderimde mod adi SARTTIR ve fiilden hemen sonra gelir:
#     ./ctl deploy <tnt|yesil|gri|hepsibenim|error404|all> <android|android-emu|icloud|ios-sim> [...]
#     android [tablet], android-emu [--avd <ad>], ios-sim [--sim <ad>]; icloud arguman almaz.
# Her mod gonderimden once bir kez derlenir. Android tarafi deploy/deploy.sh'i
# (push + dogrulama + Samsung MediaStore duzeltmesi) kullanir.
#
# ORNEKLER
#   ./ctl deploy tnt android            # Super TNT, iki tablete, kablosuz
#   ./ctl deploy yesil android zeynep   # Olumcul Yesil, yalniz Zeynep'in tableti
#   ./ctl deploy gri android            # Olumcul Gri, iki tablete
#   ./ctl deploy hepsibenim android     # Hepsi Benim, iki tablete
#   ./ctl deploy error404 android       # Error 404, iki tablete
#   ./ctl deploy all android            # butun modlar, iki tablete
#   ./ctl deploy tnt android-emu        # emulatore (--avd bb_tablet ile baska AVD)
#   ./ctl deploy tnt ios-sim --sim 'iPhone 17 Pro'
#   ./ctl build yesil                   # yalniz derle (all: hepsi)
#   ./ctl verify                        # butun modlarin test kapisi (ya da: verify tnt)
#   ./ctl setup wifi kur                # ILK kurulum (bir kereligine kablo)
#   ./ctl status                        # modlar, cihazlar, AVD ve simulator adlari
#
# NOTLAR
#   * android: kablo GEREKMEZ. Ayni wifi yeterli; baglantiyi ./ctl kendi kurar.
#     Tablet adi verilmezse ~/.config/tablet-adlari'ndaki HER tablet beklenir:
#     biri bulunamazsa digerlerine gonderilir ve cikis 75 olur.
#     Yeni bir tablette bir kereligine kablo gerekir: ./ctl setup wifi kur
#   * Tablet yeniden baslarsa adb, cihaz BIR KEZ ACILANA (unlock) kadar
#     kapali kalir — Android guvenlik davranisi, ayarla kapatilamaz. Cocuk
#     tableti acinca kablosuz kendiliginden geri gelir.
#   * Kod adlari: $HOME/.config/tablet-adlari  (zeynep, omer)
#   * android / android-emu: Minecraft'in o cihazda KURULU olmasi gerekir.
#   * icloud: App Store Minecraft'ina USB'den dogrudan dosya yazilamaz (Apple
#     sinirlamasi). iCloud Drive senkronu tek guvenilir kanaldir; bu bir
#     uygulama kurulumu degil, dosya birakmadir.
#   * ios-sim: iOS Simulator App Store uygulamalarini (Minecraft dahil)
#     CALISTIRAMAZ; komut yalnizca simulatoru acar.

set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
DEPLOY="$ROOT/deploy/deploy.sh"
# ---- modlar ---------------------------------------------------------------
# ad | baslik | derleyici | urettigi paket | test kapisi   (yollar depo kokune gore;
# derleyici ve test kapisi yoldan sonra arguman alabilir)
# Yeni bir mod eklemek = buraya bir satir. Ad, tablet kod adlariyla cakismamali.
MODLAR='tnt|Super TNT|bedrock/build.py|bedrock/out/SuperTNT.mcaddon|bedrock/tools/test.sh
yesil|Olumcul Yesil|olumcul/build.py yesil|olumcul/out/OlumculYesil.mcaddon|olumcul/tools/test.sh yesil
gri|Olumcul Gri|olumcul/build.py gri|olumcul/out/OlumculGri.mcaddon|olumcul/tools/test.sh gri
hepsibenim|Hepsi Benim|hepsibenim/build.py|hepsibenim/out/HepsiBenim.mcaddon|hepsibenim/tools/test.sh
error404|Error 404|error404/build.py|error404/out/Error404.mcaddon|error404/tools/test.sh'
ADB="adb"
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Library/Android/sdk}}"
EMU_BIN="$SDK/emulator/emulator"
MC_PKG="com.mojang.minecraftpe"          # Minecraft paket adi (Android)

# ---- cikti yardimcilari (renkler tek yerde) -------------------------------
if [ -t 1 ]; then
  C_H=$'\033[36m'; C_OK=$'\033[32m'; C_WARN=$'\033[33m'; C_ERR=$'\033[31m'; C_0=$'\033[0m'
else
  C_H=''; C_OK=''; C_WARN=''; C_ERR=''; C_0=''
fi
# Her seviye icin tek imge ve tek renk; buradaki butun suruculer ayni besini
# kullanir: ▸ bir adim, ✓ oldu, ! bilinmesi gereken, ⏸ onkosul yok (cikis 75),
# ✗ olmadi (cikis 1). Sozlesme: ajans/docs/project-contract.md.
header() { printf '%s▸%s %s\n' "$C_H" "$C_0" "$*"; }
ok()     { printf '%s✓%s %s\n'   "$C_OK"  "$C_0" "$*"; }
warn()   { printf '%s!%s %s\n'   "$C_WARN" "$C_0" "$*"; }
err()    { printf '%s✗%s %s\n'   "$C_ERR" "$C_0" "$*" >&2; }
hold()   { printf '%s⏸%s %s\n'  "$C_WARN" "$C_0" "$*" >&2; exit 75; }
need()   { command -v "$1" >/dev/null 2>&1 || { err "$1 bulunamadi"; exit 1; }; }

# ---- tabletler: kod adlari + kablosuz --------------------------------------
# Tabletlere kablo takmadan gonderebilmek icin Android 11+ "kablosuz hata
# ayiklama"si kullanilir. Eski "adb tcpip 5555" yolu SECILMEDI: o bir sistem
# ozelligi, cihaz yeniden baslayinca kayboluyor ve her seferinde kablo
# isterdi.
#
# Olculen uc tuzak (2026-09-04, SM-X520 / Android 16), ucunun de karsiligi
# asagida:
#   1) "adb mdns services" YANLIS IP veriyor — iki tableti de ayni adresle
#      listeliyordu; o adrese baglanmak "Connection refused". Kesif bu yuzden
#      macOS'un kendi Bonjour aracina (dns-sd) yaptiriliyor.
#   2) PORT her acilista degisiyor. Hicbir yerde saklanmiyor, her calistirmada
#      yeniden kesfediliyor.
#   3) IP de DHCP ile degisebilir. Tabletler kendi ".local" adlarini yayinliyor
#      ve o ad sabit; baglanti IP ile degil o adla kuruluyor.
MDNS_SERVICE="_adb-tls-connect._tcp"
TARAMA_SN=4

# Cocuklarin kod adlari. Ad DONANIM seri numarasina (ro.serialno) bagli: o
# numara kabloda da kablosuzda da ayni ve oturumlar arasi degismez, yani
# "zeynep" hep ayni fiziksel tablet — IP ya da port degisse de bozulmaz.
# Dosya REPO DISINDA: seri numarasi kisisel donanim bilgisi. Ayni dosyayi
# bilgebaykus projesi de okur, boylece adlar iki projede ayrisamaz.
# Bicim:  <kod-adi> <seri-no> <model>
ADLAR="$HOME/.config/tablet-adlari"

ad_to_seri() {   # eslesme yoksa girdiyi AYNEN dondurur (seri no da yazilabilsin)
  if [ -f "$ADLAR" ]; then
    awk -v k="$1" '$1==k {print $2; f=1; exit} END{if (!f) print k}' "$ADLAR"
  else printf '%s\n' "$1"; fi
}
seri_to_ad() { [ -f "$ADLAR" ] || return 0; awk -v s="$1" '$2==s {print $1; exit}' "$ADLAR"; }

# dns-sd akis halinde calisir, kendi kendine bitmez: arka planda baslat, sure
# dolunca kes.
dns_sd_calistir() {
  local sure=$1 out; shift
  out="$(mktemp "${TMPDIR:-/tmp}/ctl-mdns.XXXXXX")"
  "$@" >"$out" 2>&1 & local pid=$!
  sleep "$sure"; kill "$pid" 2>/dev/null; wait "$pid" 2>/dev/null
  cat "$out"; rm -f "$out"
}
# Yayindaki kayit adlari: adb-<SERI>-xxxx
mdns_kayitlar() {
  dns_sd_calistir "$TARAMA_SN" dns-sd -B "$MDNS_SERVICE" | awk '$2=="Add" {print $NF}' | sort -u
}
# Kayit adi -> "host:port". dns-sd satiri:
#   <ad>._adb-tls-connect._tcp.local. can be reached at Android-2.local.:46341 (interface 14)
mdns_adres() {
  dns_sd_calistir 3 dns-sd -L "$1" "$MDNS_SERVICE" \
    | sed -n 's/.*can be reached at \([^ ]*\) .*/\1/p' | sed 's/\.:/:/' | head -1
}

# Bir transport'un ARKASINDAKI fiziksel tablet. "</dev/null" SART: "adb shell"
# stdin'i okur ve cagiran dongunun beslemesini yer (cihazlar "kirpilir").
transport_seri() { "$ADB" -s "$1" shell getprop ro.serialno </dev/null 2>/dev/null | tr -d '\r'; }

# USB mu kablosuz mu — transport ADINA BAKARAK anlasilmaz: kablosuz transport
# "Android.local:46341" (iki nokta VAR) ya da mDNS adiyla
# "adb-R5GY...._adb-tls-connect._tcp" (iki nokta YOK) olabilir. Ada bakan
# filtre ikincisini USB sanar ve USB'ye ozel bir komut kablosuz cihaza
# cekilirse adbd yeniden baslar, baglanti duser. "adb devices -l" USB
# transport'lara " usb:<yol>" alani koyuyor; tek guvenilir isaret bu.
usb_transportlar()      { "$ADB" devices -l | awk 'NR>1 && $2=="device" && $0 ~ / usb:/ {print $1}'; }
kablosuz_transportlar() { "$ADB" devices -l | awk 'NR>1 && $2=="device" && $0 !~ / usb:/ && $1 !~ /^emulator/ {print $1}'; }
transport_usb_mu()      { "$ADB" devices -l | awk -v t="$1" 'NR>1 && $1==t && $0 ~ / usb:/ {b=1} END{exit !b}'; }

# Yayindaki tabletlere baglan. Sessiz mod: yalnizca deploy oncesi denemede.
wifi_bagla() {
  local sessiz="${1:-}" kayit seri ad adres yanit tazelendi="" n=0
  for kayit in $(mdns_kayitlar); do
    seri="$(printf '%s\n' "$kayit" | sed -E 's/^adb-(.+)-[^-]+$/\1/')"
    ad="$(seri_to_ad "$seri")"
    adres="$(mdns_adres "$kayit")"
    [ -n "$adres" ] || continue
    yanit="$("$ADB" connect "$adres" 2>&1 || true)"
    # Gunlerdir acik duran bir adb sunucusu yerel aga hic cikamayabiliyor: tablet
    # yayinda ve ping'e cevap veriyor, ama her baglanti "No route to host" ile
    # doner (2026-11-21: 12 gunluk sunucu; ayni kabuktan nc ayni porta baglandi).
    # Sunucuyu bir kez yeniden baslatmak duzeltir; USB baglantilari kendiliginden
    # geri gelir.
    if [ -z "$tazelendi" ] && grep -q 'No route to host' <<<"$yanit"; then
      warn "adb sunucusu yerel aga cikamiyor; yeniden baslatiliyor"
      "$ADB" kill-server >/dev/null 2>&1 || true
      "$ADB" start-server >/dev/null 2>&1 || true
      tazelendi=1
      yanit="$("$ADB" connect "$adres" 2>&1 || true)"
    fi
    if grep -qE '^(connected|already connected)' <<<"$yanit"; then
      [ -n "$sessiz" ] || ok "${ad:-$seri} kablosuz: $adres"
      n=$((n + 1))
    else
      # Yayinda ama baglanilamadi: "tablet yok" demek yaniltir, adb'nin sozunu goster.
      warn "${ad:-$seri} yayinda ama baglanilamadi ($adres): $yanit"
    fi
  done
  [ "$n" -gt 0 ]
}

# Hedefe uyan transport'lari sec. Ayni tablet hem kabloyla hem kablosuz
# bagliysa "adb devices" onu IKI kez listeler; seri numarasina gore teke
# indiriyoruz, kablosuz olan tercih ediliyor (bu akisin asil yolu o).
# $1 bos ya da "all" -> hepsi; degilse kod adi veya seri no.
tablet_sec() {
  local istenen="${1:-}" t seri gorulen=" " secilen=""
  [ -n "$istenen" ] && [ "$istenen" != "all" ] && istenen="$(ad_to_seri "$istenen")" || istenen=""
  for t in $(kablosuz_transportlar) $(usb_transportlar); do
    seri="$(transport_seri "$t")"
    [ -n "$seri" ] || continue
    [ -n "$istenen" ] && [ "$seri" != "$istenen" ] && continue
    case "$gorulen" in *" $seri "*) continue ;; esac
    gorulen="$gorulen$seri "
    secilen="$secilen $t"
  done
  printf '%s\n' "${secilen# }"
}

# Kod adi tablosunda olup secilen transport'larin hicbirinde olmayan tabletler.
# "deploy ... android" (hepsi) icin: biri eksikse gonderim tamamlanmis sayilmaz.
eksik_tabletler() {   # eksik_tabletler "<transport> <transport>..."
  [ -f "$ADLAR" ] || return 0
  local t ad seri _gerisi gorulen=" " eksik=""
  for t in $1; do gorulen="$gorulen$(transport_seri "$t") "; done
  while read -r ad seri _gerisi || [ -n "$ad" ]; do
    case "$ad" in ''|'#'*) continue ;; esac
    case "$gorulen" in *" $seri "*) ;; *) eksik="$eksik $ad" ;; esac
  done < "$ADLAR"
  printf '%s\n' "${eksik# }"
}

# ---- modlar: tablo okuma ve arguman ayirma ---------------------------------
mod_adlari()  { printf '%s\n' "$MODLAR" | cut -d'|' -f1; }
mod_mu()      { grep -qx -- "$1" <<<"$(mod_adlari)"; }
# mod_alan <ad> <sutun>: 2 baslik, 3 derleyici, 4 paket, 5 test kapisi
mod_alan()    { printf '%s\n' "$MODLAR" | awk -F'|' -v m="$1" -v n="$2" '$1==m {print $n}'; }
mod_baslik()  { mod_alan "$1" 2; }
mod_paket()   { printf '%s/%s\n' "$ROOT" "$(mod_alan "$1" 4)"; }

# mod_sec <mod|all>: SECILI'yi doldurur. Bos ya da bilinmeyen ad = kullanim hatasi.
SECILI=""
mod_sec() {
  case "${1:-}" in
    all) SECILI="$(mod_adlari | tr '\n' ' ')"; SECILI="${SECILI% }" ;;
    *)   if [ -n "${1:-}" ] && mod_mu "$1"; then SECILI="$1"
         else err "mod adi gerekli: $(mod_adlari | tr '\n' '|')all  (verilen: '${1:-}')"; exit 64; fi ;;
  esac
}
# Bu islem baska arguman almaz.
fazla_yok() { [ $# -eq 0 ] || { err "fazladan arguman: $*"; exit 64; }; }

# ---- ortak adimlar --------------------------------------------------------
derle() {   # derle <mod>
  local paket; paket="$(mod_paket "$1")"
  header "derle: $(mod_baslik "$1")"
  # shellcheck disable=SC2046  # bilerek bolunuyor: "yol arguman"
  (cd "$ROOT" && python3 $(mod_alan "$1" 3)) | tail -3
  [ -f "$paket" ] || { err "derleme ciktisi yok: $paket"; exit 1; }
  ok "hazir: $(basename "$paket")"
}
secilenleri_derle() { local m; for m in $SECILI; do derle "$m"; done; }

# Calisan emulatorlerden AVD adi $1 olanin seri numarasi. Baska bir proje
# (bilgebaykus) ayni anda kendi AVD'siyle calisabilir; "ilk emulator" onunki
# olabilir ve paketi yanlis cihaza gonderir (2026-09-23).
emulator_of_avd() {
  local s
  for s in $("$ADB" devices | awk '$1 ~ /^emulator-/ && $2=="device"{print $1}'); do
    [ "$("$ADB" -s "$s" emu avd name 2>/dev/null | head -1 | tr -d '\r')" = "$1" ] && { printf '%s\n' "$s"; return 0; }
  done
  return 1
}

# ensure_emulator [avd]: calisan bir emulatorun seri numarasini stdout'a yazar; yoksa baslatir.
# Tum ilerleme mesajlari stderr'e gider ki $(ensure_emulator) sadece seriyi alsin.
ensure_emulator() {
  [ -x "$EMU_BIN" ] || { err "emulator bulunamadi: $EMU_BIN — ANDROID_HOME dogru mu?"; exit 1; }
  # Varsayilan mc_tablet: Play Store'lu imaj, Minecraft ordan kurulu (docs/emulator.md).
  local serial avd="${1:-}"
  [ -n "$avd" ] || avd="$("$EMU_BIN" -list-avds 2>/dev/null | awk '/^mc_tablet$/{f=1} END{print f?"mc_tablet":""}')"
  [ -n "$avd" ] || avd="$("$EMU_BIN" -list-avds 2>/dev/null | head -1)"
  [ -n "$avd" ] || { err "hic AVD yok. Android Studio > Device Manager ile bir tane olustur."; exit 1; }
  if serial="$(emulator_of_avd "$avd")"; then
    header "emulator (zaten calisiyor: $avd = $serial)" >&2
    printf '%s\n' "$serial"; return 0
  fi
  header "emulator baslatiliyor: $avd" >&2
  # -gpu ACIKCA verilir: config.ini'deki hw.gpu.mode=swiftshader_indirect
  # komut satirindan baslatmada uygulanmiyor, emulator ana makine GPU'suna
  # duser ve Minecraft paketin sikistirilmis dokularini reddedip SIYAH ekran
  # verir (2026-09-23'te yasandi; docs/emulator.md).
  "$EMU_BIN" -avd "$avd" -no-boot-anim -gpu swiftshader_indirect >/dev/null 2>&1 &
  local i=0
  until serial="$(emulator_of_avd "$avd")"; do
    i=$((i + 1)); [ "$i" -gt 120 ] && { err "emulator adb'de gorunmedi (120s)"; exit 1; }
    sleep 1
  done
  i=0
  until [ "$("$ADB" -s "$serial" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = "1" ]; do
    i=$((i + 1)); [ "$i" -gt 180 ] && { err "emulator acilis zaman asimi (180s)"; exit 1; }
    sleep 1
  done
  # boot_completed paylasilan depolamanin hazir oldugunu soylemez: hemen
  # ardindan gelen push "secure_mkdirs() failed" ile dusuyordu.
  i=0
  until "$ADB" -s "$serial" shell ls /sdcard/Download >/dev/null 2>&1; do
    i=$((i + 1)); [ "$i" -gt 60 ] && { err "/sdcard hazir olmadi (60s)"; exit 1; }
    sleep 1
  done
  serial="$(emulator_of_avd "$avd")"
  ok "emulator hazir: $serial" >&2
  printf '%s\n' "$serial"
}

# Minecraft'i Android cihazda ac (kuruluysa). Kurulu degilse uyar, hata verme.
android_launch_mc() {
  local serial="$1"
  if grep -q "$MC_PKG" <<<"$("$ADB" -s "$serial" shell pm list packages 2>/dev/null)"; then
    "$ADB" -s "$serial" shell monkey -p "$MC_PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 || true
    ok "Minecraft acildi — Ayarlar > Global Kaynaklar/Davranislar'da paketi etkinlestir"
  else
    warn "Minecraft bu cihazda kurulu degil. Dosyalar gonderildi: Indirilenler"
  fi
}

# ==========================================================================
# Islemler — ajans.toml'daki her anahtar icin bir op_ fonksiyonu.
# ==========================================================================

# ./ctl build <mod|all>
op_build() { mod_sec "${1:-}"; shift; fazla_yok "$@"; secilenleri_derle; }

# Tablete gondermeden onceki tam kapi. Once ajans.toml ile buradaki op_
# fonksiyonlarinin uyusmasi (pano islemleri oradan okuyor), sonra secilen her
# modun kendi test kapisi (CI de onlari kosar).
# ./ctl verify [mod|all]   — mod verilmezse hepsi: kapi eksik kosulmasin
op_verify() {
  mod_sec "${1:-all}"; [ $# -eq 0 ] || shift; fazla_yok "$@"
  header "ajans.toml ve ctl"
  "$ROOT/ctl" --check || { err "ajans.toml ile ctl uyusmuyor (yukari bak)"; exit 1; }
  local m kalan=0
  for m in $SECILI; do
    header "test: $(mod_baslik "$m")"
    # shellcheck disable=SC2046  # bilerek bolunuyor: "yol arguman"
    (cd "$ROOT" && bash $(mod_alan "$m" 5)) || kalan=$((kalan + 1))
  done
  [ "$kalan" -eq 0 ] || { err "$kalan modun testi gecmedi"; exit 1; }
}

# ---- gonderim: ./ctl deploy <mod|all> <cihaz> [tablet] --------------------
# Asagidaki gonder_* fonksiyonlari SECILI'deki modlari bir cihaz turune yollar.

# gonder_android [tablet]   — tablet verilmezse bagli butun tabletler
gonder_android() {
  local hedef="${1:-all}" devs
  [ $# -le 1 ] || { err "tek tablet adi ver: $*"; exit 64; }
  need "$ADB"
  secilenleri_derle
  # Kablosuz baglantiyi KENDI kurar; ayri bir komut calistirmak gerekmez.
  # Kesif HER seferinde yapilir: "bagli cihaz var" demek "tabletler bagli"
  # demek degil. Ebeveynin telefonu ya da cocuklardan birinin tableti
  # kabloyla takiliyken oteki tabletler eski pakette kaliyordu.
  # Zaten bagliysa "already connected" doner, zararsiz.
  header "kablosuz tabletler araniyor"
  wifi_bagla || true
  devs="$(tablet_sec "$hedef")"
  if [ -z "$devs" ]; then
    if [ "$hedef" != "all" ]; then
      hold "'$hedef' bagli degil. Bagli olanlar icin: ./ctl status"
    fi
    hold "tablet yok. Tablet acik ve ayni wifi'da mi? Ilk kurulum: ./ctl setup wifi kur"
  fi
  local d ad m kalan=0
  for d in $devs; do
    ad="$(seri_to_ad "$(transport_seri "$d")")"
    if transport_usb_mu "$d"; then
      header "gonder: ${ad:-$d} (USB)"
    else
      header "gonder: ${ad:-$d} (kablosuz)"
    fi
    # Bir cihazdaki hata otekilerin gonderimini kesmez; sonda bildirilir.
    for m in $SECILI; do "$DEPLOY" --no-build --file "$(mod_paket "$m")" "$d" || kalan=$((kalan + 1)); done
  done
  local eksik=""
  if [ "$hedef" = "all" ]; then eksik="$(eksik_tabletler "$devs")"; fi
  if [ "$kalan" -gt 0 ]; then
    [ -z "$eksik" ] || warn "gonderilmedi: $eksik"
    err "$kalan gonderim basarisiz (yukari bak)"; exit 1
  fi
  [ -z "$eksik" ] || hold "gonderilmedi: $eksik — tablet acik ve ayni wifi'da mi? Durum: ./ctl status"
}

# iPhone'a uygulama KURMAZ: paketi iCloud Drive'a birakir, iPhone'da Dosyalar
# uygulamasindan Minecraft ile acilir.
gonder_icloud() {
  fazla_yok "$@"
  need xcrun
  secilenleri_derle
  header "iPhone'a gonder (iCloud Drive)"
  if grep -qiE 'iphone' <<<"$(xcrun devicectl list devices 2>/dev/null)"; then
    ok "USB'de iPhone algilandi (dosya iCloud ile senkronlanir)"
  else
    warn "USB'de iPhone gorunmuyor — iCloud yine de acik oturuma senkronlar"
  fi
  # Klasorun adi SuperTNT kaliyor: iPhone'da bakilan yer orasi.
  local m paket dir
  dir="$HOME/Library/Mobile Documents/com~apple~CloudDocs/SuperTNT"
  mkdir -p "$dir"
  for m in $SECILI; do
    paket="$(mod_paket "$m")"
    cp "$paket" "$dir/$(basename "$paket")"
    ok "iCloud Drive'a kopyalandi: iCloud Drive > SuperTNT > $(basename "$paket")"
  done
  cat <<EOF
  iPhone'da: Dosyalar (Files) > iCloud Drive > SuperTNT
             dosyaya dokun -> Minecraft ile ac.
  Neden iCloud: App Store Minecraft'ina USB'den dogrudan dosya yazilamaz
  (Apple uygulama kutusu erisimi kapali); iCloud tek guvenilir kanaldir.
EOF
}

# gonder_android_emu [--avd <ad>]   — AVD verilmezse mc_tablet (docs/emulator.md)
gonder_android_emu() {
  local avd=""
  while [ $# -gt 0 ]; do
    case "$1" in
      --avd) [ -n "${2:-}" ] || { err "--avd bir AVD adi alir: ./ctl deploy $SECILI_AD android-emu --avd <ad>  (adlar: ./ctl status)"; exit 64; }
             avd="$2"; shift 2 ;;
      *) err "bilinmeyen: $1  (android-emu yalniz --avd <ad> alir)"; exit 64 ;;
    esac
  done
  need "$ADB"
  secilenleri_derle
  local serial m; serial="$(ensure_emulator "$avd")"
  header "emulatore gonder ($serial)"
  for m in $SECILI; do   # yalnizca bu emulator hedeflenir
    "$DEPLOY" --no-build --file "$(mod_paket "$m")" "$serial"
  done
  android_launch_mc "$serial"
}

# gonder_ios_sim [--sim <ad>]   — simulator verilmezse "iPhone 17"
gonder_ios_sim() {
  local dev="iPhone 17"
  while [ $# -gt 0 ]; do
    case "$1" in
      --sim) [ -n "${2:-}" ] || { err "--sim bir simulator adi alir: ./ctl deploy $SECILI_AD ios-sim --sim 'iPhone 17 Pro'  (adlar: ./ctl status)"; exit 64; }
             dev="$2"; shift 2 ;;
      *) err "bilinmeyen: $1  (ios-sim yalniz --sim <ad> alir)"; exit 64 ;;
    esac
  done
  need xcrun
  secilenleri_derle
  header "iPhone simulator"
  xcrun simctl boot "$dev" 2>/dev/null || true      # zaten aciksa hata verir -> yut
  open -a Simulator >/dev/null 2>&1 || true
  xcrun simctl bootstatus "$dev" 2>/dev/null || true
  ok "simulator acik: $dev"
  cat <<EOF
  SINIRLAMA: Minecraft Bedrock iOS Simulator'da CALISMAZ — App Store yalnizca
  gercek cihaz (arm64) surumunu dagitir, simulator surumu yoktur. Bu komut
  simulatoru acmaktan oteye gidemez. Gercek iOS denemesi icin: ./ctl deploy <mod> icloud
EOF
}

CIHAZLAR="android android-emu icloud ios-sim"
# gonder <mod|all> <cihaz> [arg...]
gonder() {
  mod_sec "$1"; shift
  local cihaz="${1:-}"; [ $# -eq 0 ] || shift
  case " $CIHAZLAR " in
    *" $cihaz "*) "gonder_$(printf '%s' "$cihaz" | tr '-' '_')" "$@" ;;
    *) err "cihaz gerekli: ./ctl deploy $SECILI_AD <$(printf '%s' "$CIHAZLAR" | tr ' ' '|')>  (verilen: '$cihaz')"; exit 64 ;;
  esac
}
# ajans sozlesmesi islemi "fiil hedef" olarak adlandirir; burada hedef moddur:
# op_deploy_tnt, op_deploy_yesil, ... ve op_deploy_all. Tablodan uretilir, yeni
# bir mod icin yalniz MODLAR'a satir ve ajans.toml'a [operations."deploy <ad>"].
for _m in $(mod_adlari) all; do
  eval "op_deploy_$(printf '%s' "$_m" | tr '.-' '__')() { SECILI_AD=$_m; gonder $_m \"\$@\"; }"
done
unset _m

# ./ctl setup wifi        -> yayindaki tabletlere baglan
# ./ctl setup wifi kur    -> ILK kurulum; bir kereligine KABLO ister
op_setup_wifi() {
  need "$ADB"; need dns-sd
  case "${1:-bagla}" in
    kur|setup)
      local usb; usb="$(usb_transportlar)"
      [ -n "$usb" ] || hold "kabloyla bagli tablet yok. 'kur' bir kereligine KABLO ister: tableti USB-C data kablosuyla tak, ekrani ACIK olsun."
      local d
      for d in $usb; do
        header "kablosuz hata ayiklama aciliyor: $(seri_to_ad "$(transport_seri "$d")" || true) ($d)"
        "$ADB" -s "$d" shell settings put global adb_wifi_enabled 1 </dev/null
      done
      header "servisin yayina cikmasi bekleniyor"
      sleep 4
      wifi_bagla || hold "yayin gorunmedi. Tablette Ayarlar > Gelistirici Secenekleri > Kablosuz hata ayiklama ACIK mi?"
      ok "kablo cikarilabilir. Bundan sonra: ./ctl deploy <mod> android"
      ;;
    bagla|connect)
      header "Bonjour ile taraniyor (${TARAMA_SN} sn)"
      wifi_bagla || hold "yayinda tablet yok. Tablet acik ve ayni wifi'da mi? Misafir agi cihazlari yalitir. Ilk kurulum: ./ctl setup wifi kur"
      ;;
    *) err "bilinmeyen: ./ctl setup wifi $1  (bagla|kur)"; exit 64 ;;
  esac
}

op_status() {
  header "modlar  (./ctl deploy <mod|all> <android|android-emu|icloud|ios-sim>)"
  local m
  for m in $(mod_adlari); do printf '  %-10s %-16s %s\n' "$m" "$(mod_baslik "$m")" "$(mod_alan "$m" 4)"; done
  header "bagli Android cihazlar (kod adi — transport — baglanti)"
  local t seri ad var=0
  for t in $("$ADB" devices | awk 'NR>1 && $2=="device" {print $1}'); do
    case "$t" in
      emulator-*) printf '  %-10s %-24s %s\n' "—" "$t" "emulator" ;;
      *) seri="$(transport_seri "$t")"; ad="$(seri_to_ad "$seri")"
         if transport_usb_mu "$t"; then
           printf '  %-10s %-24s %s\n' "${ad:-—}" "$t" "USB"
         else
           printf '  %-10s %-24s %s\n' "${ad:-—}" "$t" "kablosuz"
         fi ;;
    esac
    var=1
  done
  [ "$var" = 1 ] || warn "cihaz yok. Kablosuz icin: ./ctl setup wifi"
  [ -f "$ADLAR" ] || warn "kod adi dosyasi yok: $ADLAR"
  header "AVD'ler  (./ctl deploy <mod> android-emu --avd <ad>)"
  if [ -x "$EMU_BIN" ]; then "$EMU_BIN" -list-avds 2>/dev/null || true
  else warn "emulator bulunamadi: $EMU_BIN"; fi
  header "iOS simulatorleri  (./ctl deploy <mod> ios-sim --sim <ad>)"
  if command -v xcrun >/dev/null 2>&1; then
    xcrun simctl list devices available 2>/dev/null | grep -E '^\s+iPhone|^\s+iPad' | sed 's/ *(.*//' | sed 's/^ */  /' || true
  else warn "xcrun yok"; fi
}

# >>> ajans runtime 6 >>>
# Written by `ajans contract sync`; edits here are overwritten. The operations
# are declared in ajans.toml and implemented above as op_<verb>[_<target>].

# Where this file is. A relative path was relative to where ctl was started,
# and the driver may have changed directory since - usually into its own, with
# `cd "$(dirname "$0")"` - so it is tried against here, then against where the
# last cd came from, and failing both the directory the driver changed into.
# A function rather than inline: bash 3.2 cannot parse a `case` inside `$(...)`.
_ajans_where() {
	local src="${BASH_SOURCE[0]}" base
	case "$src" in
		/*) ;;
		*)
			for base in "$PWD" "${OLDPWD:-}"; do
				if [[ -n "$base" && -f "$base/$src" ]]; then
					src="$base/$src"
					break
				fi
			done
			;;
	esac
	case "$src" in
		/*) ;;
		*) src="$PWD/${src##*/}" ;;
	esac
	(cd "$(dirname "$src")" && pwd)
}
_ajans_root="$(_ajans_where)"

_ajans_fn() {
	local name="op_$*"
	name="${name// /_}"
	name="${name//-/_}"
	printf '%s' "${name//./_}"
}

# Reads ajans.toml with awk. Modes: list [verb], keys, credentials <key>.
#
# awk and bash ship with the OS, so the listing and the check need nothing
# a package manager can move: version 2 looked for a python3 with tomllib,
# and one Homebrew upgrade was enough to lose it. /usr/bin/awk first, so a
# Homebrew gawk ahead of it on PATH is not what runs.
#
# It reads TOML as manifests are written - each operation an
# [operations.<key>] table, its summary a one-line string - and steps over
# every other value, multi-line ones included. A manifest written otherwise
# (dotted operation keys, inline operation tables, a multi-line summary) is
# refused with its line rather than read wrong.
_ajans_toml() {
	local awk=/usr/bin/awk
	if [[ ! -x "$awk" ]]; then awk="awk"; fi
	if [[ ! -f "$_ajans_root/ajans.toml" ]]; then
		printf '✗ no ajans.toml beside %s\n' "$_ajans_root/ctl" >&2
		return 66
	fi
	# shellcheck disable=SC2016 # the program is awk: its $ are fields, not expansions
	_AJANS_MODE="$1" _AJANS_VERB="${2:-}" LC_ALL=C "$awk" '
BEGIN { SQ = "\047"; DQ = "\""; mode = ENVIRON["_AJANS_MODE"]; verb = ENVIRON["_AJANS_VERB"] }
function fail(why) { if (BAD == "") BAD = "ajans.toml:" NR ": " why; exit }
function ws() { while (P <= length(L) && index(" \t", substr(L, P, 1))) P++ }
function at(s) { return substr(L, P, length(s)) == s }
function hex(h,   i, d, v) {
	for (i = 1; i <= length(h); i++) {
		d = index("0123456789abcdef", tolower(substr(h, i, 1)))
		if (d == 0) fail("an escape that is not hex: \\u" h)
		v = v * 16 + d - 1
	}
	return v
}
function utf8(c) {
	if (c < 128) return sprintf("%c", c)
	if (c < 2048) return sprintf("%c%c", 192 + int(c / 64), 128 + c % 64)
	if (c < 65536) return sprintf("%c%c%c", 224 + int(c / 4096), 128 + int(c / 64) % 64, 128 + c % 64)
	return sprintf("%c%c%c%c", 240 + int(c / 262144), 128 + int(c / 4096) % 64, 128 + int(c / 64) % 64, 128 + c % 64)
}
# A one-line "basic" string from P, its escapes decoded into S.
function basic(   c, n) {
	S = ""
	for (P++; P <= length(L); P++) {
		c = substr(L, P, 1)
		if (c == DQ) { P++; return }
		if (c != "\\") { S = S c; continue }
		c = substr(L, ++P, 1)
		if (c == "u" || c == "U") {
			n = c == "u" ? 4 : 8
			if (length(substr(L, P + 1, n)) < n) fail("a \\" c " escape cut short")
			S = S utf8(hex(substr(L, P + 1, n)))
			P += n
		} else if (index("btnfr" DQ "\\", c) == 0) fail("an escape TOML does not have: \\" c)
		else S = S (c == "b" ? "\b" : c == "t" ? "\t" : c == "n" ? "\n" : c == "f" ? "\f" : c == "r" ? "\r" : c)
	}
	fail("a string that does not end on its line")
}
# A one-line literal string from P into S.
function literal(   e) {
	e = index(substr(L, P + 1), SQ)
	if (e == 0) fail("a string that does not end on its line")
	S = substr(L, P + 1, e - 1)
	P += e + 1
}
# One key: bare, "basic" or literal, into S. 0 when there is none.
function part(   s) {
	ws()
	if (at(DQ)) { basic(); return 1 }
	if (at(SQ)) { literal(); return 1 }
	for (s = P; P <= length(L) && substr(L, P, 1) ~ /[A-Za-z0-9_-]/; P++);
	S = substr(L, s, P - s)
	return P > s
}
# A dotted key into K[1..KN].
function path() {
	KN = 0
	if (!part()) return 0
	K[++KN] = S
	for (ws(); at("."); ws()) {
		P++
		if (!part()) return 0
		K[++KN] = S
	}
	return 1
}
# Past a value, or to the end of its line when it goes on: ML (a multi-line
# string still open) and DEPTH (arrays and tables still open) carry on to the
# next line, where no key or header can begin.
function skip(   c) {
	while (P <= length(L)) {
		if (ML != "") {
			if (ML == DQ && at("\\")) { P += 2; continue }
			if (!at(ML ML ML)) { P++; continue }
			for (P += 3; at(ML); P++);
			ML = ""
			if (DEPTH == 0) return
			continue
		}
		c = substr(L, P, 1)
		if (at(DQ DQ DQ) || at(SQ SQ SQ)) { ML = c; P += 3; continue }
		if (c == DQ || c == SQ) {
			if (c == DQ) basic(); else literal()
			if (DEPTH == 0) return
			continue
		}
		if (c == "#") return
		if (c == "[" || c == "{") DEPTH++
		else if (c == "]" || c == "}") { if (--DEPTH == 0) { P++; return } }
		else if (DEPTH == 0 && index(" \t,", c)) return
		P++
	}
}
# A credentials list, from P: one-line strings in [ ], over as many lines as
# it takes; INLIST carries it to the next line. Each name goes into CRED[OP].
function names() {
	while (1) {
		ws()
		if (P > length(L) || at("#")) return
		if (at("]")) { INLIST = 0; P++; return }
		if (at(",")) { P++; continue }
		if (at(DQ DQ DQ) || at(SQ SQ SQ)) fail("a multi-line string; a credential is read on one line")
		if (at(DQ)) basic()
		else if (at(SQ)) literal()
		else fail("a credential that is not a string")
		CRED[OP] = CRED[OP] S "\n"
	}
}
# A summary: a one-line string.
function text() {
	if (at(DQ DQ DQ) || at(SQ SQ SQ)) fail("a multi-line string; a summary is read on one line")
	if (at(DQ)) basic()
	else if (at(SQ)) literal()
	else fail("a summary that is not a string")
	return S
}
function header(   arrays) {
	P++
	arrays = at("[")
	if (arrays) P++
	if (!path()) fail("a table header it cannot read")
	ws()
	if (!at(arrays ? "]]" : "]")) fail("a table header with no closing bracket")
	if (K[1] != "operations" && K[1] != "verbs") { TABLE = "other"; return }
	if (arrays) fail("an array of tables; each operation is its own [operations.<key>] table")
	if (K[1] == "verbs" && KN > 1) fail("a table under [verbs]; each verb there is a string")
	if (KN == 1) { TABLE = K[1]; return }
	if (!(K[2] in SEEN)) { SEEN[K[2]] = 1; OPS[++N] = K[2] }
	OP = K[2]
	TABLE = KN == 2 ? "op" : "below"
}
function keyval() {
	if (!path()) fail("a line that is neither a [table] nor key = value")
	ws()
	if (!at("=")) fail("a key with no = after it")
	P++
	ws()
	if (TABLE == "op" && KN == 1 && K[1] == "summary") SUMMARY[OP] = text()
	else if (TABLE == "op" && KN == 1 && K[1] == "credentials") {
		if (!at("[")) fail("credentials that are not a list")
		P++
		INLIST = 1
		names()
	}
	else if (TABLE == "verbs" && KN == 1) VERBS[K[1]] = text()
	else if (TABLE == "operations" || TABLE == "verbs" || (TABLE == "" && (K[1] == "operations" || K[1] == "verbs")))
		fail("operations written as dotted keys or inline tables; each is read as its own [operations.<key>] table")
	else skip()
}
{
	L = $0
	sub(/\r$/, "", L)
	P = 1
	if (INLIST) { names(); next }
	if (ML != "" || DEPTH > 0) { skip(); next }
	ws()
	if (P > length(L) || at("#")) next
	if (at("[")) header()
	else keyval()
}
END {
	if (BAD == "" && (ML != "" || DEPTH > 0 || INLIST)) BAD = "ajans.toml: a value that never ends"
	if (BAD != "") { printf "✗ %s\n", BAD > "/dev/stderr"; exit 65 }
	if (mode == "credentials") { printf "%s", CRED[verb]; exit }
	for (i = 1; i <= N; i++) {
		key = OPS[i]
		cut = index(key, " ")
		head = cut ? substr(key, 1, cut - 1) : key
		if (mode == "keys") { gsub(/[ .-]/, "_", key); print "op_" key }
		else if (mode == "summary") { name = key; gsub(/[ .-]/, "_", name); if ("op_" name == verb) print key "\t" SUMMARY[key] }
		else if (verb != "") { if (head == verb && cut && cut < length(key)) print substr(key, cut + 1) "\t" SUMMARY[key] }
		else if (!(head in LISTED)) { LISTED[head] = 1; print head "\t" ((head in SEEN) ? SUMMARY[head] : VERBS[head]) }
	}
}' "$_ajans_root/ajans.toml"
}

# Declared operations against defined functions (the awk), then the board's
# own rules (_ajans_board_check). Both are printed, and either failing fails it.
_ajans_check() {
	local declared defined missing extra fn count noun failed=0
	declared="$(_ajans_toml keys)" || return
	declared="$(printf '%s\n' "$declared" | sort)"
	defined="$(declare -F | awk '$3 ~ /^op_/ { print $3 }' | sort)"
	missing="$(comm -23 <(printf '%s\n' "$declared") <(printf '%s\n' "$defined") | sed '/^$/d')"
	extra="$(comm -13 <(printf '%s\n' "$declared") <(printf '%s\n' "$defined") | sed '/^$/d')"
	if [[ -z "$missing" && -z "$extra" ]]; then
		count="$(printf '%s\n' "$declared" | grep -c .)"
		if [[ "$count" == 1 ]]; then noun=operation; else noun=operations; fi
		printf '✓ ajans.toml and ctl agree: %s %s\n' "$count" "$noun"
	else
		failed=1
	fi
	if [[ -n "$missing" ]]; then
		while IFS= read -r fn; do printf '✗ declared, no function: %s\n' "$fn" >&2; done <<<"$missing"
	fi
	if [[ -n "$extra" ]]; then
		while IFS= read -r fn; do printf '✗ function, not declared: %s\n' "$fn" >&2; done <<<"$extra"
	fi
	_ajans_board_check || failed=1
	return "$failed"
}

# Whether the board on this Mac takes ajans.toml, by its own reader: every rule
# beyond the comparison above - fields, values, a two-word key whose verb has
# no summary - lives in the board and is asked of it, never copied here. It
# finds the board by the port the board records; with no port, no curl or no
# answer it says so and does not fail: the awk's result stands.
_ajans_board_check() {
	local home="${CLAUDE_HOME:-$HOME/.claude}" port="" reply="" code=""
	port="$(cat "$home/ajans-port" 2>/dev/null)" || port=""
	case "$port" in
	'' | *[!0-9]*)
		printf '! the board was not asked (no port in %s/ajans-port); its rules were not checked\n' "$home" >&2
		return 0
		;;
	esac
	if ! command -v curl >/dev/null 2>&1; then
		printf '! the board was not asked (no curl); its rules were not checked\n' >&2
		return 0
	fi
	reply="$(curl -sS --connect-timeout 2 --max-time 15 -X POST \
		-H 'content-type: application/toml' \
		--data-binary "@$_ajans_root/ajans.toml" \
		-w '\n%{http_code}' "http://127.0.0.1:$port/api/contract/check" 2>/dev/null)" || reply=""
	code="${reply##*$'\n'}"
	reply="${reply%$'\n'*}"
	reply="${reply%$'\n'}"
	case "$code" in
	200)
		printf '%s\n' "$reply"
		return 0
		;;
	422)
		printf '%s\n' "$reply" >&2
		return 1
		;;
	404) printf '! the board on port %s is older than this check; its rules were not checked\n' "$port" >&2 ;;
	*) printf '! the board on port %s did not answer; its rules were not checked\n' "$port" >&2 ;;
	esac
	return 0
}

# Credentials an operation declares in ajans.toml (`credentials = [...]`),
# read from the login keychain and exported for this run only, just before the
# operation's function is called: whoever started the run - the board, a
# session, a person - the tool it calls has them, and nothing outside this
# process does. Not a shell profile, not the board's environment, not a .env.
#
#   cloudflare  CLOUDFLARE_API_TOKEN, from the item wrangler-cloudflare (account
#               cloudflare); wrangler takes it ahead of its stored login
#
# A variable already set is left as it is. A missing item, a locked keychain,
# or one that does not answer in time exports nothing, and the tool falls back
# to its own login as before. The value is never printed, under set -x either.

# The item's secret on stdout, or a failing exit: 44 when there is none, 143
# when the keychain did not answer within the bound - a locked keychain must not
# hold an unattended run. The read runs in a process group of its own (set -m),
# so the watchdog stops it with everything it started: a child left holding
# the output would keep the caller waiting. The watchdog stops its own sleep
# when the read ends first, so no process outlives the call. The subshell's own
# stderr is closed to the job notices bash prints when it stops one.
_ajans_keychain() {
	local security="${_AJANS_SECURITY:-/usr/bin/security}" seconds="${_AJANS_KEYCHAIN_SECONDS:-5}"
	if [[ ! -x "$security" ]]; then return 1; fi
	(
		set -m
		"$security" find-generic-password -s "$1" -w 2>/dev/null &
		job=$!
		(
			trap 'kill "$nap" 2>/dev/null; exit 0' TERM
			sleep "$seconds" &
			nap=$!
			wait "$nap"
			kill -TERM -- "-$job" 2>/dev/null
		) </dev/null >/dev/null 2>&1 &
		watch=$!
		rc=0
		wait "$job" || rc=$?
		kill -TERM -- "-$watch" 2>/dev/null || true
		wait "$watch" 2>/dev/null || true
		exit "$rc"
	) 2>/dev/null
}

_ajans_give() {
	local names name value rc traced
	names="$(_ajans_toml credentials "$1")" || return 0
	for name in $names; do
		case "$name" in
		cloudflare)
			if [[ -n "${CLOUDFLARE_API_TOKEN:-}" ]]; then continue; fi
			traced=""
			case "$-" in *x*)
				traced=1
				set +x
				;;
			esac
			rc=0
			value="$(_ajans_keychain wrangler-cloudflare)" || rc=$?
			if [[ "$rc" == 0 && -n "$value" ]]; then export CLOUDFLARE_API_TOKEN="$value"; fi
			value=""
			if [[ -n "$traced" ]]; then set -x; fi
			case "$rc" in
			0 | 1 | 44) ;;
			143) printf '! the keychain did not answer within %ss; wrangler uses its own login\n' "${_AJANS_KEYCHAIN_SECONDS:-5}" >&2 ;;
			*) printf '! keychain item wrangler-cloudflare not read (security exit %s); wrangler uses its own login\n' "$rc" >&2 ;;
			esac
			;;
		*) printf '! %s: a credential this ajans block does not know; nothing given\n' "$name" >&2 ;;
		esac
	done
}

# Whether a function reads the words it is called with, from its text as bash
# prints it (`for a; do` comes out as `for a in "$@"`). A $1 meant for an awk
# program counts as reading: a word is then passed on and ignored, as before,
# never refused by mistake.
_ajans_reads() {
	declare -f "$1" | awk '
		/\$[@*#1-9]|\$[{][#!]?[@*1-9]|getopts|BASH_ARGV/ || /^[ \t]*(source|[.]|shift)([ ;]|$)/ { found = 1 }
		END { exit !found }'
}

# The flags a function compares its words with, one per line; a function it
# hands all its words to is read too.
_ajans_flags() {
	local todo="$1" seen=" " fn word
	while [[ -n "$todo" ]]; do
		fn="${todo%% *}"
		todo="${todo#"$fn"}"
		todo="${todo# }"
		case "$seen" in *" $fn "*) continue ;; esac
		seen="$seen$fn "
		declare -f "$fn" | awk '
			function flags(s) {
				while (match(s, /--?[A-Za-z][A-Za-z0-9-]*/)) { print substr(s, RSTART, RLENGTH); s = substr(s, RSTART + RLENGTH) }
			}
			/^[ \t]*[(]?["\047]?--?[A-Za-z][^ ()]*( [|] [^ ()]+)*[)]$/ { flags($0); next }
			{
				rest = $0
				while (match(rest, / (=|==|!=) ["\047]?--?[A-Za-z][A-Za-z0-9-]*/)) {
					# Taken first: flags() moves RSTART and RLENGTH.
					one = substr(rest, RSTART, RLENGTH)
					rest = substr(rest, RSTART + RLENGTH)
					flags(one)
				}
			}'
		for word in $(declare -f "$fn" | awk '/"[$]@"/ { gsub(/[^A-Za-z0-9_-]/, " "); print }'); do
			if declare -F "$word" >/dev/null; then todo="${todo:+$todo }$word"; fi
		done
	done | sort -u
}

# What an operation is and the words it takes, without running it.
_ajans_help() {
	local flags
	_ajans_toml summary "$1" || return
	if ! _ajans_reads "$1"; then
		printf 'takes no words\n'
		return
	fi
	flags="$(_ajans_flags "$1")"
	if [[ -n "$flags" ]]; then
		printf 'flags: %s\n' "$(printf '%s' "$flags" | tr '\n' ' ')"
	else
		printf 'takes words; ctl itself reads no flag here\n'
	fi
}

_ajans_main() {
	case "${1:-}" in
	'' | --list | -h | --help)
		_ajans_toml list
		return
		;;
	--check)
		_ajans_check
		return
		;;
	esac
	local fn="" key="" word targets
	if [[ $# -ge 2 ]]; then
		fn="$(_ajans_fn "$1 $2")"
		if declare -F "$fn" >/dev/null; then key="$1 $2"; fi
	fi
	if [[ -z "$key" ]]; then
		case "${2:-}" in
		--list | -h | --help)
			# A verb's targets are its answer; a verb without any has its own below.
			targets="$(_ajans_toml list "$1")" || return
			if [[ -n "$targets" ]]; then
				if [[ "$2" != --list ]]; then _ajans_toml summary "$(_ajans_fn "$1")"; fi
				printf '%s\n' "$targets"
				return
			fi
			;;
		esac
		fn="$(_ajans_fn "$1")"
		if declare -F "$fn" >/dev/null; then key="$1"; fi
	fi
	if [[ -z "$key" ]]; then
		# Declared or not, a verb with no targets has none to list.
		if [[ "${2:-}" == --list ]]; then return 0; fi
		if declare -F | awk -v p="$fn"_ '$3 ~ "^" p { found = 1 } END { exit !found }'; then
			printf '✗ %s needs a target: ./ctl %s --list\n' "$1" "$1" >&2
		else
			printf '✗ %s: not an operation of this project (./ctl --list)\n' "$*" >&2
		fi
		return 64
	fi
	shift
	if [[ "$key" == *' '* ]]; then shift; fi
	# Asking never runs it. After --, the words are the tool's own.
	for word in "$@"; do
		case "$word" in
		--) break ;;
		-h | --help | --list)
			_ajans_help "$fn"
			return
			;;
		esac
	done
	if [[ $# -gt 0 ]] && ! _ajans_reads "$fn"; then
		printf '✗ %s takes no words, and was given: %s\n' "$key" "$*" >&2
		return 64
	fi
	_ajans_give "$key"
	"$fn" "$@"
}

_ajans_main "$@"
# <<< ajans runtime <<<
