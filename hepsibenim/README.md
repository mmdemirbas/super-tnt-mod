# Hepsi Benim

Minecraft Bedrock için bir davranış paketi. Kural tek cümle:

> **Bir bloğu kırarsan o türün dünyadaki bütün blokları yok olur ve senin olur.**

Çimen bloğunu kırarsan bütün çimen blokları, taşı kırarsan bütün taşlar,
bir gelinciği kırarsan bütün gelincikler gider. Bütün bloklar için geçerlidir;
istisna yoktur. Paket Super TNT'den ve Ölümcül paketlerinden bağımsızdır,
yalnız davranış paketidir (yeni blok ya da doku eklemez).

## Kural, ayrıntısıyla

- **Tür, bloğun kimliğidir** (`minecraft:stone`, `minecraft:poppy`). Granit
  taştan, meşe kalası huş kalasından, gelincik karahindibadan ayrı türdür.
  Tek ayrık durum kızıl taş cevheri: kazılınca yandığı için yanan ve sönük
  hali aynı türdür (taş ve derin taş içindekiler yine ayrı türler).
- **Yüklü parçalar hemen, gerisi yanına varınca.** Betik yalnız yüklü
  parçalara (chunk) dokunabilir. Kırıldığı an oyuncuların çevresindeki bütün
  yüklü parçalar temizlenir; o an yüklü olmayan yerler, bir oyuncu oraya
  vardığında aynı kurala uğrar. Dünyanın neresine gidersen git o tür orada da
  yok olur — ama gitmeden önce değil.
- **Silme bir olaydır, yasak değil.** Elindeki taşı sonradan yere koyarsan
  durur. Ta ki biri o türden bir bloğu yeniden kırana kadar: o zaman
  koydukların da gider (ve kıranın olur).
- **Bütün boyutlar.** Üst dünyada kırılan tür, Nether'e ya da End'e
  gidildiğinde orada da yok olur.
- **Yalnız oyuncunun kırdığı blok sayılır.** Patlama, piston, yanma bir türü
  silmez.

## Yok olanlar nereye gider

- **Bir yığını eline gelir** (o eşyanın yığın boyu kadar: çoğunda 64, tabelada
  16). Envanterin doluysa yer açtığında gelir.
- **Gerisi depoda bekler.** Depo oyuncuya özeldir, sayıyla tutulur (milyonlarca
  taş envantere sığmaz) ve dünyayla birlikte kaydedilir.
- **Depoyu kitap açar.** Dünyaya girince envanterine adı "Depo" olan bir kitap
  gelir; herhangi bir kitabı kullanmak (ekrana dokunmak) depoyu açar. Listede
  en çok olan en üsttedir; bir türe dokunmak bir yığın verir.
- **Kıran alır.** Başka bir oyuncunun yanında bulunan bloklar da kıranın
  deposuna yazılır; kimin kırdığı dünyayla birlikte kaydedilir. Kıran oyunda
  değilse, o parçayı bulan oyuncuya yazılır.
- **İki hücreli blok tek eşyadır.** Kapı, yatak ve uzun bitkiler (uzun ot,
  büyük eğrelti, ayçiçeği, uzun deniz otu) iki hücre kaplar ama depoya bir tane
  yazılır; yoksa koy-kır turu depoyu her seferinde ikiye katlardı. Ayrım blok
  durumundan yapılır (`upper_block_bit`, `head_piece_bit`, `sea_grass_type`);
  gerçek oyunda henüz görülmedi.
- **Eşyası olmayan blok** (ateş gibi) yok olur ama kimseye bir şey gelmez;
  eylem çubuğu o zaman "senin oldu" değil "yok oldu" der.
- **Sandık, fırın gibi içi dolu bloklar:** blok depoya gider, içindekiler
  olduğu yere dökülür.

## Hız: görülen önce, oyun takılmadan

Bir tablette oyuncunun çevresinde milyonlarca taş vardır; hepsini silmek
dakikalar sürebilir. Amaç bu yüzden "hepsi bir anda" değil, şu üçüdür:

1. **Görülen önce.** İş birimi 16×16×16'lık bölümdür. Bölümler oyuncuya
   uzaklıklarına göre sıralanır (dikey uzaklık iki kat sayılır): önce çevredeki
   yüzey, sonra ufuk ve derinler. Dalga bir küre gibi büyür; ayağının altındaki
   derin taş, yanı başındaki tepeden sonra gider.
2. **Oyun takılmaz.** Bloklar oyunun kendi `fillBlocks`'u ile silinir. Bir
   çağrının kaç blok sileceği ölçülen süreye göre ayarlanır: bir katla (256
   blok) başlar, çağrı 2 ms'den kısa sürüyorsa iki katına çıkar (en çok bölümün
   tamamı, 4096), 8 ms'yi aşarsa yarılanır. Tick başına harcanan süre de
   ölçülür: iki tick arası 65 ms'yi aşarsa (oyun geri kalıyor) bütçe yarılanır,
   55 ms'nin altındaysa 1 ms büyür (1–20 ms arası). Silinen blokların ardından
   gelen iş de (akan su, düşen kum) böyle hesaba girer.
3. **Aynı yer iki kez taranmaz.** Her parçanın kalıcı bir "sırası" vardır: ona
   uygulanmış son silmenin numarası. Parça yarım kaldıysa sıra bölüm bölüm
   saklanır: oyuncu uzaklaşsa ya da dünya kapanıp açılsa da bitmiş bölümler
   yeniden işlenmez ve oraya geri konan bloklar durur. (Kayıt saniyede birdir;
   kapanmadan önceki son saniyenin bölümleri yeniden taranabilir. Yarısında
   kalan bölüm bitmiş sayılmaz.) Bir bölüm önce tek geçişle sayılır; boşsa
   (çoğu bölüm) başka çağrı yapılmaz.

Hiç blok kırılmamış bir dünyada betik dünyayı taramaz ve hiçbir şey yazmaz.

**Ölçüldü mü?** Hayır. Süreler yalnız sahte saatle (sim) sınandı. İlk sürüm
(1.0.1) Ömer'in tabletinde taş kırılınca oyunu aşırı yavaşlattı ve yalnız
yakındaki taşlar gitti (2026-11-21); o sürümde en küçük çağrı 4096 blok, ilk
çağrı 16 384 bloktu ve dalga her parçada en dipten başlıyordu. 1.1.0 bu üçünü
değiştirdi; tablette nasıl davrandığı henüz görülmedi.

### Ölçüm satırı

Depo formunun altında gri bir satır durur; son kırmadan beri olanı gösterir:

| Alan | Anlamı |
|---|---|
| blok, çağrı, silme ms (en uzun) | silinen blok, silme çağrısı sayısı, bu çağrıların toplam ve en uzun süresi |
| tarama | bölüm sayımı çağrısı sayısı |
| betik ms | betiğin dalga boyunca harcadığı toplam süre |
| çağrı N blok | bir silme çağrısının o anki hedefi (256–4096) |
| bütçe, tick | tick başına bütçe ve iki tick arası ortalama süre (olağan: 50 ms) |
| bekleyen parça, atlanan | sırada bekleyen parça; "yüklü" denip erişilemeyen parça denemesi |
| düşen blok, yerdeki eşya | o boyuttaki düşen blok ve eşya varlıkları |

Oyun yavaşsa bu satırın ekran görüntüsü nedenini söyler: `tick` 50'nin çok
üstündeyse oyunun kendisi yetişemiyor; `silme ms / blok` büyükse silme pahalı;
ikisi de olağansa yavaşlık çizim tarafında (betik bunu göremez).

## Bir şey ters giderse

Betik beklenmedik bir hatayla karşılaşırsa sohbete kırmızı bir satır yazar:
`[Hepsi Benim] hata: …` (en çok 10 saniyede bir). Tablette içerik günlüğü
görünmediği için hata oynarken böyle fark edilir. Dünyaya girince
"Hepsi Benim: …" satırı ve Depo kitabı gelmiyorsa betik hiç yüklenmemiştir
(paket dünyada etkin değil ya da Minecraft sürümü eski).

## Bilinen sınırlar

- **Silinen bloğa yaslanan şeyler oyunun kurallarına göre davranır.** Çimen
  bloğu gidince üstündeki çiçek ve otlar düşer (eşya olarak yere), taş gidince
  kum ve çakıl dökülür, göllerin suyu aşağı akar. Bunlar oyunun kendi
  tepkisidir; kalabalık bir dalgada (her yer çiçekli bir ovada çimen kırmak)
  takılmanın asıl kaynağı betik değil bunlar olabilir.
- **Taşı kırmak dünyayı deler.** Bütün taş gidince mağaralara, oradan da
  derin taşa düşülür. Modun kuralı bu.
- **Kendi evin de gider.** Meşe kalasından bir evin varsa ve herhangi bir
  yerde bir meşe kalası kırılırsa ev de gider (kalaslar kıranın deposuna).
- **Sayılar parça yüklendikçe büyür.** Eylem çubuğundaki sayı o ana kadar
  bulunanı gösterir; yürüdükçe depo artar.

## Geliştirme

```bash
bash hepsibenim/tools/test.sh         # build + sim + mutasyonlar
./ctl verify hepsibenim               # aynısı, ctl üzerinden
./ctl deploy hepsibenim android-emu   # emülatöre
./ctl deploy hepsibenim android       # tabletlere
```

| Dosya | İş |
|---|---|
| `build.py` | Paketi üretir; sürüm (`VERSION`), kimlikler ve simge burada |
| `src/main.js` | Kural: silme motoru, parça sıraları, depo, depo defteri |
| `tools/fake-server.mjs` | `@minecraft/server` ve `-ui`'nin betiğin kullandığı kadarının taklidi |
| `tools/sim.mjs` | Betiği taklitle çalıştırır; süreyi de taklit eder (bütçe, çağrı boyu, oyunun gecikmesi) |
| `tools/mutations.mjs` | Betiği bozar, sim'in fark etmesini bekler |

`hepsi_benim_BP/` ve `out/` üretilir, depoya girmez. Tablete giden her
derlemede `build.py` içindeki `VERSION` artırılır; yoksa Minecraft "zaten var"
der.

Paket `@minecraft/server` 2.3.0 ve `@minecraft/server-ui` 2.0.0 kullanır;
Minecraft 1.21.120 ya da yenisi gerekir.

### Kalıcı veri

Her şey dünyanın dynamic property'lerinde durur:

| Anahtar | Değer |
|---|---|
| `t:<tür>` | `<sıra>\|<eşya>\|<oyuncu>` — o türün son silinme sırası, ele gelen eşyası ve onu son kıran |
| `p:<boyut>:<kx>:<kz>` | 16×16 parçalık bir kovadaki 256 parçanın sırası; yarım parça `sıra*adet.sıra*adet` (bölümler alttan üste) |
| `d:<oyuncu kimliği>` | depo: `{eşya: adet}` |
