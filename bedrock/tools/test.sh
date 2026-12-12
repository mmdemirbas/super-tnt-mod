#!/bin/bash
# Tablete gondermeden once calistirilacak tek komut.
#
#     bash bedrock/tools/test.sh
#
# Dort katman, ucuzdan pahaliya. Her biri digerinin GORMEDIGI bir seyi gorur:
#   1. build      — paket uretiliyor mu
#   2. check_pack — kimlikler, dil satirlari, ipucu sozlesmesi (statik)
#   3. sim        — betik GERCEKTEN calisiyor mu (Minecraft olmadan)
#   4. mutasyon   — 2 ve 3 gercekten bir sey yakaliyor mu
#
# Uc numara olmadan ilk iki katman "her sey yolunda" der ve paket tablette
# acilir acilmaz olur: olmayan bir cagri, yanlis bir imza ya da modul
# yuklenirken atilan tek bir hata butun betigi sessizce oldurur.
set -u
cd "$(dirname "$0")/../.." || exit 1
fail=0

step() {
  printf '\n\033[1m== %s\033[0m\n' "$1"
  shift
  if "$@"; then
    return 0
  fi
  fail=$((fail + 1))
  printf '\033[31m   GECMEDI\033[0m\n'
}

rm -rf bedrock/__pycache__

# Sim mutasyonlari calisma agacina yazmaz (bkz. sim/mutations.sh basi), o
# yuzden en basta arka planda baslar ve adim 1-3 ile statik mutasyonlarla ayni
# anda kosar; sonucu 4. adimda okunur. Kaynak build.py once kopyalanir, cunku
# statik mutasyonlar bedrock/build.py'yi yerinde bozup geri aliyor.
# Kendi surec grubunda baslar (setpgid): yarida kesilen bir kosuda temizle()
# butun grubu (bash + python + node'lar) oldurur, geride surec kalmaz.
TMPD=$(mktemp -d)
SIM_PID=""
temizle() {
  if [ -n "$SIM_PID" ] && kill -0 "$SIM_PID" 2>/dev/null; then
    kill -TERM -- "-$SIM_PID" 2>/dev/null || kill -TERM "$SIM_PID" 2>/dev/null
    wait "$SIM_PID" 2>/dev/null
  fi
  rm -rf "$TMPD"
}
trap temizle EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
cp bedrock/build.py "$TMPD/build.py"
python3 -c 'import os, sys; os.setpgid(0, 0); os.execvp("bash", ["bash"] + sys.argv[1:])' \
  bedrock/tools/sim/mutations.sh "$TMPD/build.py" < /dev/null > "$TMPD/sim.out" 2>&1 &
SIM_PID=$!

# Iki betik de kosar; biri bile kacirirsa adim GECMEDI. Eskiden bash -c'nin
# cikis kodu yalniz son betigin (ve tail'in) kodu idi: mutation_test.sh'daki
# bir kacirma "hepsi gecti" altinda gizleniyordu — bir kez oldu.
mutasyonlar() {
  local o1 r1 r2
  o1=$(bash bedrock/tools/mutation_test.sh 2>&1); r1=$?
  echo "$o1" | grep -E "KACIRDI|yakalanan|paket yeniden" || echo "$o1" | tail -4
  wait "$SIM_PID"; r2=$?
  SIM_PID=""
  grep -E "KACIRDI|yakalanan" "$TMPD/sim.out" || tail -4 "$TMPD/sim.out"
  [ "$r1" -eq 0 ] && [ "$r2" -eq 0 ]
}

step "1/4  paket uretimi" bash -c 'python3 bedrock/build.py | tail -3'
step "2/4  statik denetim" python3 bedrock/tools/check_pack.py
step "3/4  betigi calistir" node bedrock/tools/sim/run.mjs
step "4/4  mutasyonlar" mutasyonlar

printf '\n'
if [ "$fail" -eq 0 ]; then
  printf '\033[32mhepsi gecti — paket: bedrock/out/SuperTNT.mcaddon\033[0m\n'
  python3 - <<'PY'
import json
v = json.load(open("bedrock/super_tnt_BP/manifest.json"))["header"]["version"]
print("surum:", ".".join(map(str, v)))
print("adb push bedrock/out/SuperTNT.mcaddon /sdcard/Download/SuperTNT-%s.mcaddon" % ".".join(map(str, v)))
PY
else
  printf '\033[31m%d adim gecmedi — tablete gonderme\033[0m\n' "$fail"
fi
exit "$fail"
