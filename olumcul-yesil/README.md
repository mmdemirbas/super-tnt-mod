# Ölümcül Yeşil

Minecraft Bedrock için bir davranış paketi. Super TNT'den bağımsızdır: kendi
kimlikleri ve kendi sürümü vardır, aynı dünyada onunla birlikte ya da tek başına
açılabilir.

**Kural:** yeşil bir bloğa *değen* oyuncu ölür ve bütün eşyaları silinir.

## Ne ölüm, ne değil?

| Durum | Sonuç |
|---|---|
| Yeşil bloğun üstünde durmak, yanına yaslanmak, başını çarpmak | ölür |
| Otun, ekinin, sarmaşığın içinden geçmek | ölür |
| Nilüfer yaprağına basmak | ölür |
| Bataklıkta (mangrov bataklığı dahil) suya girmek | ölür |
| Yeşil bloğu değmeden, uzaktan kazmak | yaşar |
| Kazılan bloğu, başka bir yeşile değmeden yerden almak | yaşar |
| Yeşil bloğu elde ya da envanterde taşımak | yaşar |
| Bataklık dışındaki suya girmek | yaşar |
| Bataklık suyunun üstünde kayıkla gitmek | yaşar (suya oyuncu değil kayık değiyor) |

Ölen oyuncunun envanteri, zırhı, öbür elindeki ve imlecindeki eşya ölmeden
önce silinir; yere bir şey düşmez. Ender sandığına dokunulmaz.

## Doğulan yer turuncu

Oyuncu doğduğunda ayağının altına beş blok yarıçaplı turuncu (beton) bir daire
döşenir ve dairenin üstündeki yeşil bloklar (ot, yaprak) kaldırılır. Dünyaya ilk
girişte ve her ölümden sonra, nerede doğulursa orada olur: yatağın yanında
doğan oyuncunun yatak odası da turuncu olur. Dünyadan çıkıp girmek doğuş
sayılmaz. Yeşil olmayan engellere (ağaç gövdesi, toprak yamaç) dokunulmaz.

## İki ek kural

Bunlar istenen kuralın üstüne eklendi, çünkü onlarsız oyun oynanmıyor:

- **Doğunca 10 saniye koruma.** Dünyaların çoğunda doğma noktası çimdir; koruma
  olmasa oyuncu doğar doğmaz ölür ve bu sonsuza dek sürer. Sayaç oyuncunun ilk
  hareketiyle (yürümek ya da bakınmak) başlar, yoksa dünya yüklenirken akıp
  biter. Koruma süresince
  ekranda geri sayım görünür; o sürede yeşilden uzaklaşmak (ya da altındaki çimi
  kazıp toprağa inmek) gerekir. Yaratıcıdan hayatta kalmaya geçince de verilir.
- **Yaratıcı ve izleyici modunda kural işlemez.** Yalnız hayatta kalma ve macera
  modunda ölünür.

## Hangi bloklar yeşil?

Liste `build.py` içindeki `YESIL` tablosudur; değiştirmek için orayı düzenle.

- **Katı bloklar:** çim bloğu, yosun bloğu, yapraklar (meşe, ladin, huş, orman,
  akasya, koyu meşe, mangrov, açelya), açelya çalıları, kaktüs, bambu, karpuz,
  balçık bloğu, zümrüt bloğu, kuru yosun bloğu, yeşil kurbağa ışığı; yeşil ve
  açık yeşil yün, beton, beton tozu, terakota, sırlı terakota, cam, cam levha,
  shulker kutusu.
- **Yassı bloklar:** nilüfer yaprağı, yosun halısı, yeşil ve açık yeşil halı.
- **Bitkiler:** kısa ot, uzun ot, eğrelti otları, çalılar, sarmaşık, mağara
  sarmaşığı, fidanlar, buğday, havuç, patates, pancar, karpuz ve balkabağı sapı,
  şeker kamışı, yosun (kelp), deniz otu, deniz hıyarı, damlayaprak.
- **Bataklık suyu:** blok değil biyom meselesi; `src/main.js` içinde ele alınır.

Bilerek dışarıda bırakılanlar: çiçekler, yosunlu taşlar, kiraz ve soluk meşe
yaprakları, çarpık (warped) bloklar, oksitlenmiş bakır.

## Geliştirme

```bash
bash olumcul-yesil/tools/test.sh      # build + sim + mutasyonlar
./ctl verify yesil                    # aynısı, ctl üzerinden
./ctl deploy android-emu yesil        # emülatöre
./ctl deploy android yesil            # tabletlere (mod adı yazılmazsa bütün modlar)
```

| Dosya | İş |
|---|---|
| `build.py` | Paketi üretir; `YESIL` tablosu ve `VERSION` burada |
| `src/main.js` | Kural: değme denetimi, koruma, öldürme |
| `tools/sim.mjs` | Betiği sahte bir `@minecraft/server` ile çalıştırır |
| `tools/mutations.mjs` | Betiği bozar, sim'in fark etmesini bekler |

`olumcul_yesil_BP/` ve `out/` üretilir, depoya girmez. Tablete giden her
derlemede `VERSION` artırılır; yoksa Minecraft "zaten var" der.

Paket `@minecraft/server` 2.3.0 kullanır (bataklık biyomunu sormak için), bu
yüzden Minecraft 1.21.120 ya da yenisi gerekir.
