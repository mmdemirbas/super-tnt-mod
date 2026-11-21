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
  deposuna yazılır. Kıran oyunda değilse, o parçayı bulan oyuncuya yazılır.
- **Eşyası olmayan blok** (ateş gibi) yok olur ama kimseye bir şey gelmez;
  eylem çubuğu o zaman "senin oldu" değil "yok oldu" der.
- **Sandık, fırın gibi içi dolu bloklar:** blok depoya gider, içindekiler
  olduğu yere dökülür.

## Neden hızlı

Bir tablette oyuncunun çevresinde yüz binlerce taş vardır. Üç şey işi
oyunu dondurmadan bitirir:

1. **Blok blok değil, dilim dilim.** Betik blokları tek tek gezmez; oyunun
   kendi `fillBlocks`'una "bu 16×16×N hacimdeki şu türü havayla değiştir" der.
   Tarama ve silme oyunun yerel kodunda yapılır, kaç blok silindiğini de o
   söyler.
2. **Her parça yalnız eksiği için taranır.** Her parçanın bir "sırası" vardır:
   ona uygulanmış son silmenin numarası. Yeni bir tür kırılınca parça yalnız o
   tür için taranır; temizlenmiş parça bir daha taranmaz. Hiç görülmemiş bir
   parçada bekleyen bütün türler önce tek geçişle sayılır: dilim boşsa (çoğu
   hava dilimi) tür başına geçiş yapılmaz, doluysa en çok rastlanan türden
   başlanır ve sayım tamamlanınca durulur.
3. **İş tick'lere yayılır, en yakın parça önce.** Tick başına 20 ms'lik bir
   bütçe vardır (bir tick 50 ms). Dalga oyuncudan dışarı doğru yayılır: ayağının
   altı hemen gider, ufuk birkaç saniye sonra. Tek bir çağrı bütçeyi aşarsa
   (dolu bir taş dilimi) dilim yüksekliği yarılanır (en az 16 blok), hızlı
   bitiyorsa iki katına çıkar (en çok 128 blok = 32 768 blokluk hacim).

Hiç blok kırılmamış bir dünyada betik dünyayı taramaz ve hiçbir şey yazmaz.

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
| `tools/sim.mjs` | Betiği taklitle çalıştırır; süreyi de taklit eder (bütçe, dilim) |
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
| `t:<tür>` | `<sıra>\|<eşya>` — o türün son silinme sırası ve ele gelen eşyası |
| `p:<boyut>:<kx>:<kz>` | 16×16 parçalık bir kovadaki 256 parçanın sırası |
| `d:<oyuncu kimliği>` | depo: `{eşya: adet}` |
