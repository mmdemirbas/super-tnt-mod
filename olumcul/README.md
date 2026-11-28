# Ölümcül Yeşil ve Ölümcül Gri

Minecraft Bedrock için iki davranış paketi. İkisi de aynı kuralı koyar, yalnız
renk değişir:

**Kural:** o renkteki bir bloğa ya da moba *değen* oyuncu ölür; eşyaları öldüğü
yere düşer.

Paketler birbirinden ve Super TNT'den bağımsızdır: her birinin kendi kimlikleri
ve kendi sürümü vardır, aynı dünyada birlikte ya da tek başına açılabilirler.
İkisi birlikte açılırsa hem yeşil hem gri öldürür.

## Ne ölüm, ne değil?

Örnekler Ölümcül Yeşil'den; Ölümcül Gri'de "yeşil" yerine "gri" okunur.

| Durum | Sonuç |
|---|---|
| Yeşil bloğun üstünde durmak, yanına yaslanmak, başını çarpmak | ölür |
| Otun, ekinin, sarmaşığın içinden geçmek | ölür |
| Nilüfer yaprağına basmak | ölür |
| Bataklıkta (mangrov bataklığı dahil) suya girmek | ölür (yalnız Yeşil'de) |
| Yeşil bir moba değmek (zombi, creeper...) ya da onun sana değmesi | ölür |
| Üstüne kar yağmış çim bloğuna basmak ya da yaslanmak | yaşar (blok beyaz görünüyor) |
| Üstü ince karla örtülü başka bir bloğun (yaprak, taş) üstüne basmak | yaşar (basılan yüz kar); yanına yaslanan ölür |
| Yeşil bloğu değmeden, uzaktan kazmak | yaşar |
| Kazılan bloğu, başka bir yeşile değmeden yerden almak | yaşar |
| Yeşil bloğu elde ya da envanterde taşımak | yaşar |
| Bataklık dışındaki suya girmek | yaşar |
| Tekneyle, atla ya da vagonla yeşil blokların üstünden geçmek | yaşar (bloğa oyuncu değil binek değiyor); inince kural işler |
| Teknedeyken yeşil bir mobun değmesi | ölür (arada bir şey yok) |
| Yeşil bir bineğe binmek (zombi at) | ölür |

Pakette eşyaya dokunan kod yoktur: ölen oyuncunun eşyaları, her ölümde olduğu
gibi, öldüğü yere düşer. Onları geri almak için oraya o renge değmeden dönmek
gerekir. Dünyada "envanteri koru" açıksa eşyalar oyuncuda kalır.

## Doğulan yer turuncu

Oyuncu bir dünyada (üst dünyada) ilk doğduğunda ayağının altına beş blok yarıçaplı turuncu
(beton) bir daire döşenir ve dairenin üstündeki ölümcül bloklar kaldırılır
(Yeşil'de ot ve yaprak, Gri'de taş). Başka engellere dokunulmaz. Dairede kalan
ya da kalkan ocak, huni, fırlatıcı, sandık gibi blokların içindekiler yok olmaz,
zeminin üstüne dökülür (blok gider).

Bölge, oyuncu doğar doğmaz koşsa da doğduğu noktaya döşenir. Koruma sürerken
bölgedeki ölümcül moblar (Yeşil'de zombi, Gri'de iskelet...) dünyadan kaldırılır;
koruma bitince bölgeye giren mob yerinde kalır ve değerse öldürür.

**Çocuğun hayvanı silinmez.** Evcil hayvan (Gri'de evcil kurt), isim verilmiş
mob ve koyun (boyalı koyun doğada doğandan ayırt edilemediği için her koyun)
dünyadan kaldırılmaz; bölgenin 9–13 blok dışında güvenli bir yere taşınır.
Böyle bir yer bulunamazsa olduğu yerde kalır, yani koruma bitince ona değen
ölür.

Her ölümden sonra oyuncu, öldüğü ya da yattığı yerde değil, **bu ilk turuncu
bölgede** doğar; bölge bozulduysa onarılır. Dünyadan çıkıp girmek doğuş
sayılmaz: oyuncu bıraktığı yerde belirir.

Doğulan yerin parçaları henüz yüklenmemişse onarım yapılmış sayılmaz; her yarım
saniyede bir, bölgenin her bloğu okunana kadar yeniden denenir. Bu sırada
bölgede duran oyuncunun koruması sürer; bölgeden uzaktaki oyuncu kurala
tabidir.

Bölge yalnız üst dünyada kurulur. Paket, oyuncusu Nether ya da End'de olan bir
dünyaya sonradan eklendiyse o yer kaydedilmez; bölge ve başlangıç eşyaları,
oyuncu üst dünyada doğduğunda (ölünce ya da dünyaya girince) gelir.

## Başlangıç eşyaları

Bir dünyada ilk doğuşta oyuncuya bir tahta kürek ve beş meşe kalas verilir.
Ölünce yenisi verilmez; eşyalar ölünen yerde kalır. İki renk paketi aynı
dünyada açıksa eşyalar bir kez verilir.

## Koruma yalnız doğuşta

- **Doğunca 3 saniye koruma.** Sayaç oyuncunun ilk hareketiyle (yürümek ya da
  bakınmak) başlar, yoksa dünya yüklenirken akıp biter; ekranda geri sayım
  görünür. Başka hiçbir koruma yoktur: süre bitince o renge değen o an ölür.
- **Yaratıcı ve izleyici modunda kural işlemez.** Yalnız hayatta kalma ve macera
  modunda ölünür; yaratıcıdan hayatta kalmaya geçmek koruma vermez.

## Ölümcül Yeşil: neler yeşil?

Listeler `build.py` içindedir (`YESIL_BLOKLAR`, `YESIL_MOBLAR`).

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
- **Moblar:** zombi, zombi köylü, creeper, balçık, kaplumbağa, zombi at,
  bataklık iskeleti (bogged); yünü yeşil ya da açık yeşil boyalı koyun.

Bilerek dışarıda: çiçekler, yosunlu taşlar, kiraz ve soluk meşe yaprakları,
çarpık (warped) bloklar, oksitlenmiş bakır; boğulmuş (turkuaz), zombileşmiş
piglin, papağan ve kurbağa (yalnız birer türleri yeşil).

## Ölümcül Gri: neler gri?

Gri bloklar aile aile geldiği için tek tek yazılmaz; `build.py` onları
Bedrock'un blok listesinden desenle seçer (`GRI_DESEN`, `GRI_DEGIL`).

- **Taşlar:** taş, kırıktaş, çakıl, andezit, düz taş, taş tuğla, derin taş
  (deepslate) ailesi, tüf ailesi, bazalt, kil, katman kayası (bedrock) — ve
  bunların basamak, yarım blok ve duvarları.
- **Cevherler:** taş ve derin taş içindeki bütün cevherler (kömür, demir, bakır,
  elmas...). Altın cevheri ve nether cevherleri dışarıda.
- **Yapılmış bloklar:** ocak, fırlatıcı, damlatıcı, gözlemci, taş kesici, örs,
  kazan, huni, bileği taşı, mıknatıs taşı, demir bloğu, demir parmaklık, demir
  kapı, piston.
- **Boyalı bloklar:** gri ve açık gri yün, halı, beton, beton tozu, terakota,
  sırlı terakota, cam, cam levha, shulker kutusu.
- **Moblar:** iskelet, başıboş (stray), gümüş balığı, kurt, demir golem,
  yağmacı (pillager), öfkeli (vindicator), büyücü (evoker), yıkıcı (ravager),
  vex, hayalet (phantom), yunus, yaşlı gardiyan; yünü gri ya da açık gri
  koyun (doğada da çıkar).

Bilerek dışarıda: kumtaşı, karataş, yosunlu taşlar, mumlar, taş düğme; solmuş
iskelet (siyah), yarasa, eşek.

Bu modda mağaralar, dağlar ve köylerin taş yolları ölümcüldür: taşı ancak
uzaktan kazarak ilerlenir.

## Renk görünene göre sayılır

Bir bloğun adı değil, oyuncunun gördüğü renk belirler:

- **Karlı çim** beyaz görünür, öldürmez (üstü de yanları da).
- **Üstü ince karla örtülü** yaprak ya da taşın üst yüzü kardır, basılabilir;
  yanları kendi rengindedir.
- **Koyun** yününün rengiyle sayılır; kırkılmışsa hiçbir renkten değildir.

Bilinen ve bilerek bırakılan sapmalar: kar yağarken beyazlaşan yapraklar hâlâ
yeşil sayılır; kurak biyomlarda sararmış çim de yeşil sayılır; kurdun gri
olmayan türleri (kahverengi, siyah) de Gri'de öldürür; gri kedi, tavşan ve at
öldürmez. Betik bu ayrımları güvenilir biçimde göremiyor.

## Mobların ölçüsü

Betik API'si mobun gövde kutusunu vermediği için ölçüler `build.py` içindeki
tablodan gelir ve yetişkin mobun ölçüsüdür. Yavru zombi ve küçük balçık da
yetişkin ölçüsüyle sayılır: onlara, göründüklerinden biraz daha uzaktan
"değilmiş" olur.

## Geliştirme

```bash
bash olumcul/tools/test.sh        # iki paket: build + sim + mutasyonlar
./ctl verify gri                  # tek paket, ctl üzerinden
./ctl deploy gri android-emu      # emülatöre
./ctl deploy yesil android        # tabletlere
```

| Dosya | İş |
|---|---|
| `build.py` | Paketleri üretir; `RENKLER` tablosu, renk listeleri ve sürümler burada |
| `src/main.js` | Kural: değme denetimi, koruma, öldürme (bütün renkler için tek betik) |
| `tools/sim.mjs` | Betiği sahte bir `@minecraft/server` ile çalıştırır |
| `tools/mutations.mjs` | Betiği bozar, sim'in fark etmesini bekler |

`olumcul_*_BP/` ve `out/` üretilir, depoya girmez. Tablete giden her derlemede
o paketin `RENKLER` tablosundaki sürümü artırılır; yoksa Minecraft "zaten var"
der. `src/main.js` değiştiyse iki paketin sürümü de artar.

Yeni bir renk eklemek: `RENKLER`'e bir satır (yeni kimliklerle), `ctl` içindeki
`MODLAR` tablosuna bir satır, `ajans.toml`'a bir `deploy <ad>` işlemi.

Paketler `@minecraft/server` 2.3.0 kullanır (bataklık biyomunu sormak için), bu
yüzden Minecraft 1.21.120 ya da yenisi gerekir.
