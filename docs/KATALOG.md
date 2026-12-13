# Katalog

Paketteki her TNT, blok, eşya, canavar ve kılık; `bedrock/build.py` listelerinden
`scripts/katalog.py` üretir, elle düzenlenmez.

Sürüm 1.70.0: 72 TNT, 51 blok, 69 eşya, 9 canavar, 140 kılık. Tarifte `M` malzeme, ortadaki `T` normal TNT: 8 malzeme + 1 TNT = 1 özel TNT.

## TNT'ler

| TNT | Ne yapar | Tarif malzemesi |
|---|---|---|
| Elmas TNT | 2.5x patlama gücü - dev kraterler açar | diamond |
| Zıplatan TNT | Yakındaki HER ŞEYİ gökyüzüne fırlatır! Blok hasarı yoktur. | slime ball |
| Zeynep TNT | Lacivert TNT — patlayınca etrafa boş kağıtlar saçar! | paper |
| Çoklu Zeynep TNT | Patladığında etrafa 'Zeynep' isimli köylüler saçar. | book |
| Abi TNT | Patladığında etrafa 'Abi' isimli köylüler saçar. | iron sword |
| Anne TNT | Patladığında etrafa 'Anne' isimli köylüler saçar. | cookie |
| Baba TNT | Patladığında etrafa 'Baba' isimli köylüler saçar. | iron pickaxe |
| Bebek TNT | Patladığında etrafa 'Bebek' isimli yavru köylüler saçar. | bed |
| Bulut TNT | 1 dakika yağmur başlatır ve gökyüzünü bulutlandırır. | white wool |
| Ay TNT | Gündüzse güneşi aya dönüştürür — gece olur. | glowstone dust |
| Kalp TNT | Yakındaki oyunculara can yenileme + kalkan verir, efektleri ve boyutu sıfırlar. Can Artırıcı'nın verdiği can da biter. | red wool |
| Buz TNT | 14 blok yarıçapı buzla kaplar. O alandaki herkesi (patlatan hariç) 30 sn dondurur. 30 sn yağış başlar (soğuk biyomda kar). | packed ice |
| Küçültme TNT | Yakındaki oyuncuları minicik yapar! Kalp TNT ile eski boyutuna dönersin. | amethyst shard |
| Büyütme TNT | Yakındaki oyuncuları dev yapar! Kalp TNT ile eski boyutuna dönersin. | pumpkin |
| Çizgi TNT | Etrafa kağıt, mürekkep ve tüy saçar — kendi defterini topla! | string |
| Zeynep Redstone TNT | Dev patlama — patlatan hariç yakındaki herkesi yener! Dikkatli kullan. | repeater |
| Altın TNT | Merkez patlama + etrafa 5 küçük patlama dalgası saçar. | gold ingot |
| Zümrüt TNT | Zümrüt, elmas, altın ve lapis yağdırır. | emerald |
| Şimşek TNT | 20 yıldırım çağırır. Yıldırım yakar ve öldürebilir — patlattıktan sonra uzaklaş! | lightning rod |
| Nükleer TNT | Dev patlama + radyasyon (wither) hasarı — öldürebilir! | beacon |
| Görünmez TNT | Taş kılığında — kimse fark etmez! | tinted glass |
| Redstone TNT | Çok güçlü patlama; 20 blok yarıçapındaki oyunculara hız ve güç verir. | redstone block |
| Maden TNT | Patladığında her işlenmiş madenden 10 tane saçar. | iron ingot |
| Çalışma Tezgahı TNT | Etrafa altın kasklar, netherite kılıçlar, demir baltalar ve bir netherite külçesi saçar. | crafting table |
| Dünya TNT | Etrafa bir sürü 'dünya' (ender pearl, toprak, çim, su) saçar. | grass block |
| Gökkuşağı TNT | Gerçeğinden bile güzel renkli yünler saçar! | magenta dye |
| Zümrüt Yağmuru TNT | Patladığında etrafa zümrüt blokları saçar. | emerald block |
| 200 TL TNT | Patladığında etrafa bir sürü kağıt para saçar. | gold block |
| Kuruş TNT | Patladığında etrafa bir sürü madeni para saçar. | gold nugget |
| Pasta TNT | Patladığında etrafa pastalar saçar. | cake |
| Zebra TNT | Siyah-beyaz çizgili — kağıt saçar! | black wool |
| Harf TNT | Etrafa kağıt saçar. | writable book |
| Zehir TNT | Yakındaki herkese yavaşlatma ve zehir verir. | spider eye |
| Zeynep Komut TNT | Yakındaki oyunculara tüm güçlü efektleri ve 10 Nether Yıldızı verir. | nether star |
| Pırt TNT | Etrafa pırt kokusu (yeşil bulut) saçar — ufak bulantı verir. | brown mushroom |
| Temizleyici TNT | Tüm efektleri ve boyut değişikliklerini temizler. | milk bucket |
| Yağmur TNT | 1 dakika yağmur başlatır. | blue dye |
| Şimşek Yağmuru TNT | Yakına 30 yıldırım yağdırır ve 1 dakika fırtına başlatır. Yıldırım yakar ve canlıyı öldürebilir — uzakta dur! | trident |
| Güneş TNT | Geceyse ayı güneşe dönüştürür — gündüz olur. | glowstone |
| Virüs TNT | Bir sürü virüs saçar... ama hepsi yok olur. Aslında hiçbir şey olmaz. | fermented spider eye |
| Kaya Katmanı TNT | 25 blok yarıçapında HER ŞEYİ yok eder - bedrock dahil! Bedrock yalnız yaratıcı modda bulunur. | bedrock |
| Cam TNT | Patlayınca 30 blok yarıçapındaki tüm cam bloklarını kırar! | glass |
| Kıyamet TNT | Her şeyi yok eder ve tüm oyuncuları öldürür — sen de öldün. | wither skeleton skull |
| Dondurucu TNT | 9 blok yarıçapını buzla kaplar. Kalıcıdır: sandıklar içindekilerle yok olur. | ice |
| Su TNT | Ateşleri söndürür ve geçici su birikintileri bırakır (10 sn). | water bucket |
| Ölümcül Su TNT | 15 blok yarıçapını suyla doldurur (30 sn sonra kurur). | pufferfish |
| Mob Dondurucu TNT | 14 blok yarıçapındaki boş yerleri buzla doldurur. 30 sn sonra buz gider. Blokların kalır. | blue ice |
| Nether TNT | Etraftaki blokları netherrack yapar! Kalıcıdır: sandıklar içindekilerle yok olur. | netherrack |
| End TNT | Etraftaki blokları end stone yapar! Kalıcıdır: sandıklar içindekilerle yok olur. | end stone |
| Gökkuşağı Yün TNT | Blokları renkli yüne dönüştürür (20 blok yarıçap). Kalıcıdır: sandıklar içindekilerle yok olur. | light blue wool |
| Makarna TNT | Blokları yiyecek görünümlü bloklara dönüştürür - afiyet olsun! Kalıcıdır: sandıklar içindekilerle yok olur. | wheat |
| Şeker TNT | Çikolata ve şeker dünyası yaratır + hız ve zıplama! (İnerken dikkat.) Kalıcıdır: sandıklar içindekilerle yok olur. | sugar |
| Gülen Yüz TNT | Çıngırak sesiyle dünyayı sarıya boyar! 12 blok yarıçap. Kalıcıdır: sandıklar içindekilerle yok olur. | yellow dye |
| Karışık Kuruşuk TNT | Dünyayı ezik büzük yapar — siyah/kahverengi/gri beton. Kalıcıdır: sandıklar içindekilerle yok olur. | gravel |
| Elmas Diyarı TNT | 18 blok yarıçapındaki dünyayı elmas blokuna çevirir. Kalıcıdır: sandıklar içindekilerle yok olur. | diamond block |
| Mıknatıs TNT | 3 saniye boyunca yakındaki her şeyi çeker, sonra BOOM! | iron block |
| Takas TNT | Yakındaki tüm canlıların konumlarını rastgele karıştırır! | ender pearl |
| Güneş Kristal TNT | 15 End kristali yaratır. DİKKAT: kristale vurursan büyük patlar! | end crystal |
| Uyku TNT | Patlatan dışındaki herkesi 30 sn 'uyutur': yavaşlama, körlük, bulantı, güçsüzlük, kazma yorgunluğu. | pink wool |
| Gizli TNT | Cam kılığında — 25 blok yarıçapında patlatan hariç her canlıyı anında öldürür! | glass pane |
| Mağara TNT | Yer altında mağara oyar ve korkunç yaratıklar doğurur! | stone |
| Küp TNT | Yerin içine doğru büyük bir küp şeklinde kazı yapar! | cobblestone |
| Lav Küpü TNT | Altına doğru 25×25×25'lik bir küp kazar ve içini LAVLA doldurur! Kalıcıdır, ana kaya kalır. Evler, sandıklar ve içindekiler gider, yakındaki ağaçlar tutuşabilir. Yakınındaysan lava düşersin: hemen kaç! | magma |
| Buz Küpü TNT | Altına doğru 25×25×25'lik bir küp kazar ve içini KAR TOZUYLA doldurur! Kalıcıdır, ana kaya kalır. Evler, sandıklar ve içindekiler gider. Yakınındaysan kar tozuna batıp donarsın: hemen kaç! | snow |
| Lego TNT | Blokları renkli Lego tuğlalarına dönüştürür! Kalıcıdır: sandıklar içindekilerle yok olur. | brick |
| Odun TNT | Yakındaki ağaçları yok eder (gövde ve yapraklar). Kütükten ev duvarları da gider. | oak log |
| Yerçekimi TNT | Yakındaki canlıları 10 sn havaya kaldırır — inerken dikkat! | feather |
| Komut TNT | 20 blok yarıçapındaki her şeyi yok eder. Komut bloğu yalnız yaratıcı modda bulunur. | command block |
| Dağ TNT | Etrafa taştan bir tepe yükseltir! | deepslate |
| Elmas Zırh TNT | 40 blok yarıçapındaki TÜM canlıları yok eder — dev patlama! | diamond chestplate |
| Üreyen TNT | Güçlü bir patlamayla dünyayı sarsar! | tnt |
| Yürüyen TNT | Büyük bir patlama yapar! | leather boots |

## Bloklar

| Blok | Ne yapar |
|---|---|
| Hayalet Blok | Çim gibi görünür ama içinden geçilir — tuzak! |
| Tahta Hayalet Blok | Tahta gibi görünür ama içinden geçilir — tuzak! |
| Ayna | Karanlıkta parlayan dekoratif ayna. |
| Doğru Altın Plaka | Altın plaka gibi görünür — ama tamamen zararsız. |
| Yanlış Altın Plaka | Altın plaka gibi görünür — üstüne basan anında ölür! |
| Işık Bombası | Çok parlak ışık saçan dekoratif blok. |
| Zehir Toprağı | Zehirli toprak — üstüne basan zehirlenir ve zarar görür! |
| ? Bloğu | Kır — içinden rastgele bir şey çıkar! |
| Herobrine Çağırıcı | Yerleştir — korkunç yaratıklar çağırır! |
| End Kapısı | Üstüne çık — End'e ışınlanırsın! Tek yön: bu kapı geri getirmez. Ejderhayı yenince ya da ölünce dönersin. |
| Sahip Kapısı | Yalnız koyan dokununca 4 sn açılır. Ama herkes kırabilir. |
| Kilitli Sandık | Oyuncak kilit: eşya saklamaz, dokununca yalnız mesaj verir. Herkes kırabilir. |
| Şifreli Sandık | Eşya saklamaz. Koyan şifre belirler; ilk doğru giren 5 elmas alır. (Şifre ekranda görünür.) |
| Sahte TNT | TROL: pasta gibi görünür — kırınca ya da 'yiyince' patlar! En çok SENİ yaralar, yakındakiler de yara alabilir. Blok hasarı yok. |
| Yakınlık Mayını | Yaklaşan olursa patlar! Kurulunca 2 saniye içinde kaç. Blokları da yıkar. |
| Patlayıcı Kum | TUZAK: normal kum gibi görünür — kazan TNT gibi patlar! Blokları yıkar; yakındaki TNT'leri ve patlayıcı kumları da zincirleme patlatır. |
| Tükenmezlik Örsü | Elinde bir eşyayla dokun — o eşya TÜKENMEZ olur: yığın hep dolu kalır, alet ve zırh yıpranmaz, totem bitmez. Ok, blok, yiyecek... her eşyada çalışır. |

Lego tuğlaları 16 renkte gelir (Beyaz, Turuncu, Eflatun, Açık Mavi, Sarı, Fıstık Yeşili, Pembe, Gri, Açık Gri, Camgöbeği, Mor, Mavi, Kahverengi, Yeşil, Kırmızı, Siyah); Lego TNT ve Çizim Eşyası bunlardan yapı kurar.

## Eşyalar

| Eşya | Ne yapar |
|---|---|
| Süper TNT Rehberi | Sağ tık — paketteki her şeyin listesi açılır: ne yaptığı ve nasıl yapıldığı yazar. TNT'ler, eşyalar, bloklar ayrı ayrı. |
| Acılı Cips | Ye ve 20 sn Hız III kazan! |
| Sağlık İksiri | İç — canın 200 olur ve tamamen dolar! 10 dakika sürer, sonra normale döner. |
| Can Artırıcı | İç — canın 1044 olur ve SÜREKLİ dolu kalır. Süresi yok, hiç bitmez; çıkıp girsen de durur. Vazgeçersen Temizleyici TNT ya da Kalp TNT ile normale dönersin. |
| Blok Kılığı | Bu elindeyken bir blok KIR — o bloğa dönüşürsün. Blokken bir yere basılı tut, oraya blok gibi yerleşirsin. Gökyüzüne bakıp basılı tut, insana dönersin. Saklambaç için birebir! |
| İsim Değiştirme | Basılı tut — çıkan kutuya yeni ismini yaz, rengini seç. Diğer oyuncular tepende o ismi görür. En fazla 20 harf. Kutuyu boş bırakıp onaylarsan gerçek ismine dönersin. Dönüşmüşken isim zaten gizlidir; insana dönünce yeni ismin görünür. |
| Mega Gübre | Bir fidana sağ tıkla — gövdesi 100 blok, yapraklarıyla 113 blok yüksekliğinde DEV bir ağaç büyür! Tepesi 45 blok geniş. Gözünün önünde, aşağıdan yukarı büyür. Toprağa tıklarsan meşe olur. Gövdenin yolunda blok varsa büyümez. Yaprak ve bitki dışında bloğunu ezmez. |
| Ses Saldırısı | Sağ tıkla — Warden gibi ses dalgası fırlatır! 24 blok gider, duvarlardan geçer, önüne çıkan herkesi vurup savurur. |
| Ejderha Nefesi | Sağ tıkla — baktığın yere ejderhanın mor nefesini saçar! 5 blok yarıçapında bir bulut olur, 12 saniye kalır ve içindeki herkesin saniyede 1 kalbini götürür. Kendine de zarar verir — bulutun içine girme! |
| Yıldırım Büyüsü | Sağ tıkla — baktığın yere GERÇEK yıldırım çakar! Yakar ve öldürür. |
| Kara Delik | Sağ tıkla — yakındaki her şeyi çeker, kör eder ve hasar verir. |
| Enerji Kristali | Sağ tıkla — baktığın bedrock'u (kaya katmanını) kırar! |
| Lazer Kılıcı | Sağ tıkla — önündeki bloklarda 9 bloklık lazer açar! Lazerin içinde kalan canlıyı da yakar (15 kalp). Kırılan blok eşya düşmez, sandıklar içindekilerle yok olur. |
| Kanca | Sağ tıkla — baktığın yere doğru fırlarsın! |
| Dondurucu | Sağ tıkla — baktığın canlıyı dondurur! |
| Koku Bombası | Sağ tıkla — etrafa zehirli koku saçar! |
| Among Us Rapor | Sağ tıkla — baktığın canlıyı anında öldürür! Tek kullanımlık. |
| Hız Eşyası | Kullan ve 60 sn süper hız kazan! |
| Delici Aleti | TROL: sağ tıkla — önündeki her şeyi deler! Eşya düşmez. Sandıklar içindekilerle yok olur. |
| Lav Kristali | Elde tutarken ateş ve lav sana zarar vermez. |
| Kanlı Kılıç | Vurduğun canlıdan kırmızı damlalar sıçrar! |
| Kalp Baltası | Tek vuruşta mob öldürür; oyunculara ağır hasar! Hiç eskimez — hayatta kalma modunda bile kırılmaz. |
| Gökkuşağı Botları | Giy — adım attığın yerde renkli yün izi bırakırsın! |
| 1 Kuruş | 1 kuruşluk madeni para. |
| 200 TL | 200 TL'lik banknot. |
| Pembe Lego Parçası | Toplanacak pembe Lego parçası. Konulabilen tuğla ayrı bir bloktur. |
| Yeşil Lego Parçası | Toplanacak yeşil Lego parçası. Konulabilen tuğla ayrı bir bloktur. |
| End İncisi | Sağ tıkla — baktığın yere ışınlanırsın! |
| Nether İncisi | Sağ tıkla — baktığın yere ışınlanır, Ateş Çubuğu alırsın! |
| TNT Frizbi | Sağ tıkla — baktığın yerde artı şeklinde yıkım! Eşya düşmez, sandıklar içindekilerle yok olur. |
| Craft Baltası | Sağ tıkla — baktığın yeri işaretle, tekrar tıkla arası dolsun. |
| Kopyalama Çubuğu | İki köşeye sağ tıkla alanı kopyala, üçüncü tıkta baktığın bloğun üstüne yapıştır (en fazla 20.000 blok). Yeni alan seçmek için çömelip tıkla. Hedef blokların ve sandıkların üstüne yazar. |
| Takım Asası | Bir mob'a dokun ya da vur — takımına katılır. Takımdakiler birbirine ve sana yine vurur, ama can geri gelir (öldüren vuruş hariç). Lego Robot ve dört mutant ise takıma girince hiçbir oyuncuya saldırmaz, yalnız canavarlarla savaşır. |
| Dönüşüm Asası | Bir mob'a dokun — o mob olursun! Boşluğa sağ tık — tüm yaratıkların listesi açılır (insana dönmek de orada). Bazılarının özel gücü var: ÇÖMEL (sneak) dene. Dikkat: creeper gücü blok kırar, ghast ve blaze ateş çıkarır. |
| Küçültme Topu | Sağ tıkla — bir kademe küçülürsün! En küçükte minicik olursun. |
| Büyütme Topu | Sağ tıkla — bir kademe büyürsün! En büyükte dev olursun. |
| Normal Boyut Topu | Sağ tıkla — normal boyutuna dönersin. |
| Eşya Çalmaca | TROL: sağ tıkla — en yakın oyuncunun bir eşyasını çalar! |
| Kontrol Kumandası | Sağ tıkla — yerleştirdiğin tüm TNT'leri uzaktan ateşler! |
| Portal Silahı | Sağ tıkla — bir portal koy, tekrar tıkla ikincisini koy. Aralarında ışınlan! |
| TNT Kask | Giy — sana vurana TNT patlamasıyla karşılık verir! Saldıran yakınsa sen de yara alabilirsin. |
| TNT Göğüslük | Giy — sana vurana TNT patlamasıyla karşılık verir! Saldıran yakınsa sen de yara alabilirsin. |
| TNT Pantolon | Giy — sana vurana TNT patlamasıyla karşılık verir! Saldıran yakınsa sen de yara alabilirsin. |
| TNT Bot | Giy — sana vurana TNT patlamasıyla karşılık verir! Saldıran yakınsa sen de yara alabilirsin. |
| Ender Send Yumurtası | Sağ tıkla — DEV bir Ender Send çağırır! 300 can, çok güçlü. |
| Dev Zombi Yumurtası | Sağ tıkla — DEV bir zombi çağırır! 250 can, ağır yumruk. |
| Dev Creeper Yumurtası | Sağ tıkla — DEV bir creeper çağırır! Yaklaşınca kocaman patlar! Patlaması blokları yıkar. |
| Mutant Warden Yumurtası | Sağ tıkla — DEV bir Mutant Warden çağırır! 500 can, çok tehlikeli! |
| Lego Robot Yumurtası | Sağ tıkla — Lego Robot çağırır! DİKKAT: sana saldırır — gözünden 3 kalp mor lazer atar, 5,5 kalp yumruk vurur. Takım Asası ile takımına al: artık hiçbir oyuncuya saldırmaz, yalnız canavarlarla savaşır — hayvanlara ve köylülere dokunmaz! 200 can, üstte ejderha gibi can çubuğu, 4 blok zıplama, canı yarıya inince yenilenir. Dönüşüm Asası ile Lego Robot ol: çömelince mor lazer at, boş elle bloğa dokun al, boşluğa tıkla fırlat! |
| Mutant Zombi Yumurtası | Sağ tıkla — Mutant Zombi çağırır! DİKKAT: sana saldırır — 4,5 kalp vurur, yakınına gelince yere vurup şok dalgası yapar: 5 blok içindekilere 3 kalp ve geri savurma. Bloklara dokunmaz. 150 can, üstte can çubuğu. Takım Asası ile takımına al: artık hiçbir oyuncuya saldırmaz, yalnız canavarlarla savaşır — hayvanlara ve köylülere dokunmaz! Dönüşüm Asası ile Mutant Zombi ol: güç kazanırsın, çömelince yere vurursun (5 blok, 4 kalp). |
| Mutant Creeper Yumurtası | Sağ tıkla — Mutant Creeper çağırır! DİKKAT: sana saldırır — 2,5 kalp vurur, 12 bloğa kadar uzaktan üstüne zıplar, yere inince patlar: 4 blok içindekilere 4 kalp ve geri savurma. Patlaması blok kırmaz, ateş yakmaz; kendisi patlayıp ölmez. 120 can, üstte can çubuğu. Takım Asası ile takımına al: artık hiçbir oyuncuya saldırmaz, yalnız canavarlarla savaşır — hayvanlara ve köylülere dokunmaz! Dönüşüm Asası ile Mutant Creeper ol: yüksek zıplarsın; çömelince ileri sıçrar, yere inince patlarsın (5 blok, 5 kalp; blok kırmaz, sana zarar vermez). |
| Mutant İskelet Yumurtası | Sağ tıkla — Mutant İskelet çağırır! DİKKAT: sana saldırır — 2,5 kalp vurur, 24 bloktan ok yağmuru atar: her seferde 3 ok, her ok 1,5 kalp. Duvarın arkasına atmaz, oklar bloklara dokunmaz. 120 can, üstte can çubuğu. Takım Asası ile takımına al: artık hiçbir oyuncuya saldırmaz, yalnız canavarlarla savaşır — hayvanlara ve köylülere dokunmaz! Dönüşüm Asası ile Mutant İskelet ol: hızlı koşarsın; çömelince baktığın yere 5 okluk yağmur atarsın (ok başı 1,5 kalp). |
| Mutant Enderman Yumurtası | Sağ tıkla — Mutant Enderman çağırır! DİKKAT: sana saldırır — 4 kalp vurur, uzaklaşırsan yanına ışınlanır, 16 bloktan üstüne blok fırlatır: 2,5 kalp. Fırlattığı blok yere düşünce kaybolur; yerden blok sökmez, yapını bozmaz. 160 can, üstte can çubuğu. Takım Asası ile takımına al: artık hiçbir oyuncuya saldırmaz, yalnız canavarlarla savaşır — hayvanlara ve köylülere dokunmaz! Dönüşüm Asası ile Mutant Enderman ol: hızlısın; çömelince baktığın yere ışınlanırsın; boş elle bloğa dokun al, boşluğa tıkla fırlat! |
| Tutulan Blok | Lego Robot ya da Mutant Enderman kılığındayken boş elle bloğa dokununca eline gelir; boşluğa tıkla, baktığın yere fırlat! Yalnız Lego Robot ve Mutant Enderman fırlatır: insana dönünce blok eline geri gelir. Ana kaya ve sandık gibi blokları almaz. |
| Sarı Araba | Sağ tıkla — gerçekçi sarı Murat 131 (34 MRT 131) koyar! Dokunup içine bin, oturarak motor sesiyle hızlı sür (4 koltuk); zıplama tuşu korna çalar, mob'a çarpınca hasar verir. Çömelip vurunca araba eşya olarak geri düşer. |
| Kırmızı Araba | Sağ tıkla — gerçekçi kırmızı Murat 131 (34 MRT 131) koyar! Dokunup içine bin, oturarak motor sesiyle hızlı sür (4 koltuk); zıplama tuşu korna çalar, mob'a çarpınca hasar verir. Çömelip vurunca araba eşya olarak geri düşer. |
| Mavi Araba | Sağ tıkla — gerçekçi mavi Murat 131 (34 MRT 131) koyar! Dokunup içine bin, oturarak motor sesiyle hızlı sür (4 koltuk); zıplama tuşu korna çalar, mob'a çarpınca hasar verir. Çömelip vurunca araba eşya olarak geri düşer. |
| Beyaz Araba | Sağ tıkla — gerçekçi beyaz Murat 131 (34 MRT 131) koyar! Dokunup içine bin, oturarak motor sesiyle hızlı sür (4 koltuk); zıplama tuşu korna çalar, mob'a çarpınca hasar verir. Çömelip vurunca araba eşya olarak geri düşer. |
| Siyah Araba | Sağ tıkla — gerçekçi siyah Murat 131 (34 MRT 131) koyar! Dokunup içine bin, oturarak motor sesiyle hızlı sür (4 koltuk); zıplama tuşu korna çalar, mob'a çarpınca hasar verir. Çömelip vurunca araba eşya olarak geri düşer. |
| Yeşil Araba | Sağ tıkla — gerçekçi yeşil Murat 131 (34 MRT 131) koyar! Dokunup içine bin, oturarak motor sesiyle hızlı sür (4 koltuk); zıplama tuşu korna çalar, mob'a çarpınca hasar verir. Çömelip vurunca araba eşya olarak geri düşer. |
| Pembe Araba | Sağ tıkla — gerçekçi pembe Murat 131 (34 MRT 131) koyar! Dokunup içine bin, oturarak motor sesiyle hızlı sür (4 koltuk); zıplama tuşu korna çalar, mob'a çarpınca hasar verir. Çömelip vurunca araba eşya olarak geri düşer. |
| Mor Araba | Sağ tıkla — gerçekçi mor Murat 131 (34 MRT 131) koyar! Dokunup içine bin, oturarak motor sesiyle hızlı sür (4 koltuk); zıplama tuşu korna çalar, mob'a çarpınca hasar verir. Çömelip vurunca araba eşya olarak geri düşer. |
| Sahte Elmas Kılıç | TROL: Gerçek elmas kılıç gibi görünür ve öyle çalışır — ama bir canlıya vurduğun ya da bir blok kırdığın anda Tahta Kılıç'a dönüşür! |
| Sahte Elmas Kazma | TROL: Gerçek elmas kazma gibi görünür ve öyle çalışır — ama bir canlıya vurduğun ya da bir blok kırdığın anda Tahta Kazma'ya dönüşür! |
| Sahte Elmas Balta | TROL: Gerçek elmas balta gibi görünür ve öyle çalışır — ama bir canlıya vurduğun ya da bir blok kırdığın anda Tahta Balta'ya dönüşür! |
| Sahte Elmas Kürek | TROL: Gerçek elmas kürek gibi görünür ve öyle çalışır — ama bir canlıya vurduğun ya da bir blok kırdığın anda Tahta Kürek'e dönüşür! |
| Sahte Elmas Çapa | TROL: Gerçek elmas çapa gibi görünür ve öyle çalışır — ama bir canlıya vurduğun ya da bir blok kırdığın anda Tahta Çapa'ya dönüşür! |
| Ender Çakmağı | Baktığın bloğun üstüne mavi Ender Ateşi yakar. Ateşe giren oyuncu ışınlanır: çoğunlukla başka bir Ender Ateşi'ne, bazen Nether'daki bir ruh ateşine, çok seyrek Nether'daki turuncu ateşe. Nether ateşleri yakar! Gidecek yer yoksa olduğun yerde kalırsın. 64 kullanım. |
| Altın Flint | Baktığın bloğu altın bloğuna çevirir ve üstüne Altın Ateş yakar. Ateş sönmez, su söndürmez, yayılmaz; içine giren oyuncu yanar. Yumrukla kırılır. Bedrock ve sandık gibi bloklar altına dönmez. 64 kullanım; örste Tamir büyüsü basılabilir. |

## Canavarlar

| Canavar | Can | Hasar |
|---|---|---|
| Ender Send | 300 | 15 |
| Dev Zombi | 250 | 12 |
| Dev Creeper | 180 | 8 |
| Mutant Warden | 500 | 22 |
| Lego Robot | 200 | 11 |
| Mutant Zombi | 150 | 9 |
| Mutant Creeper | 120 | 5 |
| Mutant İskelet | 120 | 5 |
| Mutant Enderman | 160 | 8 |

## Kılıklar

Dönüşüm Asası ile girilen kılıklar; her biri o canlının hareketini ve gücünü verir.

| Grup | Kılıklar |
|---|---|
| Hayvanlar | Demir Golem, Kurt, Domuz, İnek, Tavuk, Allay, Adımlayıcı, Armadillo, Arı, At, Bakır Golem, Deve, Eşek, Gezgin Tüccar, Kardan Adam, Katır, Kedi, Keçi, Koklayıcı, Koyun, Kurbağa, Kutup Ayısı, Köylü, Lama, Mantar İnek, Ocelot, Panda, Papağan, Tavşan, Tilki, Tüccar Laması, Yarasa |
| Su | Axolotl, Balon Balığı, Işıklı Mürekkep Balığı, Kaplumbağa, Morina Balığı, Muhafız, Mürekkep Balığı, Somon, Tropikal Balık, Yaşlı Muhafız, Yunus, İribaş |
| Canavarlar | Creeper, Zombi, İskelet, Enderman, Örümcek, Piglin, Wither İskeleti, Ghast, Slime, Bataklık İskeleti, Blaze, Boğulmuş, Buz İskeleti, Cadı, Endermit, Esinti, Evoker, Gümüş Balığı, Gıcırdak, Hayalet Kuş, Hoglin, Magma Küpü, Mağara Örümceği, Piglin Kabadayı, Ravager, Shulker, Vex, Vindicator, Yağmacı, Zoglin, Zombi At, Zombi Köylü, Zombi Piglin, Çöl Zombisi, İskelet At |
| Devler | Ender Ejderha, Mutlu Ghast, Warden, Wither |
| Süper TNT | Dev Creeper, Dev Zombi, Mutant Warden, Ender Send, Lego Robot, Mutant Zombi, Mutant Creeper, Mutant İskelet, Mutant Enderman |
| Bloklar | Taş, Kaldırım Taşı, Toprak, Çim, Kum, Çakıl, Meşe Tahtası, Meşe Kütüğü, Yaprak, Cam, Tuğla, Obsidyen, Elmas Bloku, Altın Bloku, Demir Bloku, Zümrüt Bloku, Lapis Bloku, Kömür Bloku, Redstone Bloku, Ametist, Netherrack, Buz, Kar, Balkabağı, Kabak Feneri, Karpuz, Kitaplık, Çalışma Tezgahı, Fırın, TNT, Saman Balyası, Sünger, Kil, Kuvars Bloku, Sakız Bloku, Bal Bloku, Mercan, Sculk, Kaya Katmanı, Beyaz Yün, Kırmızı Yün, Mavi Yün, Sarı Yün, Yeşil Yün, Zeynep TNT, Elmas TNT, Kalp TNT, Nükleer TNT |
