# Ölümcül Yeşil

Minecraft Bedrock için bir davranış paketi. Super TNT'den bağımsızdır: kendi
kimlikleri ve kendi sürümü vardır, aynı dünyada onunla birlikte ya da tek başına
açılabilir.

**Kural:** yeşil bir bloğa *değen* oyuncu ölür; eşyaları öldüğü yere düşer.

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
| Tekneyle, atla ya da vagonla yeşilin üstünden geçmek | yaşar (yeşile oyuncu değil binek değiyor); inince kural işler |

Pakette eşyaya dokunan kod yoktur: ölen oyuncunun eşyaları, her ölümde olduğu
gibi, öldüğü yere düşer. Onları geri almak için oraya yeşile değmeden dönmek
gerekir. Dünyada "envanteri koru" açıksa eşyalar oyuncuda kalır.

## Doğulan yer turuncu

Oyuncu bir dünyada ilk doğduğunda ayağının altına beş blok yarıçaplı turuncu
(beton) bir daire döşenir ve dairenin üstündeki yeşil bloklar (ot, yaprak)
kaldırılır. Yeşil olmayan engellere (ağaç gövdesi, toprak yamaç) dokunulmaz.

Her ölümden sonra oyuncu, öldüğü ya da yattığı yerde değil, **bu ilk turuncu
bölgede** doğar; bölge bozulduysa onarılır. Dünyadan çıkıp girmek doğuş
sayılmaz: oyuncu bıraktığı yerde belirir.

## Koruma yalnız doğuşta

- **Doğunca 3 saniye koruma.** Sayaç oyuncunun ilk hareketiyle (yürümek ya da
  bakınmak) başlar, yoksa dünya yüklenirken akıp biter; ekranda geri sayım
  görünür. Başka hiçbir koruma yoktur: süre bitince yeşile değen o an ölür,
  "uzaklaş" diye bir uyarı süresi verilmez.
- **Yaratıcı ve izleyici modunda kural işlemez.** Yalnız hayatta kalma ve macera
  modunda ölünür; yaratıcıdan hayatta kalmaya geçmek koruma vermez.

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
./ctl deploy yesil android-emu        # emülatöre
./ctl deploy yesil android            # tabletlere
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
