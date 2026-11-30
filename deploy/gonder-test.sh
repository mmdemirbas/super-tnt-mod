#!/usr/bin/env bash
# ./ctl deploy <mod> android'i BASTAN SONA, gercek cihaz olmadan sinar.
#
# secim-test.sh yalniz secim islevini sinar; burada ise komutun kendisi kosar:
# kesif, secim, deploy.sh ile gonderim ve cikis kodu. Deponun gecici bir
# kopyasinda, sahte "adb" ve "dns-sd" ile; derleme de sahtedir.
#
# KULLANIM
#   deploy/gonder-test.sh          # cikis 0 = hepsi gecti

set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(dirname "$HERE")"
case "${1:-}" in
  -h|--help) printf 'kullanim: deploy/gonder-test.sh   (cikis 0 = hepsi gecti)\n'; exit 0 ;;
  '') ;;
  *) printf 'bilinmeyen arguman: %s\n' "$1" >&2; exit 2 ;;
esac

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
KOK="$TMP/depo"
mkdir -p "$KOK/deploy" "$KOK/hepsibenim" "$TMP/bin" "$TMP/durum"
cp "$ROOT/ctl" "$ROOT/ajans.toml" "$KOK/"
cp "$ROOT/deploy/deploy.sh" "$KOK/deploy/"
cat > "$KOK/hepsibenim/build.py" <<'PY'
from pathlib import Path
out = Path(__file__).resolve().parent / "out"
out.mkdir(exist_ok=True)
(out / "HepsiBenim.mcaddon").write_bytes(b"x" * 100)
PY

# --- sahte adb -------------------------------------------------------------
# Durum dosyalari: usb (kabloyla bagli seri no'lar), kablosuz (baglanilmis
# transport'lar), gonderilen (paket ulasan seri no'lar). BOZUK=<seri>: o
# cihazda dosya yarim kalmis gorunur.
cat > "$TMP/bin/adb" <<'STUB'
#!/bin/bash
D="$DURUM"
seri() { printf '%s\n' "${1%%.local:*}"; }
case "${1:-}" in
  devices)
    echo "List of devices attached"
    while read -r s; do printf '%s\tdevice usb:1 model:x\n' "$s"; done < "$D/usb"
    while read -r t; do printf '%s\tdevice model:x\n' "$t"; done < "$D/kablosuz" ;;
  connect)
    grep -qx -- "$2" "$D/kablosuz" || echo "$2" >> "$D/kablosuz"
    echo "connected to $2" ;;
  -s)
    t="$2"; shift 2
    case "$*" in
      *getprop*) seri "$t" ;;
      push*) seri "$t" >> "$D/gonderilen" ;;
      *"stat -c"*) if [ "$(seri "$t")" = "${BOZUK:-}" ]; then echo 7; else echo 100; fi ;;
    esac ;;
esac
exit 0
STUB
# --- sahte dns-sd: yayindaki tabletler $DURUM/yayin dosyasinda --------------
cat > "$TMP/bin/dns-sd" <<'STUB'
#!/bin/bash
case "$1" in
  -B) while read -r s; do echo "0:00 Add 3 14 local. _adb-tls-connect._tcp. adb-$s-abc"; done < "$DURUM/yayin" ;;
  -L) s="${2#adb-}"; s="${s%-*}"; echo "x can be reached at $s.local.:4000 (interface 14)" ;;
esac
exec sleep 30
STUB
chmod +x "$TMP/bin/adb" "$TMP/bin/dns-sd"

# ctl kod adlarini $HOME/.config/tablet-adlari'ndan okur: test kendi HOME'unu
# verir, makinedeki gercek dosyaya dokunmaz.
mkdir -p "$TMP/ev/.config"
cat > "$TMP/ev/.config/tablet-adlari" <<'EOF'
# kod-adi seri-no model
omer SERO SM-X520
zeynep SERZ SM-X520
EOF

# Gercek adb PATH'te KALMASIN: sahte bulunamazsa test gercek cihaza gonderirdi.
SAHTE_PATH="$TMP/bin:/usr/bin:/bin"
[ "$(PATH="$SAHTE_PATH" command -v adb)" = "$TMP/bin/adb" ] || { echo "sahte adb devrede degil" >&2; exit 1; }

gecti=0; kaldi=0
bekle() {
  if [ "$2" = "$3" ]; then gecti=$((gecti + 1)); printf '  ok    %s\n' "$1"
  else kaldi=$((kaldi + 1)); printf '  KALDI %s\n        beklenen: [%s]\n        alinan  : [%s]\n' "$1" "$2" "$3"; fi
}
# sahne <kabloyla seri no'lar> <yayindaki seri no'lar>
sahne() {
  local s
  : > "$TMP/durum/usb"; : > "$TMP/durum/yayin"; : > "$TMP/durum/kablosuz"; : > "$TMP/durum/gonderilen"
  for s in $1; do echo "$s" >> "$TMP/durum/usb"; done
  for s in $2; do echo "$s" >> "$TMP/durum/yayin"; done
}
# gonder [tablet]  -> CIKIS (cikis kodu), CIKTI, GIDEN (paket ulasan seri no'lar)
gonder() {
  CIKTI="$(env PATH="$SAHTE_PATH" HOME="$TMP/ev" DURUM="$TMP/durum" \
    BOZUK="${BOZUK:-}" bash "$KOK/ctl" deploy hepsibenim android "$@" 2>&1)"
  CIKIS=$?
  GIDEN="$(sort "$TMP/durum/gonderilen" | tr '\n' ' ')"
  GIDEN="${GIDEN% }"
}
sifir_mi() { if [ "$CIKIS" -eq 0 ]; then echo sifir; else echo "sifir degil"; fi; }

sahne "SERZ" "SERO"
gonder
bekle "bir tablet kabloyla: oteki yine kablosuz bulunur ve paket ona da gider" "SERO SERZ" "$GIDEN"
bekle "ikisi de alinca cikis 0" "sifir" "$(sifir_mi)"

sahne "TELEFON" "SERZ SERO"
gonder
bekle "ebeveynin telefonu kabloyla: cocuklarin tabletleri de alir" "SERO SERZ TELEFON" "$GIDEN"

sahne "SERZ" ""
gonder
bekle "tabletlerden biri yoksa bagli olan yine alir" "SERZ" "$GIDEN"
bekle "tabletlerden biri yoksa cikis sifir degil" "sifir degil" "$(sifir_mi)"
bekle "eksik tabletin adi soylenir" "1" "$(printf '%s' "$CIKTI" | grep -c 'gonderilmedi: omer')"

sahne "SERO" "SERZ"
gonder zeynep
bekle "tek tablet istenince kablosuz kesif yine yapilir" "SERZ" "$GIDEN"
bekle "tek tablet istenince oteki eksik sayilmaz" "sifir" "$(sifir_mi)"

sahne "SERO SERZ" ""
BOZUK=SERO gonder
bekle "boyutu uyusmayan gonderim cikisi sifir yapmaz" "sifir degil" "$(sifir_mi)"
bekle "bir tablette hata olsa da oteki paketi alir" "SERO SERZ" "$GIDEN"
# deploy.sh tek basina cagrildiginda da ayni sozlesme
sahne "SERO SERZ" ""
env PATH="$SAHTE_PATH" DURUM="$TMP/durum" BOZUK=SERO bash "$KOK/deploy/deploy.sh" --no-build \
  --file "$KOK/hepsibenim/out/HepsiBenim.mcaddon" >/dev/null 2>&1
CIKIS=$?
bekle "deploy.sh tek basina: boyut uyusmazliginda sifir degil" "sifir degil" "$(sifir_mi)"
bekle "deploy.sh tek basina: oteki cihaza yine gonderir" "SERO SERZ" "$(sort "$TMP/durum/gonderilen" | tr '\n' ' ' | sed 's/ $//')"

printf '\n%d gecti, %d kaldi\n' "$gecti" "$kaldi"
[ "$kaldi" -eq 0 ]
