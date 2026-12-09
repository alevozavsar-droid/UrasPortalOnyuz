// ============================================================
// FİNANSAL MİZAN RAPORU · İŞLEMLER (7 Ara 2026) — /Rapor28 (ekran: Views/Rapor28/Index.cshtml, wwwroot/js/mizan-islem.js; uçlar: Controllers/MizanIslemController.cs)
// Kullanıcı isteği: "büyütece tıkladığımda bu detay açılıyor, buradan yevmiye no'ya tıkladığımızda detay görebilmeliyiz, muavin detayında arama yapabilmeliyiz, Excel'e aktar olmalı,
//   yapay zeka ile kontrol çalıştıralım, mükerrerlik veya belirsizlik varsa rahatlıkla tespit edilebilmeli. Ay sonunda muhasebe düzenli olarak mizan bakiyelerini onaylamalı.
//   Ay sonunda muhasebe tüm mizan kayıtlarını tedarikçi, müşteri ve gerekli departmanlara kolaylıkla mutabakat gönderebilsin, tahsilatta yaptığımız tarzda; mizana sekme ekleyebiliriz.
//   Bazen carilerde hem tedarikçi hem müşteri olabiliyor, bağlı cariler gibi sekme olsun, kolaylıkla kontrol ve eşleşme yapılabilsin.
//   Mutabakatları muhasebe yapsın ama mutlaka ilgili kişinin takibinde, mailinde olsun."
//
// (1) MUAVİN: hesabın fiş satırları. Cari alt hesaplarında (120.01.xxx · 320.01.xxx) muhasebe hesap ekstresi (EkstreKarsilastirmaOrnek.HesapSatirlari — Tahsilat › Muhasebe Uyumu ile aynı kaynak);
//     diğer hesaplarda SAP bağlı olmadığı için satırlar TÜRETİLİR (hesap kodundan deterministik; borç / alacak toplamı mizan satırına eşittir). Üst hesapta alt hesapların satırları birleşir.
// (2) YEVMİYE FİŞİ: muavin satırı + karşı hesap satırları (fatura: matrah + KDV), başlık, kullanıcı tanımlı alanlar (İşlem Tipi), değişiklik günlüğü. Karşı hesaplar türetilir.
// (3) KONTROL: KURAL TABANLI (bu kopyada yapay zeka bağlantısı yok — Uretilen/Services/YapayZekaIstemcisi boş gövdeli). Mükerrer (aynı belge birden fazla fişte; aynı gün · tutar · karşı taraf),
//     belirsiz (açıklama / işlem tipi / belge no eksik, iptal edilmiş fiş, cari ekstresinde karşılığı yok, kur farkı) ve ters bakiye.
// (4) AY SONU ONAYI: şirket × dönem × kebir hesap; onay anındaki borç / alacak saklanır, bakiye sonradan değişirse "Onaydan Sonra Değişti"; düzeltme isteği ilgili kişiye atanır; geçmiş tutulur.
// (5) MUTABAKAT: müşteri · tedarikçi (Cari Mutabakat carileri; mizan = muhasebe hesabı bakiyesi, yanında cari bakiyesi ve fark) ve departman (kebir hesap → departman; eşleme benim varsayımım).
//     Tahsilat kalıbı: GERÇEK POSTA GÖNDERİLMEZ; kayıt + mailto bağlantısı (Kime: cari yetkilisi, Bilgi: ilgili kişi = satış temsilcisi / satın alma sorumlusu). Cari gönderimi Cari Mutabakat'a da yazılır.
// (6) BAĞLI CARİLER: Cari Master'daki Çift Rol + Eş Cari Kodu çiftleri (müşteri 120 ↔ tedarikçi 320): alacak, borç, net, mahsup edilebilir tutar, kontrol kaydı; bağlı olmayan kartları eşleştirme.
// Saklama: App_Data/mizan-islem.json (PersonelMaliyetKalici.Dizin altında; PM_KALICI_DIZIN ile değiştirilebilir). Dizin yoksa kayıtlar yalnız bellekte durur.
// ============================================================
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text.Encodings.Web;
using System.Text.Json;
using WebApplication3.Models;

namespace WebApplication3.Data
{
    /// <summary>Muavin satırı (bir fişin bu hesaba düşen satırı).</summary>
    public class MzSatir
    {
        public string YevNo, HesapKodu, HesapAdi, Tur, Ref, Aciklama, CekNo, Kimden, IslemTipi, Pb, KarsiKod, KarsiAd, CariKodu, Kullanici;
        public DateTime Tarih; public DateTime? Vade; public bool Iptal; public decimal Borc, Alacak, BorcD, AlacakD;
        /// <summary>Kayıt kaynağı: fişi üreten modül; modül izi taşımayan fiş "Manuel Yevmiye" (MizanIslem.KaynakBul).</summary>
        public string Kaynak => MizanIslem.KaynakBul(Tur);
    }
    /// <summary>Kontrol bulgusu.</summary>
    public class MzBulgu { public string Tur, Kural, HesapKodu, HesapAdi; public decimal Tutar; public List<MzSatir> Satirlar = new List<MzSatir>(); }
    /// <summary>Manuel kayıt kontrolü sonucu (bir manuel yevmiye satırı): Sebep = neden elle atılmış; Sonuc = Doğru | Yanlış | İncelenmeli; Ilgili = düzelttiği ya da mükerrer olabileceği fişin yevmiye no'su.</summary>
    public class MzManuel { public string HesapKodu, YevNo, Sebep, Sonuc, Oneri, Karsi, Ilgili; public List<string> Gerekce = new List<string>(); }
    public class MzLog { public DateTime Zaman { get; set; } public string Kullanici { get; set; } public string Islem { get; set; } public string Aciklama { get; set; } = ""; }
    /// <summary>Ay sonu mizan bakiye onayı: şirket × dönem × kebir hesap.</summary>
    public class MzOnay
    {
        public int Id { get; set; } public string Sirket { get; set; } public string Donem { get; set; } public string HesapKodu { get; set; } public string HesapAdi { get; set; }
        /// <summary>Onay anındaki mizan tutarları; şimdiki tutar farklıysa "Onaydan Sonra Değişti".</summary>
        public decimal Borc { get; set; } public decimal Alacak { get; set; }
        /// <summary>Onay Bekliyor | Departman Onayında | Muhasebe Onayında | Onaylandı | Düzeltme Bekliyor</summary>
        public string Durum { get; set; } = "Onay Bekliyor";
        public string Atanan { get; set; } = ""; public string Not { get; set; } = ""; public string Kullanici { get; set; } = ""; public DateTime Zaman { get; set; }
        /// <summary>7 Ara 2026 onay akışı (kullanıcı: "ilgili sorumlulara onaya gönderilebilsin, durum süreç akışı dinamik olsun"): muhasebe onayından ÖNCE sırayla onaylayacak departmanlar (kişi isteğe bağlı);
        /// departman adımları bitince Muhasebe Onayında (muhasebe Onayla ile kapatır); bir adım iade ederse Düzeltme Bekliyor (gönderene döner). Borc / Alacak gönderim anındaki tutardır. AdimZamani: sıradaki adımın beklemeye başladığı an.</summary>
        public List<MzAdim> Adimlar { get; set; } = new List<MzAdim>(); public string Gonderen { get; set; } = ""; public DateTime? GonderimZamani { get; set; } public DateTime? AdimZamani { get; set; }
        /// <summary>8 Ara 2026 ayrıntılı gönderim (kullanıcı: "Departman Onayına Gönder ekranı Toplu Mutabakat Gönderim ekranındaki gibi detaylı olsun; talep türü, gönderilecek belgeler, açıklama, öncelik ve tamamlanma tarihi seçilebilsin"):
        /// Görev Merkezi görevine aynen taşınır. Belgeler: MizanIslem.OnayBelgeler içinden; Termin boşsa önceliğin varsayılanı.</summary>
        public string TalepTur { get; set; } = ""; public string Oncelik { get; set; } = ""; public DateTime? Termin { get; set; } public List<string> Belgeler { get; set; } = new List<string>();
        public List<MzLog> Gecmis { get; set; } = new List<MzLog>();
    }
    /// <summary>Departman Onayına Gönder penceresindeki talep ayarları.</summary>
    public class MzOnayTalep { public string Tur { get; set; } public string Oncelik { get; set; } public string Termin { get; set; } public List<string> Belgeler { get; set; } }
    /// <summary>Onay akışı adımı. Durum: Bekliyor | Onaylandı | İade Edildi. Islemci: işlemi yapan kullanıcı (Kisi'den farklıysa "adına").</summary>
    public class MzAdim { public string Departman { get; set; } = ""; public string Kisi { get; set; } = ""; public string Durum { get; set; } = "Bekliyor"; public DateTime? Zaman { get; set; } public string Islemci { get; set; } = ""; public string Not { get; set; } = ""; }
    /// <summary>Hesabın son kullanılan onay akışı (şirket × kebir hesap); sonraki gönderimde öneri olarak gelir.</summary>
    public class MzAkis { public string Sirket { get; set; } public string HesapKodu { get; set; } public List<MzAkisAdim> Adimlar { get; set; } = new List<MzAkisAdim>(); }
    public class MzAkisAdim { public string Departman { get; set; } = ""; public string Kisi { get; set; } = ""; }
    public class MzAkisIstek { public string Kod { get; set; } public List<MzAkisAdim> Adimlar { get; set; } }
    /// <summary>Mizan mutabakat gönderimi (müşteri · tedarikçi · departman).</summary>
    public class MzMutabakat
    {
        public int Id { get; set; } public string Sirket { get; set; } public string Donem { get; set; } public string Kod { get; set; } public string Ad { get; set; } public string Tip { get; set; } public string HesapKodu { get; set; } = "";
        public decimal Bakiye { get; set; } public string Kime { get; set; } = ""; public string KimeEposta { get; set; } = ""; public string Ilgili { get; set; } = ""; public string IlgiliEposta { get; set; } = "";
        public string Konu { get; set; } = ""; public string Metin { get; set; } = "";
        /// <summary>Hazırlandı | Gönderildi | Mutabık | Mutabık Değil | Gönderilemedi</summary>
        public string Durum { get; set; } = "Hazırlandı";
        public string Not { get; set; } = ""; public string Gonderen { get; set; } = ""; public DateTime Zaman { get; set; } public DateTime? GonderimZamani { get; set; } public DateTime? YanitZamani { get; set; }
        public string BelgeNo { get; set; } = ""; public int Tekrar { get; set; }
        /// <summary>7 Ara 2026 ayrıntılı gönderim: kanal ("E-posta", "WhatsApp", "E-posta + WhatsApp"), ekler, dönem aralığı, bildirilen bakiyenin türü (T / R / X), alıcının cebi.</summary>
        public string Kanal { get; set; } = ""; public string Belgeler { get; set; } = ""; public string Aralik { get; set; } = ""; public string BakiyeTip { get; set; } = "T"; public string KimeCep { get; set; } = "";
        /// <summary>8 Ara 2026 karşı taraf yanıtı (kullanıcı: "bildirimlerde Mutabıkız / Mutabık Değiliz seçilebilir ikonlar bulunmalı, verilen yanıtlar otomatik olarak ilgili cari ve aya işlenmeli;
        /// açıklamalar ayrı bir not alanında, mutabık olunmaması durumunda karşı tarafın bildirdiği bakiye ve bakiye farkı da gösterilmeli"): YanitJeton = mesajdaki yanıt bağlantısının anahtarı (portal girişi istemez);
        /// KarsiBakiye bizim yönümüzle saklanır (+ = cari borçlu); YanitKaynak: "Bağlantı" (karşı taraf kendisi yanıtladı) | "Elle" (muhasebe işledi). HesapAd / SirketAd / BakiyeTarihi: yanıt sayfasında gösterilen gönderim anı bilgileri.</summary>
        public string YanitJeton { get; set; } = ""; public string YanitAciklama { get; set; } = ""; public decimal? KarsiBakiye { get; set; } public string YanitKisi { get; set; } = ""; public string YanitKaynak { get; set; } = "";
        public string HesapAd { get; set; } = ""; public string SirketAd { get; set; } = ""; public DateTime? BakiyeTarihi { get; set; }
        public List<MzLog> Gecmis { get; set; } = new List<MzLog>();
    }
    /// <summary>Karşı tarafın yanıt sayfası (portal girişi olmadan, yalnız bağlantıdaki anahtarla açılır): gönderimde bildirilen bakiye ve verilmişse yanıt.</summary>
    public class MzYanitSayfa
    {
        public string Jeton, Sirket, Hesap, Tarih, BakiyeTuru, Kime, Durum, YanitZamani, YanitAciklama, YanitKisi, Secim, Hata; public decimal Bakiye; public decimal? KarsiBakiye; public bool Yanitli, Degistir, Tamam;
    }
    /// <summary>Bağlı cari (müşteri ↔ tedarikçi) kontrol kaydı.</summary>
    public class MzBagli
    {
        public int Id { get; set; } public string Sirket { get; set; } public string Donem { get; set; } public string MusteriKodu { get; set; } public string TedarikciKodu { get; set; }
        public decimal Alacak { get; set; } public decimal Borc { get; set; } public string Not { get; set; } = ""; public string Kullanici { get; set; } = ""; public DateTime Zaman { get; set; }
    }
    public class MzMutIstek { public string Kod { get; set; } public string Kime { get; set; } }
    /// <summary>Toplu mutabakat gönderim ayarları (Tahsilat › Toplu Müşteri İletişimi düzeni): kanal, ekler, dönem, bildirilecek bakiye türü, ek not, mesaj, alıcılar.</summary>
    public class MzGonderim
    {
        /// <summary>aylik | son3 | son6 | yillik | ozel | guncel</summary>
        public string DonemTur { get; set; } = "aylik"; public string Bas { get; set; } public string Bit { get; set; }
        /// <summary>T (Toplam R + X) | R | X</summary>
        public string BakiyeTip { get; set; } = "T";
        public List<string> Belgeler { get; set; } = new List<string>(); public List<string> Kanallar { get; set; } = new List<string>();
        /// <summary>7 Ara 2026: işlem tipi ayrı seçilir (R · X; boş = eski BakiyeTip); BelgeDuzeni: ortak (R + X tek belgede) | ayri (R ve X için ayrı belge).</summary>
        public List<string> IslemTipleri { get; set; } = new List<string>(); public string BelgeDuzeni { get; set; } = "ortak";
        public string Mesaj { get; set; } public string EkNot { get; set; } public string EkIlgili { get; set; } public List<MzMutIstek> Kalemler { get; set; } = new List<MzMutIstek>();
    }

    public static class MizanIslem
    {
        static readonly object Kilit = new object();
        static readonly CultureInfo Tr = new CultureInfo("tr-TR");
        class Depo_ { public List<MzOnay> Onaylar { get; set; } = new List<MzOnay>(); public List<MzMutabakat> Mutabakatlar { get; set; } = new List<MzMutabakat>(); public List<MzBagli> Bagli { get; set; } = new List<MzBagli>(); public List<MzAkis> Akislar { get; set; } = new List<MzAkis>(); }
        static Depo_ _d;
        static readonly JsonSerializerOptions Secenek = new JsonSerializerOptions { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping, PropertyNameCaseInsensitive = true, WriteIndented = true };
        static string Dosya => string.IsNullOrEmpty(PersonelMaliyetKalici.Dizin) ? null : Path.Combine(PersonelMaliyetKalici.Dizin, "App_Data", "mizan-islem.json");
        static Depo_ Yukle()
        {
            if (_d != null) return _d; _d = new Depo_();
            try { var f = Dosya; if (f != null && File.Exists(f)) _d = JsonSerializer.Deserialize<Depo_>(File.ReadAllText(f), Secenek) ?? new Depo_(); }
            catch (Exception ex) { Console.WriteLine("[Mizan İşlem] kayıt okunamadı: " + ex.Message); }
            return _d;
        }
        static void Kaydet()
        {
            var f = Dosya; if (f == null) return;
            try { Directory.CreateDirectory(Path.GetDirectoryName(f)); File.WriteAllText(f, JsonSerializer.Serialize(_d, Secenek)); }
            catch (Exception ex) { Console.WriteLine("[Mizan İşlem] kayıt yazılamadı: " + ex.Message); }
        }
        static int Seed(string s) => (s ?? "").Aggregate(17, (a, ch) => unchecked(a * 31 + ch)) & 0x7fffffff;
        static string Z(DateTime t) => t.ToString("yyyy-MM-dd HH:mm");
        static object LogDto(MzLog g) => new { zaman = Z(g.Zaman), kullanici = g.Kullanici, islem = g.Islem, aciklama = g.Aciklama };
        static string Para(decimal v) => v.ToString("N2", Tr);

        // ---------------- dönem ----------------
        public static bool DonemGecerli(string d) => !string.IsNullOrEmpty(d) && DateTime.TryParseExact(d + "-01", "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var t) && t <= DateTime.Today;
        static DateTime DonemBas(string d) => DateTime.ParseExact(d + "-01", "yyyy-MM-dd", CultureInfo.InvariantCulture);
        public static DateTime DonemSonu(string d) => DonemBas(d).AddMonths(1).AddDays(-1);
        public static string DonemAd(string d) => DonemBas(d).ToString("MMMM yyyy", Tr);
        /// <summary>Son kapanan ay.</summary>
        public static string VarsayilanDonem() => DateTime.Today.AddMonths(-1).ToString("yyyy-MM");
        public static List<object> Donemler() => Enumerable.Range(0, 12).Select(i => DateTime.Today.AddMonths(-i).ToString("yyyy-MM")).Select(d => (object)new { donem = d, ad = DonemAd(d) }).ToList();

        // ---------------- bağlam: bir istek boyunca mizan, cariler ve hesap satırları bir kez hesaplanır ----------------
        public class Baglam
        {
            public List<HesapOzeti> Mizan; public List<HesapOzetiDovizli> Dovizli; public List<MtCari> Cariler;
            public Dictionary<string, List<MtCari>> HesapCari = new Dictionary<string, List<MtCari>>();
            public Dictionary<string, (decimal B, decimal A)> CariHesap = new Dictionary<string, (decimal, decimal)>();
            public Dictionary<string, List<MzSatir>> Satir = new Dictionary<string, List<MzSatir>>();
            public Dictionary<string, string> Eposta;
        }
        public static Baglam Ac()
        {
            var m = OrnekVeri.Mizan(); var b = new Baglam { Mizan = m.HesapHareketleri, Dovizli = m.DovizliHesapHareketleri ?? new List<HesapOzetiDovizli>() };
            lock (MutabakatOrnek.Kilit) b.Cariler = MutabakatOrnek.Cariler.Where(c => c.Kart != null && (c.Kart.KartTipi == "Müşteri" || c.Kart.KartTipi == "Tedarikçi")).ToList();
            foreach (var c in b.Cariler)
            {
                if (EkstreKarsilastirmaOrnek.HesapTanimsiz(c.CariKodu)) continue; string kod = EkstreKarsilastirmaOrnek.HesapKodu(c.Kart);
                if (!b.HesapCari.TryGetValue(kod, out var l)) b.HesapCari[kod] = l = new List<MtCari>(); l.Add(c);
            }
            return b;
        }
        /// <summary>Carinin muhasebe hesabındaki borç / alacak toplamı (mizan tarafı).</summary>
        static (decimal B, decimal A) CariHesap(Baglam b, MtCari c)
        {
            if (b.CariHesap.TryGetValue(c.CariKodu, out var v)) return v;
            v = EkstreKarsilastirmaOrnek.HesapTanimsiz(c.CariKodu) ? (0m, 0m) : OrnekVeri.MusteriHesapToplami(c); b.CariHesap[c.CariKodu] = v; return v;
        }
        static string Eposta(Baglam b, string ad)
        {
            if (b.Eposta == null)
            {
                b.Eposta = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
                try { foreach (var p in IkPersonelMaster.Aktifler()) if (!string.IsNullOrWhiteSpace(p.AdSoyad) && !string.IsNullOrWhiteSpace(p.Eposta)) b.Eposta[p.AdSoyad.Trim()] = p.Eposta.Trim(); }
                catch (Exception ex) { Console.WriteLine("[Mizan İşlem] personel listesi okunamadı: " + ex.Message); }
            }
            return b.Eposta.TryGetValue((ad ?? "").Trim(), out var e) ? e : "";
        }

        // ---------------- (1) muavin ----------------
        class Yaprak { public string Kod, Ad, Pb; public decimal B, A, BD, AD; public int Sira; }
        static List<Yaprak> Yapraklar(Baglam b)
        {
            var l = b.Mizan.Where(h => h.DistinctBy >= 4).Select(h => new Yaprak { Kod = h.HesapKodu, Ad = h.HesapAdi, Pb = "TL", B = h.ToplamBorc, A = h.ToplamAlacak }).ToList();
            l.AddRange(b.Dovizli.Select(h => new Yaprak { Kod = h.HesapKodu, Ad = h.HesapAdi, Pb = h.DovizCinsi, B = (decimal)h.TLBorc, A = (decimal)h.TLAlacak, BD = (decimal)h.DovizBorc, AD = (decimal)h.DovizAlacak }));
            for (int i = 0; i < l.Count; i++) l[i].Sira = i; return l;
        }
        static bool Altinda(string kod, string ust) => kod == ust || kod.StartsWith(ust + ".") || (ust.Length == 1 && kod.StartsWith(ust));
        /// <summary>Hesabın (üst hesapsa alt hesaplarının) muavin satırları. Dövizli hesaplar yalnız kendi koduyla istenince gelir (TL mizanın üst satırlarına katılmaz).</summary>
        public static List<MzSatir> Satirlar(Baglam b, string hesapKodu)
        {
            hesapKodu = (hesapKodu ?? "").Trim(); if (hesapKodu == "") return new List<MzSatir>();
            return Yapraklar(b).Where(y => y.Pb == "TL" ? Altinda(y.Kod, hesapKodu) : y.Kod == hesapKodu).SelectMany(y => YaprakSatir(b, y)).OrderBy(x => x.Tarih).ThenBy(x => x.YevNo).ToList();
        }
        public static List<MzSatir> Tum(Baglam b) => Yapraklar(b).Where(y => y.Pb == "TL").SelectMany(y => YaprakSatir(b, y)).OrderBy(x => x.HesapKodu).ThenBy(x => x.Tarih).ThenBy(x => x.YevNo).ToList();
        static List<MzSatir> YaprakSatir(Baglam b, Yaprak y)
        {
            if (b.Satir.TryGetValue(y.Kod, out var l)) return l;
            l = b.HesapCari.ContainsKey(y.Kod) ? CariSatir(b, y.Kod) : Uret(y); b.Satir[y.Kod] = l; return l;
        }
        static readonly Lazy<List<string>> Muhasebeciler = new Lazy<List<string>>(() => OrnekVeri.Kullanicilar.Where(k => k.Yetki == "MUH").Select(k => k.Ad).ToList());
        static string Muhasebeci(int z) => Muhasebeciler.Value.Count == 0 ? "Muhasebe" : Muhasebeciler.Value[z % Muhasebeciler.Value.Count];
        static (string Kod, string Ad) CariKarsi(string tip, bool ted, bool borc)
        {
            switch (tip)
            {
                case "Fatura": case "İade Faturası": return ted ? ("153.01.001", "Boya ve Kimyasallar") : ("600.01.001", "Boya Satışları");
                case "Tahsilat": case "Ödeme": return ("102.01.001", "Garanti BBVA 6300-1234");
                case "Çek": return ted ? ("103.01.001", "Verilen Çekler") : ("101.01.001", "Alınan Çekler");
                case "Senet": return ted ? ("321.01.001", "Borç Senetleri") : ("121.01.001", "Alacak Senetleri");
                case "Kur Farkı": return borc ? ("646.01.001", "Kambiyo Kârları") : ("656.01.001", "Kambiyo Zararları");
                case "Virman": return ("102.01.002", "İş Bankası 1001-5678");
                default: return ted ? ("120.01", "Yurt İçi Alıcılar · Mahsup") : ("320.01", "Yurt İçi Satıcılar · Mahsup");
            }
        }
        /// <summary>Cari alt hesabı: muhasebe hesap ekstresi satırları (mizan satırının toplamı bunlardan gelir).</summary>
        static List<MzSatir> CariSatir(Baglam b, string kod)
        {
            var l = new List<MzSatir>();
            foreach (var c in b.HesapCari[kod])
            {
                List<MtHareket> h; lock (MutabakatOrnek.Kilit) h = c.Hareketler.ToList(); if (h.Count == 0) continue;
                var cari = EkstreKarsilastirmaOrnek.CariSatirlari(c, h.Min(x => x.Tarih), DateTime.Today.AddYears(5)); var hesap = EkstreKarsilastirmaOrnek.HesapSatirlari(c, cari); bool ted = c.Kart.KartTipi == "Tedarikçi";
                foreach (var s in hesap)
                {
                    var hr = h.FirstOrDefault(x => x.BelgeNo == s.Belge); bool cek = s.Tip == "Çek" || s.Tip == "Senet"; var (kk, ka) = CariKarsi(s.Tip, ted, s.Borc > 0); bool tl = string.IsNullOrEmpty(s.Pb) || s.Pb == "TL" || s.Pb == "TRY";
                    l.Add(new MzSatir { YevNo = s.Fis, HesapKodu = kod, HesapAdi = c.Kart.KisaAd, Tarih = s.Tarih, Tur = s.Tip, Ref = s.Belge ?? "", Aciklama = s.Aciklama ?? "", CekNo = cek ? s.Belge : "", Vade = hr?.Vade, Kimden = c.Kart.KisaAd, IslemTipi = s.IslemTipi ?? "", Borc = s.Borc, Alacak = s.Alacak, Pb = tl ? "TL" : s.Pb, BorcD = tl ? 0 : s.BorcD, AlacakD = tl ? 0 : s.AlacakD, KarsiKod = kk, KarsiAd = ka, CariKodu = c.CariKodu, Kullanici = Muhasebeci(Seed(s.Fis)) });
                }
            }
            return l;
        }
        static (string BTur, string BAc, string BKim, string BKod, string BAd, string ATur, string AAc, string AKim, string AKod, string AAd) Sablon(string k3)
        {
            switch (k3)
            {
                case "100": return ("Tahsilat", "Kasa Tahsilatı", "M", "120.01", "Yurt İçi Alıcılar", "Ödeme", "Kasa Ödemesi", "T", "320.01", "Yurt İçi Satıcılar");
                case "102": return ("Tahsilat", "Gelen Havale", "M", "120.01", "Yurt İçi Alıcılar", "Ödeme", "Giden Havale · EFT", "T", "320.01", "Yurt İçi Satıcılar");
                case "153": return ("Alış Faturası", "Mal Alış Faturası", "T", "320.01", "Yurt İçi Satıcılar", "Maliyet", "Satılan Malın Maliyeti", "", "621.01.001", "Satılan Ticari Mallar Maliyeti");
                case "191": return ("Alış Faturası", "Alış Faturası KDV", "T", "320.01", "Yurt İçi Satıcılar", "Mahsup", "KDV Mahsubu", "", "391.01.001", "%20 KDV");
                case "391": return ("Mahsup", "KDV Mahsubu", "", "191.01.001", "%20 KDV", "Satış Faturası", "Satış Faturası KDV", "M", "120.01", "Yurt İçi Alıcılar");
                case "600": return ("İade Faturası", "Satış İadesi", "M", "120.01", "Yurt İçi Alıcılar", "Satış Faturası", "Satış Faturası", "M", "120.01", "Yurt İçi Alıcılar");
                case "770": return ("Tahakkuk", "Ücret Tahakkuku", "", "335.01.001", "Personele Borçlar", "Yansıtma", "Gider Yansıtma", "", "771.01.001", "Genel Yönetim Giderleri Yansıtma");
                default: return ("Yevmiye", "Mahsup Fişi", "", "900.01.001", "Mahsup Hesabı", "Yevmiye", "Mahsup Fişi", "", "900.01.001", "Mahsup Hesabı");
            }
        }
        // ---- 8 Ara 2026 (kullanıcı: "mizan raporunda manuel atılmış kayıtları nasıl anlayacağım; ibraz veya tahsilat modülünden giriş / çıkış olmalı, düzeltme yevmiye kaydı atılmış — bunu filtreleyebilmeliyim")
        // Kayıt kaynağı = fişi üreten modül. Modül izi taşımayan fiş (yevmiye · mahsup · düzeltme fişi) "Manuel Yevmiye"dir. SAP bağlı olmadığından fiş türünden türetilir;
        // SAP'de karşılığı yevmiye başlığındaki işlem türüdür (elle girilen yevmiye kaydı ayrı türdür) — bağlanınca oradan okunur.
        public const string ManuelKaynak = "Manuel Yevmiye";
        public static string KaynakBul(string tur)
        {
            string t = (tur ?? "").Trim();
            if (t.Contains("Fatura")) return "Fatura"; if (t == "Tahsilat" || t.Contains("Havale") || t.Contains("EFT") || t == "Nakit") return "Tahsilat Modülü"; if (t.Contains("Ödeme")) return "Ödeme Modülü";
            if (t.Contains("Çek") || t.Contains("Senet")) return "Çek / Senet · İbraz"; if (t == "Kur Farkı") return "Kur Farkı (Otomatik)";
            if (t == "Tahakkuk") return "Bordro Tahakkuku"; if (t == "Maliyet") return "Stok / Maliyet"; if (t == "Yansıtma") return "Gider Yansıtma";
            return ManuelKaynak;
        }
        /// <summary>Hareketi modülden gelmesi gereken hesaplar (kasa · çek · banka · alıcı · satıcı) ve beklenen kaynak; öbür hesaplarda null (manuel yevmiye olağandır: KDV mahsubu, dönem sonu …).</summary>
        static string ModulBeklenen(string kod)
        {
            string k3 = (kod ?? "").Length >= 3 ? kod.Substring(0, 3) : (kod ?? "");
            return k3 == "100" || k3 == "102" ? "Tahsilat / Ödeme Modülü" : k3 == "101" || k3 == "103" ? "Çek İbraz / Tahsilat Modülü" : k3 == "120" || k3 == "121" ? "Tahsilat Modülü / Fatura" : k3 == "320" || k3 == "321" ? "Ödeme Modülü / Fatura" : null;
        }
        static string Onek(string tur) => tur == "Tahsilat" ? "THS" : tur == "Ödeme" ? "ODM" : tur == "Alış Faturası" ? "AFT" : tur == "Satış Faturası" ? "SFT" : tur == "İade Faturası" ? "IAD" : tur == "Mahsup" ? "MHS" : tur == "Tahakkuk" ? "TAH" : tur == "Maliyet" ? "MLY" : tur == "Yansıtma" ? "YNS" : "YEV";
        static List<decimal> Bol(decimal toplam, int n, Random rnd)
        {
            var w = Enumerable.Range(0, n).Select(_ => rnd.Next(2, 11)).ToList(); var l = new List<decimal>(); if (toplam <= 0) return l; int ws = w.Sum(); decimal kalan = toplam;
            for (int i = 0; i < n - 1; i++) { var p = Math.Round(toplam * w[i] / ws, 2); l.Add(p); kalan -= p; }
            l.Add(kalan); return l;
        }
        /// <summary>Cari olmayan hesap: SAP bağlı olmadığından satırlar hesap kodundan deterministik türetilir (toplam = mizan satırı). Kontrolün bulabileceği birkaç kusur da tohumlanır (mükerrer, eksik açıklama, iptal).</summary>
        static List<MzSatir> Uret(Yaprak y)
        {
            int z = Seed("mz" + y.Kod); var rnd = new Random(z); var l = new List<MzSatir>(); string k3 = y.Kod.Length >= 3 ? y.Kod.Substring(0, 3) : y.Kod; var s = Sablon(k3);
            var mus = CariKartOrnek.Kartlar.Where(k => k.KartTipi == "Müşteri").Select(k => k.KisaAd).ToList(); var ted = CariKartOrnek.Kartlar.Where(k => k.KartTipi == "Tedarikçi").Select(k => k.KisaAd).ToList();
            var bas = new DateTime(DateTime.Today.Year, 1, 1); int gun = Math.Max(1, (DateTime.Today - bas).Days), no = 1200 + y.Sira * 400, kusur = z % 4;
            var bp = Bol(y.B, rnd.Next(5, 9), rnd); var ap = Bol(y.A, rnd.Next(5, 9), rnd);
            if (kusur == 0 && bp.Count > 2 && bp[bp.Count - 1] + bp[1] - bp[0] > 0) { bp[bp.Count - 1] += bp[1] - bp[0]; bp[1] = bp[0]; }
            void Taraf(List<decimal> p, bool borc, decimal dvToplam, decimal tlToplam)
            {
                decimal dvKalan = dvToplam;
                for (int i = 0; i < p.Count; i++)
                {
                    string tur = borc ? s.BTur : s.ATur, kimTip = borc ? s.BKim : s.AKim; int ki = rnd.Next(1000); string kim = kimTip == "M" && mus.Count > 0 ? mus[ki % mus.Count] : kimTip == "T" && ted.Count > 0 ? ted[ki % ted.Count] : "";
                    var t = bas.AddDays(rnd.Next(0, gun + 1)); string rf = $"{Onek(tur)}-{t:yyyy}-{rnd.Next(1000, 9999)}"; int tz = rnd.Next(3);
                    decimal dv = 0; if (y.Pb != "TL" && tlToplam > 0) { dv = i == p.Count - 1 ? dvKalan : Math.Round(dvToplam * p[i] / tlToplam, 2); dvKalan -= dv; }
                    l.Add(new MzSatir { YevNo = (no++).ToString(), HesapKodu = y.Kod, HesapAdi = y.Ad, Tarih = t, Tur = tur, Ref = rf, Aciklama = (borc ? s.BAc : s.AAc) + (kim != "" ? " · " + kim : ""), CekNo = "", Kimden = kim, IslemTipi = k3 == "102" ? "R" : k3 == "100" ? "X" : (tz == 0 ? "X" : "R"), Borc = borc ? p[i] : 0, Alacak = borc ? 0 : p[i], Pb = y.Pb, BorcD = borc ? dv : 0, AlacakD = borc ? 0 : dv, KarsiKod = borc ? s.BKod : s.AKod, KarsiAd = borc ? s.BAd : s.AAd, Kullanici = Muhasebeci(z + i) });
                }
            }
            int b0 = l.Count; Taraf(bp, true, y.BD, y.B); int a0 = l.Count; Taraf(ap, false, y.AD, y.A);
            if (kusur == 0 && a0 - b0 > 2) { var x = l[b0]; var m = l[b0 + 1]; m.Tarih = x.Tarih; m.Kimden = x.Kimden; m.Ref = x.Ref; m.Aciklama = x.Aciklama; m.IslemTipi = x.IslemTipi; }   // aynı belge iki fişte
            if (kusur == 1 && l.Count > a0) { var x = l[a0]; x.Aciklama = ""; x.Ref = ""; x.IslemTipi = ""; }                                                                           // açıklama · belge no · işlem tipi yok
            if (kusur == 2) { if (a0 - b0 > 2) l[b0 + 2].Iptal = true; if (l.Count > a0 + 1) { var x = l[a0 + 1]; x.Aciklama = "Düzeltme"; x.Tur = "Düzeltme Fişi"; x.Ref = "YEV" + (x.Ref.Length > 3 ? x.Ref.Substring(3) : ""); } }                                                       // iptal edilmiş fiş · belirsiz açıklama
            return l;
        }
        public static object SatirDto(MzSatir x) => new { yevNo = x.YevNo, tarih = x.Tarih.ToString("yyyy-MM-dd"), tur = x.Tur, @ref = x.Ref, aciklama = x.Aciklama, cekNo = x.CekNo ?? "", vade = x.Vade?.ToString("yyyy-MM-dd") ?? "", kimden = x.Kimden ?? "", islemTipi = x.IslemTipi ?? "", iptal = x.Iptal, borc = x.Borc, alacak = x.Alacak, hesapKodu = x.HesapKodu, hesapAdi = x.HesapAdi, pb = x.Pb, borcD = x.BorcD, alacakD = x.AlacakD, kullanici = x.Kullanici ?? "", kaynak = x.Kaynak, manuel = x.Kaynak == ManuelKaynak };   // kullanici: yevmiyeyi oluşturan (8 Ara 2026, kullanıcı: "o yevmiyeyi oluşturan ilgili kişinin ismi soyismi yazsın")
        /// <summary>Mizanı işlem tipine göre süzer (8 Ara 2026, kullanıcı: "mizan otomatik açık gelsin; 0'lı bakiyeler gizli, işlem tipi R ve Y seçili"): her alt hesabın borç / alacağı seçilen işlem tiplerindeki fiş satırlarından
        /// yeniden toplanır, üst hesaplar alt hesapların toplamı olur. Seçim boşsa ya da dört tipin (R · X · Y · Boş) hepsi seçiliyse mizan olduğu gibi kalır. Cari olmayan hesaplarda fiş satırlarının işlem tipi türetilmiştir (SAP bağlı değil).</summary>
        public static void IslemTipiSuz(AktarimRaporuViewModel m, ICollection<string> tipler)
        {
            var sec = new HashSet<string>((tipler ?? new List<string>()).Select(t => t == "BOS" ? "" : (t ?? ""))); if (m == null || sec.Count == 0 || (sec.Contains("R") && sec.Contains("X") && sec.Contains("Y") && sec.Contains(""))) return;
            var b = Ac(); var tl = new Dictionary<string, (decimal B, decimal A)>(); var dv = new Dictionary<string, (decimal B, decimal A, decimal BD, decimal AD)>();
            foreach (var y in Yapraklar(b))
            {
                var l = YaprakSatir(b, y).Where(x => sec.Contains(x.IslemTipi ?? "")).ToList();
                if (y.Pb == "TL") tl[y.Kod] = (l.Sum(x => x.Borc), l.Sum(x => x.Alacak)); else dv[y.Kod + "|" + y.Pb] = (l.Sum(x => x.Borc), l.Sum(x => x.Alacak), l.Sum(x => x.BorcD), l.Sum(x => x.AlacakD));
            }
            foreach (var h in m.HesapHareketleri ?? new List<HesapOzeti>())
            {
                if (h.DistinctBy >= 4) { if (!tl.TryGetValue(h.HesapKodu, out var v)) continue; h.ToplamBorc = v.B; h.ToplamAlacak = v.A; }
                else { var alt = tl.Where(x => h.HesapKodu.Length <= 2 ? x.Key.StartsWith(h.HesapKodu) : x.Key.StartsWith(h.HesapKodu + ".")).ToList(); if (alt.Count == 0) continue; h.ToplamBorc = alt.Sum(x => x.Value.B); h.ToplamAlacak = alt.Sum(x => x.Value.A); }
                h.ToplamBakiye = h.ToplamBorc - h.ToplamAlacak;
            }
            foreach (var h in m.DovizliHesapHareketleri ?? new List<HesapOzetiDovizli>())
            {
                if (!dv.TryGetValue(h.HesapKodu + "|" + h.DovizCinsi, out var v)) continue;
                h.TLBorc = v.B; h.TLAlacak = v.A; h.TLBakiye = v.B - v.A; h.DovizBorc = v.BD; h.DovizAlacak = v.AD; h.DovizBakiye = v.BD - v.AD;
            }
        }
        public static object MuavinVeri(Baglam b, string hesapKodu)
        {
            var r = Satirlar(b, hesapKodu); var mz = b.Mizan.FirstOrDefault(h => h.HesapKodu == hesapKodu); var dv = b.Dovizli.FirstOrDefault(h => h.HesapKodu == hesapKodu);
            if (mz == null && dv == null) return new { success = false, message = "Hesap mizanda bulunamadı." };
            return new
            {
                success = true, hesapKodu, hesapAdi = mz?.HesapAdi ?? dv.HesapAdi, altHesap = r.Select(x => x.HesapKodu).Distinct().Count(), dovizli = r.Any(x => x.Pb != "TL"),
                mizanBorc = mz?.ToplamBorc ?? (decimal)dv.TLBorc, mizanAlacak = mz?.ToplamAlacak ?? (decimal)dv.TLAlacak, toplamBorc = r.Sum(x => x.Borc), toplamAlacak = r.Sum(x => x.Alacak),
                turetilen = r.Any(x => x.CariKodu == null), satirlar = r.Select(SatirDto).ToList()
            };
        }

        // ---------------- (2) yevmiye fişi ----------------
        public static object Fis(Baglam b, string sirket, string hesapKodu, string yevNo)
        {
            var r = Satirlar(b, hesapKodu).Where(x => x.YevNo == yevNo).ToList(); if (r.Count == 0) r = Tum(b).Where(x => x.YevNo == yevNo).ToList();
            if (r.Count == 0) return new { success = false, message = "Yevmiye fişi bulunamadı." };
            var ilk = r[0]; var st = new List<object>(); decimal tb = 0, ta = 0;
            void S(string kod, string ad, string ac, decimal bo, decimal al, bool secili) { st.Add(new { hesapKodu = kod, hesapAdi = ad, aciklama = ac, borc = bo, alacak = al, secili }); tb += bo; ta += al; }
            foreach (var x in r)
            {
                S(x.HesapKodu, x.HesapAdi, x.Aciklama, x.Borc, x.Alacak, true); decimal tutar = x.Borc + x.Alacak; bool kb = x.Alacak > 0;   // karşı satır ters tarafa yazılır
                if ((x.Tur == "Fatura" || x.Tur == "İade Faturası") && x.CariKodu != null && x.Pb == "TL")
                { decimal matrah = Math.Round(tutar / 1.2m, 2), kdv = tutar - matrah; bool ted = x.HesapKodu.StartsWith("320"); S(x.KarsiKod, x.KarsiAd, x.Aciklama, kb ? matrah : 0, kb ? 0 : matrah, false); S(ted ? "191.01.001" : "391.01.001", "%20 KDV", x.Aciklama, kb ? kdv : 0, kb ? 0 : kdv, false); }
                else S(x.KarsiKod, x.KarsiAd, x.Aciklama, kb ? tutar : 0, kb ? 0 : tutar, false);
            }
            int z = Seed(ilk.YevNo + ilk.HesapKodu); var olusturma = ilk.Tarih.Date.AddHours(9 + z % 8).AddMinutes(z % 60); if (olusturma > DateTime.Now) olusturma = DateTime.Now;
            var gunluk = new List<object> { new { zaman = Z(olusturma), kullanici = ilk.Kullanici, islem = "Fiş Oluşturuldu", aciklama = $"Kaynak: {ilk.Tur}{(string.IsNullOrEmpty(ilk.Ref) ? "" : " " + ilk.Ref)}" } };
            if (ilk.Iptal) { var ip = olusturma.AddDays(2); if (ip > DateTime.Now) ip = DateTime.Now; gunluk.Add(new { zaman = Z(ip), kullanici = ilk.Kullanici, islem = "Fiş İptal Edildi", aciklama = "Ters kaydı kontrol edin" }); }
            var kart = ilk.CariKodu != null ? CariKartOrnek.KartBul(ilk.CariKodu) : null;
            return new
            {
                success = true, yevNo = ilk.YevNo, tarih = ilk.Tarih.ToString("yyyy-MM-dd"), vade = ilk.Vade?.ToString("yyyy-MM-dd") ?? "", tur = ilk.Tur, @ref = ilk.Ref, aciklama = ilk.Aciklama, sirket, kullanici = ilk.Kullanici, olusturma = Z(olusturma),
                durum = ilk.Iptal ? "İptal Edildi" : "Kayıtlı", islemTipi = ilk.IslemTipi ?? "", cekNo = ilk.CekNo ?? "", kimden = ilk.Kimden ?? "", cariKodu = ilk.CariKodu ?? "", pb = ilk.Pb, dovizTutar = ilk.BorcD + ilk.AlacakD,
                mukerrerEk = ilk.YevNo.EndsWith("-M"), turetilen = ilk.CariKodu == null,
                kaynak = kart != null ? new { ad = $"Cari Kartı · {kart.Kod} {kart.KisaAd}", url = kart.KartTipi == "Tedarikçi" ? "/CariKart/Tedarikci" : "/CariKart/Musteri" } : null,
                satirlar = st, toplamBorc = tb, toplamAlacak = ta, gunluk
            };
        }

        // ---------------- (3) kontrol: mükerrer · belirsiz · ters bakiye (kural tabanlı) ----------------
        static readonly string[] GenelAciklama = { "düzeltme", "virman", "diğer", "mahsup", "muhtelif", "fark", "." };
        public static List<MzBulgu> Kontrol(Baglam b, string hesapKodu)
        {
            bool tum = string.IsNullOrWhiteSpace(hesapKodu); var rows = tum ? Tum(b) : Satirlar(b, hesapKodu); var l = new List<MzBulgu>(); var kullanilan = new HashSet<MzSatir>();
            foreach (var g in rows.Where(x => !string.IsNullOrEmpty(x.Ref)).GroupBy(x => (x.HesapKodu, x.Ref, x.Borc, x.Alacak)).Where(g => g.Select(x => x.YevNo).Distinct().Count() > 1))
            { var s = g.ToList(); foreach (var x in s) kullanilan.Add(x); l.Add(new MzBulgu { Tur = "Mükerrer", Kural = "Aynı Belge Birden Fazla Fişte", HesapKodu = s[0].HesapKodu, HesapAdi = s[0].HesapAdi, Tutar = s[0].Borc + s[0].Alacak, Satirlar = s }); }
            foreach (var g in rows.Where(x => !kullanilan.Contains(x) && !string.IsNullOrEmpty(x.Kimden)).GroupBy(x => (x.HesapKodu, x.Tarih.Date, x.Borc, x.Alacak, x.Kimden)).Where(g => g.Count() > 1))
            { var s = g.ToList(); foreach (var x in s) kullanilan.Add(x); l.Add(new MzBulgu { Tur = "Mükerrer", Kural = "Olası Mükerrer · Aynı Gün · Aynı Tutar · Aynı Karşı Taraf", HesapKodu = s[0].HesapKodu, HesapAdi = s[0].HesapAdi, Tutar = s[0].Borc + s[0].Alacak, Satirlar = s }); }
            foreach (var x in rows)
            {
                var n = new List<string>(); string ac = (x.Aciklama ?? "").Trim(), kucuk = ac.ToLower(Tr);
                if (ac == "") n.Add("Açıklama Yok"); else if (ac.Length < 4 || GenelAciklama.Contains(kucuk)) n.Add("Açıklama Belirsiz");
                if (string.IsNullOrWhiteSpace(x.IslemTipi)) n.Add("İşlem Tipi Yok"); if (string.IsNullOrWhiteSpace(x.Ref)) n.Add("Belge No Yok");
                if (x.Iptal) n.Add("Fiş İptal Edilmiş · Ters Kaydı Kontrol Edin");
                if (kucuk.Contains("cariye işlenmemiş") || kucuk.Contains("cari ekstresinde yok")) n.Add("Cari Ekstresinde Karşılığı Yok");
                if (kucuk.Contains("(muhasebe kuru)")) n.Add("Muhasebe Kuru Cari Kurundan Farklı");
                if (n.Count > 0) l.Add(new MzBulgu { Tur = "Belirsiz", Kural = string.Join(" · ", n), HesapKodu = x.HesapKodu, HesapAdi = x.HesapAdi, Tutar = x.Borc + x.Alacak, Satirlar = new List<MzSatir> { x } });
            }
            // modülden beslenmesi gereken hesapta modül izi taşımayan fiş: elle atılmış yevmiye (ör. tahsilat / ibraz yerine düzeltme fişi) — kontrol edilir
            foreach (var x in rows.Where(x => x.Kaynak == ManuelKaynak)) { string bk = ModulBeklenen(x.HesapKodu); if (bk != null) l.Add(new MzBulgu { Tur = "Manuel Kayıt", Kural = "Modül Hesabında Manuel Yevmiye · Beklenen " + bk, HesapKodu = x.HesapKodu, HesapAdi = x.HesapAdi, Tutar = x.Borc + x.Alacak, Satirlar = new List<MzSatir> { x } }); }
            foreach (var y in Yapraklar(b).Where(y => y.Pb == "TL" && (tum || Altinda(y.Kod, hesapKodu.Trim()))))
            {
                decimal net = y.B - y.A; if (net == 0) continue; char k = y.Kod[0]; string kural = null;
                if ((k == '1' || k == '2') && net < 0) kural = y.Kod.StartsWith("120") ? "Müşteri Hesabı Alacak Bakiye Veriyor" : "Varlık Hesabı Alacak Bakiye Veriyor";
                else if ((k == '3' || k == '4') && net > 0) kural = y.Kod.StartsWith("320") ? "Tedarikçi Hesabı Borç Bakiye Veriyor" : "Kaynak Hesabı Borç Bakiye Veriyor";
                else if (k == '6' && net > 0) kural = "Gelir Hesabı Borç Bakiye Veriyor"; else if (k == '7' && net < 0) kural = "Gider Hesabı Alacak Bakiye Veriyor";
                if (kural != null) l.Add(new MzBulgu { Tur = "Ters Bakiye", Kural = kural, HesapKodu = y.Kod, HesapAdi = y.Ad, Tutar = Math.Abs(net) });
            }
            return l.OrderBy(x => x.Tur == "Mükerrer" ? 0 : x.Tur == "Belirsiz" ? 1 : x.Tur == "Manuel Kayıt" ? 2 : 3).ThenBy(x => x.HesapKodu).ToList();
        }
        // ---------------- (3b) manuel kayıt kontrolü (8 Ara 2026) ----------------
        // Kullanıcı: "Muavin Detayı kısmında manuel yevmiyeleri filtrelediğimde Akıllı Kontrol gibi manuelin sebebini, doğru mu atılmış yanlış mı, analiz eden bir kontrol koyalım".
        // Her manuel yevmiye satırı için SEBEP (fiş türü · açıklama · karşı hesaptan okunur) ve SONUÇ (Doğru · Yanlış · İncelenmeli) + gerekçe + öneri. KURAL TABANLI; kurallar benim önerim (kullanıcı onaylamadı):
        //   Yanlış      : (a) hesap + yön + karşı hesap bir modül işlemine uyuyor (ör. 120 alacak ↔ 100 / 102 = tahsilat) → modülden girilmeliydi; (b) aynı hesapta aynı yön · aynı tutar · ±7 gün içinde modül kaydı var → mükerrer olabilir;
        //                 (c) fiş cari ekstresine işlenmemiş (mizan ile cari arasında fark yaratır)
        //   İncelenmeli : gerekçe yazılmamış / belirsiz · dayanak belge no yok · işlem tipi yok · fiş iptal edilmiş · düzeltme kaydının düzelttiği kayıt bulunamadı · modül hesabında modül kalıbına uymayan elle kayıt · sebep anlaşılamıyor
        //   Doğru       : düzeltme kaydı ve düzelttiği kayıt bulundu (aynı hesapta ters yön · aynı tutar · daha eski ya da aynı gün), ya da yukarıdakilerin hiçbiri yok (olağan manuel kayıt: KDV mahsubu · mahsup · dönem sonu …)
        static string K3(string kod) => (kod ?? "").Length >= 3 ? kod.Substring(0, 3) : (kod ?? "");
        static string ManuelSebep(MzSatir x)
        {
            string t = (x.Tur ?? "").ToLower(Tr), a = (x.Aciklama ?? "").ToLower(Tr), h = K3(x.HesapKodu), k = K3(x.KarsiKod); bool Var(params string[] s) => s.Any(p => t.Contains(p) || a.Contains(p));
            if (Var("düzeltme", "ters kayıt")) return "Düzeltme Kaydı"; if (Var("açılış", "devir")) return "Açılış / Devir"; if (Var("kur farkı", "değerleme")) return "Kur Değerlemesi";
            if (Var("dönem sonu", "kapanış", "amortisman", "reeskont", "karşılık", "yansıtma")) return "Dönem Sonu Kaydı";
            if (Var("kdv") || ((h == "191" || h == "391" || h == "360") && (k == "191" || k == "391" || k == "360"))) return "KDV Mahsubu";
            if (Var("virman")) return "Virman"; if (Var("grup içi")) return "Grup İçi Mahsup"; if (Var("mahsup") || k == "900") return "Mahsup";
            return "Belirtilmemiş";
        }
        /// <summary>Hesap + yön + karşı hesap bir modül işleminin kalıbıysa o modülün adı (fiş elle atılmış ama modülden girilmeliydi); değilse null.</summary>
        static string ModulKalibi(string kod, bool borc, string karsi)
        {
            string h = K3(kod), k = K3(karsi); bool Kasa(string x) => x == "100" || x == "102";
            if ((h == "120" || h == "121") && !borc && Kasa(k)) return "Tahsilat"; if (h == "120" && !borc && k == "101") return "Çek Girişi"; if (h == "120" && borc && (k == "600" || k == "601" || k == "391")) return "Satış Faturası";
            if ((h == "320" || h == "321") && borc && Kasa(k)) return "Ödeme"; if (h == "320" && borc && k == "103") return "Çek Çıkışı"; if (h == "320" && !borc && (k.StartsWith("15") || k == "191" || k.StartsWith("7"))) return "Alış Faturası";
            if (Kasa(h) && borc && (k == "120" || k == "121")) return "Tahsilat"; if (Kasa(h) && !borc && (k == "320" || k == "321")) return "Ödeme";
            if (h == "101" && Kasa(k)) return "Çek İbrazı / Tahsili"; if (h == "101" && borc && k == "120") return "Çek Girişi"; if (h == "103" && Kasa(k)) return "Çek Ödemesi"; if (h == "103" && !borc && k == "320") return "Çek Çıkışı";
            return null;
        }
        public static List<MzManuel> ManuelAnaliz(Baglam b, string hesapKodu)
        {
            bool tum = string.IsNullOrWhiteSpace(hesapKodu); var rows = tum ? Tum(b) : Satirlar(b, hesapKodu); var l = new List<MzManuel>();
            foreach (var g in rows.GroupBy(x => x.HesapKodu))
            {
                var hs = g.ToList();
                foreach (var x in hs.Where(x => x.Kaynak == ManuelKaynak))
                {
                    var m = new MzManuel { HesapKodu = x.HesapKodu, YevNo = x.YevNo, Sebep = ManuelSebep(x), Karsi = ((x.KarsiKod ?? "") + " " + (x.KarsiAd ?? "")).Trim() };
                    bool borc = x.Borc > 0; decimal tutar = x.Borc + x.Alacak; string ac = (x.Aciklama ?? "").Trim(), kucuk = ac.ToLower(Tr), beklenen = ModulBeklenen(x.HesapKodu);
                    var yanlis = new List<string>(); var incele = new List<string>(); var dogru = new List<string>(); string oneri = null;
                    var ters = m.Sebep == "Düzeltme Kaydı" && tutar > 0 ? hs.Where(y => y != x && y.Tarih <= x.Tarih && (borc ? y.Alacak == tutar : y.Borc == tutar)).OrderByDescending(y => y.Tarih).FirstOrDefault() : null;
                    if (ters != null) { dogru.Add($"Düzelttiği Kayıt Bulundu · Yev. {ters.YevNo}{(string.IsNullOrEmpty(ters.Ref) ? "" : " · " + ters.Ref)}"); m.Ilgili = ters.YevNo; }
                    else
                    {
                        var muk = tutar > 0 ? hs.FirstOrDefault(y => y != x && y.Kaynak != ManuelKaynak && !y.Iptal && y.Borc == x.Borc && y.Alacak == x.Alacak && Math.Abs((y.Tarih - x.Tarih).Days) <= 7 && (string.IsNullOrEmpty(x.Kimden) || string.IsNullOrEmpty(y.Kimden) || x.Kimden == y.Kimden)) : null;
                        if (muk != null) { yanlis.Add($"Aynı Tutarda Modül Kaydı Var · Yev. {muk.YevNo} · {muk.Kaynak} · Mükerrer Olabilir"); m.Ilgili = muk.YevNo; oneri = "Modül Kaydıyla Karşılaştırın; Mükerrerse Manuel Fişi İptal Edin"; }
                        string kalip = ModulKalibi(x.HesapKodu, borc, x.KarsiKod);
                        if (kalip != null) { yanlis.Add($"{kalip} İşlemi Elle Atılmış · Modülden Girilmeliydi"); oneri = oneri ?? $"Fişi İptal Edip İşlemi {kalip} Modülünden Girin"; }
                        else if (beklenen != null) incele.Add("Modül Hesabında Elle Kayıt · Beklenen " + beklenen);
                        if (m.Sebep == "Düzeltme Kaydı") incele.Add("Düzelttiği Kayıt Bulunamadı");
                    }
                    if (kucuk.Contains("cari ekstresinde yok") || kucuk.Contains("cariye işlenmemiş")) { yanlis.Add("Cari Ekstresinde Karşılığı Yok · Mizan İle Cari Arasında Fark Yaratır"); oneri = oneri ?? "Cari Hareketini Oluşturun Ya Da Fişi Cariye Bağlayın"; }
                    if (ac == "") incele.Add("Gerekçe Yazılmamış"); else if (ac.Length < 4 || GenelAciklama.Contains(kucuk)) incele.Add("Gerekçe Belirsiz");
                    if (string.IsNullOrWhiteSpace(x.Ref)) incele.Add("Dayanak Belge No Yok"); if (string.IsNullOrWhiteSpace(x.IslemTipi)) incele.Add("İşlem Tipi Yok");
                    if (x.Iptal) incele.Add("Fiş İptal Edilmiş · Ters Kaydı Kontrol Edin"); if (m.Sebep == "Belirtilmemiş") incele.Add("Manuel Kayıt Sebebi Anlaşılamıyor");
                    if (yanlis.Count == 0 && incele.Count == 0 && dogru.Count == 0) dogru.Add("Olağan Manuel Kayıt · Açıklama Ve Belge Tam");
                    m.Sonuc = yanlis.Count > 0 ? "Yanlış" : incele.Count > 0 ? "İncelenmeli" : "Doğru"; m.Gerekce.AddRange(yanlis); m.Gerekce.AddRange(incele); m.Gerekce.AddRange(dogru);
                    m.Oneri = m.Sonuc == "Yanlış" ? oneri ?? "" : m.Sonuc == "İncelenmeli" ? "Fişi Oluşturandan Gerekçe Ve Dayanak Belge İsteyin" : "";
                    l.Add(m);
                }
            }
            return l;
        }
        public static object ManuelDto(MzManuel x) => new { hesapKodu = x.HesapKodu, yevNo = x.YevNo, sebep = x.Sebep, sonuc = x.Sonuc, gerekce = string.Join(" · ", x.Gerekce), oneri = x.Oneri ?? "", karsi = x.Karsi ?? "", ilgili = x.Ilgili ?? "" };
        public static object BulguDto(MzBulgu x) =>new { tur = x.Tur, kural = x.Kural, hesapKodu = x.HesapKodu, hesapAdi = x.HesapAdi, tutar = x.Tutar, satirlar = x.Satirlar.Select(s => new { yevNo = s.YevNo, tarih = s.Tarih.ToString("yyyy-MM-dd"), @ref = s.Ref, aciklama = s.Aciklama, kimden = s.Kimden ?? "", borc = s.Borc, alacak = s.Alacak }).ToList() };

        // ---------------- (4) ay sonu onayı ----------------
        static List<HesapOzeti> Kebirler(Baglam b) => b.Mizan.Where(h => h.DistinctBy == 2).ToList();
        /// <summary>Kebir hesabın DÖNEM SONU itibarıyla borç / alacak toplamı (8 Ara 2026, kullanıcı: "aylara tıkladığımda dinamik bilgiler içermeli"): mizan toplamından dönem sonundan sonraki fiş satırları düşülür.
        /// Açık (kapanmamış) ayda mizanın kendisi. Onay, departman gönderimi ve "bakiye değişti" denetimi bu tutara bakar.</summary>
        static (decimal B, decimal A) DonemTutar(Baglam b, HesapOzeti h, string donem)
        {
            var ds = DonemSonu(donem); if (ds >= DateTime.Today) return (h.ToplamBorc, h.ToplamAlacak); decimal sb = 0, sa = 0;
            foreach (var x in Satirlar(b, h.HesapKodu)) if (x.Tarih.Date > ds) { sb += x.Borc; sa += x.Alacak; }
            return (h.ToplamBorc - sb, h.ToplamAlacak - sa);
        }
        public static object OnayVeri(Baglam b, string sirket, string donem, string kullanici = "")
        {
            List<MzOnay> kayit; List<MzMutabakat> mut; List<MzAkis> akis;
            lock (Kilit) { kayit = Yukle().Onaylar.Where(x => x.Sirket == sirket).ToList(); mut = Yukle().Mutabakatlar.Where(x => x.Sirket == sirket && x.Donem == donem).ToList(); akis = Yukle().Akislar.Where(x => x.Sirket == sirket).ToList(); }
            var kebir = Kebirler(b);
            var satirlar = kebir.Select(h =>
            {
                var (hB, hA) = DonemTutar(b, h, donem);
                var k = kayit.FirstOrDefault(x => x.Donem == donem && x.HesapKodu == h.HesapKodu); string durum = k?.Durum ?? "Onay Bekliyor"; bool degisti = durum == "Onaylandı" && (k.Borc != hB || k.Alacak != hA);
                var m = mut.Where(x => (x.HesapKodu ?? "").StartsWith(h.HesapKodu)).GroupBy(x => x.Kod).Select(g => g.OrderByDescending(x => x.Id).First()).ToList();
                // onay akışı: sıradaki adım = onaylanmamış ilk adım; öneri = hesabın son kullanılan akışı, yoksa departman eşlemesindeki kişi
                bool akista = durum == "Departman Onayında" || durum == "Muhasebe Onayında"; int sira = k != null && durum == "Departman Onayında" ? k.Adimlar.FindIndex(a => a.Durum != "Onaylandı") : -1; var sr = sira >= 0 ? k.Adimlar[sira] : null; OnayDepartman.TryGetValue(h.HesapKodu, out var dep);
                var rx = Ozetle(Satirlar(b, h.HesapKodu), DonemBas(donem), DonemSonu(donem));   // dönem sonu itibarıyla işlem tipi kırılımı: R (= R + Y) · X · işlem tipi boş; DBorc / DAlacak / N = o ayın hareketi
                var oneri = (akis.FirstOrDefault(x => x.HesapKodu == h.HesapKodu)?.Adimlar ?? (string.IsNullOrEmpty(dep.Departman) ? new List<MzAkisAdim>() : new List<MzAkisAdim> { new MzAkisAdim { Departman = dep.Departman, Kisi = dep.Kisi ?? "" } })).Select(a => new { departman = a.Departman, kisi = a.Kisi }).ToList();
                return (object)new
                {
                    bakiyeR = rx.R, bakiyeX = rx.X, bakiyeBos = rx.Bos, donemBorc = rx.DBorc, donemAlacak = rx.DAlacak, donemFis = rx.N,
                    adimlar = (k?.Adimlar ?? new List<MzAdim>()).Select((a, i) => new { sira = i + 1, departman = a.Departman, kisi = a.Kisi, durum = a.Durum, zaman = a.Zaman.HasValue ? Z(a.Zaman.Value) : "", islemci = a.Islemci, not = a.Not }).ToList(),
                    gonderen = k?.Gonderen ?? "", gonderim = k?.GonderimZamani != null ? Z(k.GonderimZamani.Value) : "", sira = sira + 1, siradaki = sr?.Kisi ?? "", siradakiDepartman = sr?.Departman ?? "", bende = sr != null && sr.Kisi != "" && string.Equals(sr.Kisi, kullanici, StringComparison.OrdinalIgnoreCase),
                    bekleyenGun = akista ? (int?)(DateTime.Now - (k.AdimZamani ?? k.Zaman)).Days : null, gonderimDegisti = akista && (k.Borc != hB || k.Alacak != hA),
                    gonderimBakiye = akista ? k.Borc - k.Alacak : (decimal?)null, oneri, departman = dep.Departman ?? "",
                    kod = h.HesapKodu, ad = h.HesapAdi, borc = hB, alacak = hA, bakiye = hB - hA, bulgu = Kontrol(b, h.HesapKodu).Count,
                    durum = degisti ? "Onaydan Sonra Değişti" : durum, kullanici = k?.Kullanici ?? "", zaman = k != null ? Z(k.Zaman) : "", atanan = k?.Atanan ?? "", not = k?.Not ?? "",
                    onayBakiye = k != null && durum == "Onaylandı" ? k.Borc - k.Alacak : (decimal?)null, acikGun = durum == "Düzeltme Bekliyor" ? (int?)(DateTime.Now - k.Zaman).Days : null,
                    mutabakat = new { toplam = m.Count, mutabik = m.Count(x => x.Durum == "Mutabık"), degil = m.Count(x => x.Durum == "Mutabık Değil"), bekleyen = m.Count(x => x.Durum == "Hazırlandı" || x.Durum == "Gönderildi") },
                    gecmis = (k?.Gecmis ?? new List<MzLog>()).Select(LogDto).ToList()
                };
            }).ToList();
            var takip = Enumerable.Range(0, 12).Reverse().Select(i => DateTime.Today.AddMonths(-i).ToString("yyyy-MM")).Select(d =>   // son 12 ay, eskiden yeniye (7 Ara 2026, kullanıcı: "12 ay olsun")
            {
                var ks = kayit.Where(x => x.Donem == d && kebir.Any(h => h.HesapKodu == x.HesapKodu)).ToList(); int on = ks.Count(x => x.Durum == "Onaylandı"), dz = ks.Count(x => x.Durum == "Düzeltme Bekliyor"); var son = ks.Where(x => x.Durum == "Onaylandı").Select(x => (DateTime?)x.Zaman).Max();
                bool kapandi = DonemSonu(d) < DateTime.Today;
                return (object)new { donem = d, ad = DonemAd(d), onayli = on, duzeltme = dz, onayda = ks.Count(x => x.Durum == "Departman Onayında" || x.Durum == "Muhasebe Onayında"), toplam = kebir.Count, kapandi, sonOnay = son.HasValue ? Z(son.Value) : "", gecikme = on == kebir.Count && son.HasValue ? Math.Max(0, (son.Value.Date - DonemSonu(d)).Days) : (kapandi ? (DateTime.Today - DonemSonu(d)).Days : 0) };
            }).ToList();
            return new { satirlar, takip, belgeler = OnayBelgeler, talepTurleri = OnayTalepTurleri, oncelikler = GorevMerkezi.Oncelikler, departmanlar =OnayDepartman.Values.Select(x => x.Departman).Concat(new[] { "Tedarik Zinciri", "Üretim Ve Kalite", "Bilgi Teknolojileri", "Hukuk", "Yönetim" }).Distinct().OrderBy(x => x, StringComparer.Create(Tr, false)).ToList() };
        }
        static MzOnay OnayKaydi(Depo_ d, string sirket, string donem, HesapOzeti h)
        {
            var k = d.Onaylar.FirstOrDefault(x => x.Sirket == sirket && x.Donem == donem && x.HesapKodu == h.HesapKodu);
            if (k == null) { k = new MzOnay { Id = d.Onaylar.Count == 0 ? 1 : d.Onaylar.Max(x => x.Id) + 1, Sirket = sirket, Donem = donem, HesapKodu = h.HesapKodu, HesapAdi = h.HesapAdi }; d.Onaylar.Add(k); }
            return k;
        }
        public static (bool Ok, string Mesaj) Onayla(Baglam b, string sirket, string donem, List<string> kodlar, string not, string kullanici)
        {
            if (!DonemGecerli(donem)) return (false, "Dönem geçersiz."); var kebir = Kebirler(b).Where(h => kodlar != null && kodlar.Contains(h.HesapKodu)).ToList(); if (kebir.Count == 0) return (false, "Onaylanacak hesap seçin.");
            lock (Kilit)
            {
                var d = Yukle(); var t = DateTime.Now; int atla = 0;
                foreach (var h in kebir)
                {
                    var (hB, hA) = DonemTutar(b, h, donem); var k = OnayKaydi(d, sirket, donem, h); bool yeniden = k.Durum == "Onaylandı";
                    bool muh = k.Durum == "Muhasebe Onayında";   // departman adımları tamamlanmış: muhasebe kapatır, akış kaydı korunur
                    if (k.Durum == "Departman Onayında" || (muh && (k.Borc != hB || k.Alacak != hA))) { atla++; continue; }   // departman onayı beklenen ya da departman onayından sonra bakiyesi değişen hesap atlanır
                    if (k.Durum == "Düzeltme Bekliyor") GorevKapandi(sirket, donem, k.HesapKodu, "Hesap Onaylandı" + (string.IsNullOrWhiteSpace(not) ? "" : " · " + not.Trim()), kullanici);
                    if (muh) GorevMerkezi.KaynakTamamla(GK, GorevAnahtar(sirket, donem, k.HesapKodu), "Muhasebe Onayı" + (string.IsNullOrWhiteSpace(not) ? "" : " · " + not.Trim()), kullanici);
                    k.Borc = hB; k.Alacak = hA; k.Durum = "Onaylandı"; k.Kullanici = kullanici;

                    k.Zaman = t; k.Not = (not ?? "").Trim(); k.Atanan = ""; if (!muh) { k.Adimlar.Clear(); k.Gonderen = ""; }
                    k.Gecmis.Add(new MzLog { Zaman = t, Kullanici = kullanici, Islem = yeniden ? "Yeniden Onaylandı" : "Onaylandı", Aciklama = $"{(muh ? "Muhasebe Onayı · Departman Onayları Tamam" : "Doğrudan Muhasebe Onayı")} · Bakiye {Para(hB - hA)} ₺{(k.Not != "" ? " · " + k.Not : "")}" });
                }
                Kaydet();
                if (atla == kebir.Count) return (false, "Seçilen hesaplar departman onayında ya da bakiyeleri departman onayından sonra değişti; önce departman onaylar ya da akış geri çekilir.");
                return (true, $"{DonemAd(donem)}: {kebir.Count - atla} hesabın mizan bakiyesi onaylandı{(atla > 0 ? $"; {atla} hesap departman onayını beklediği için atlandı" : "")}.");
            }
        }
        /// <summary>Ay sonu onayında hesabın gideceği departman önerisi (kebir hesap → departman · kişi). 7 Ara 2026 (kullanıcı: "muhasebe onayından önce ilgili departmanlara gönderilebilsin; örnek kasayı finansa onaya gitsin, alıcılar kısmı tedarik zincirine vs.").
        /// Kasa → Finans ve Alıcılar → Tedarik Zinciri kullanıcının örneği; diğer eşlemeler ve kişi adları benim varsayımım. Gönderim penceresinde değiştirilir, son kullanılan akış hesabın önerisi olur. KDV hesapları doğrudan muhasebededir (öneri yok).</summary>
        static readonly Dictionary<string, (string Departman, string Kisi)> OnayDepartman = new Dictionary<string, (string Departman, string Kisi)>
        {
            ["100"] = ("Finans", "Berk Berberoğlu"), ["101"] = ("Finans", ""), ["102"] = ("Finans", "Ahmet Özkan"), ["103"] = ("Finans", ""), ["108"] = ("Finans", ""), ["121"] = ("Finans", ""), ["300"] = ("Finans", ""),
            ["120"] = ("Tedarik Zinciri", ""), ["150"] = ("Tedarik Zinciri", ""), ["152"] = ("Tedarik Zinciri", ""), ["153"] = ("Tedarik Zinciri", ""), ["159"] = ("Tedarik Zinciri", ""), ["320"] = ("Tedarik Zinciri", ""),
            ["600"] = ("Satış", ""), ["601"] = ("Satış", ""), ["335"] = ("İnsan Kaynakları", ""), ["770"] = ("İnsan Kaynakları", "")
        };
        static string AdimAd(string departman, string kisi) => departman + (string.IsNullOrEmpty(kisi) ? "" : " · " + kisi);
        /// <summary>Hesapları muhasebe onayından ÖNCE ilgili departmanlara gönderir: her hesap için sırayla onaylayacak departmanlar (kişi isteğe bağlı, adım sayısı serbest).
        /// Departman adımları bitince hesap "Muhasebe Onayında" bekler; son onayı muhasebe Onayla ile verir. Akış hesabın önerisi olarak saklanır.</summary>
        public static (bool Ok, string Mesaj) OnayGonder(Baglam b, string sirket, string donem, List<MzAkisIstek> kalemler, string not, string kullanici, MzOnayTalep talep = null)
        {
            if (!DonemGecerli(donem)) return (false, "Dönem geçersiz."); if (kalemler == null || kalemler.Count == 0) return (false, "Onaya gönderilecek hesap seçin.");
            string tTur = (talep?.Tur ?? "").Trim(), tOnc = (talep?.Oncelik ?? "").Trim(); DateTime? tTermin = null;
            if (tTur == "") tTur = "Departman Onayı"; if (!OnayTalepTurleri.Contains(tTur)) return (false, "Talep türünü seçin."); if (!GorevMerkezi.Oncelikler.Contains(tOnc)) tOnc = "Normal";
            if (!string.IsNullOrWhiteSpace(talep?.Termin)) { if (!DateTime.TryParseExact(talep.Termin.Trim(), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var tt)) return (false, "Tamamlanma tarihi geçersiz."); if (tt.Date < DateTime.Today) return (false, "Tamamlanma tarihi bugünden önce olamaz."); tTermin = tt.Date; }
            var tBelge = OnayBelgeler.Where(x => talep?.Belgeler != null && talep.Belgeler.Contains(x)).ToList();
            var kebir = Kebirler(b); var liste = new List<(HesapOzeti H, List<MzAkisAdim> Adimlar)>(); not = (not ?? "").Trim();
            foreach (var x in kalemler)
            {
                var h = kebir.FirstOrDefault(y => y.HesapKodu == x.Kod); if (h == null) return (false, $"{x.Kod}: hesap bulunamadı.");
                var ad = (x.Adimlar ?? new List<MzAkisAdim>()).Select(s => new MzAkisAdim { Departman = (s?.Departman ?? "").Trim(), Kisi = (s?.Kisi ?? "").Trim() }).ToList();
                if (ad.Count == 0 || ad.Any(s => s.Departman == "")) return (false, $"{h.HesapKodu} {h.HesapAdi}: onaya gidecek departmanı seçin.");
                if (ad.Count > 6) return (false, $"{h.HesapKodu} {h.HesapAdi}: akış en çok 6 departman olabilir.");
                if (ad.Select(s => s.Departman).Distinct(StringComparer.OrdinalIgnoreCase).Count() != ad.Count) return (false, $"{h.HesapKodu} {h.HesapAdi}: aynı departman akışta bir kez yer alır.");
                if (ad.Any(s => s.Departman == "Muhasebe")) return (false, $"{h.HesapKodu} {h.HesapAdi}: son onayı zaten muhasebe verir; Muhasebe departman adımı olarak eklenmez.");
                liste.Add((h, ad));
            }
            lock (Kilit)
            {
                var d = Yukle(); var t = DateTime.Now;
                foreach (var (h, _) in liste)
                {
                    var e = d.Onaylar.FirstOrDefault(x => x.Sirket == sirket && x.Donem == donem && x.HesapKodu == h.HesapKodu); if (e == null) continue; var (hB, hA) = DonemTutar(b, h, donem);
                    if (e.Durum == "Departman Onayında" || e.Durum == "Muhasebe Onayında") return (false, $"{h.HesapKodu} {h.HesapAdi}: zaten onay akışında; önce akışı geri çekin.");
                    if (e.Durum == "Onaylandı" && e.Borc == hB && e.Alacak == hA) return (false, $"{h.HesapKodu} {h.HesapAdi}: onaylı; yeniden göndermek için önce onayı geri alın.");
                }
                foreach (var (h, ad) in liste)
                {
                    var (hB, hA) = DonemTutar(b, h, donem); var k = OnayKaydi(d, sirket, donem, h); bool yeniden = k.Gonderen != "";
                    if (k.Durum == "Düzeltme Bekliyor") GorevKapandi(sirket, donem, k.HesapKodu, "Hesap Departman Onayına Gönderildi", kullanici);
                    k.Borc = hB; k.Alacak = hA; k.Durum = "Departman Onayında"; k.Adimlar = ad.Select(s => new MzAdim { Departman = s.Departman, Kisi = s.Kisi }).ToList(); k.Gonderen = kullanici; k.GonderimZamani = t; k.AdimZamani = t; k.Kullanici = kullanici; k.Zaman = t; k.Not = not; k.Atanan = "";
                    k.TalepTur = tTur; k.Oncelik = tOnc; k.Termin = tTermin; k.Belgeler = tBelge.ToList();
                    k.Gecmis.Add(new MzLog { Zaman = t, Kullanici = kullanici, Islem = yeniden ? "Yeniden Departman Onayına Gönderildi" : "Departman Onayına Gönderildi", Aciklama = $"{string.Join(" › ", ad.Select((s, i) => $"{i + 1} {AdimAd(s.Departman, s.Kisi)}"))} › Muhasebe · Bakiye {Para(hB - hA)} ₺ · {tTur} · {tOnc}{(tTermin.HasValue ? " · Termin " + tTermin.Value.ToString("dd.MM.yyyy") : "")}{(tBelge.Count > 0 ? " · Belgeler: " + string.Join(", ", tBelge) : "")}{(not != "" ? " · " + not : "")}" });
                    var a = d.Akislar.FirstOrDefault(x => x.Sirket == sirket && x.HesapKodu == h.HesapKodu); if (a == null) { a = new MzAkis { Sirket = sirket, HesapKodu = h.HesapKodu }; d.Akislar.Add(a); }
                    a.Adimlar = ad.ToList();
                    AdimGorevAc(k, sirket, donem, 0);   // ilk departman adımı Görev Merkezi'nde görev olur
                }
                Kaydet();
            }
            return (true, $"{DonemAd(donem)}: {liste.Count} hesap departman onayına gönderildi; Görev Merkezi'nde izlenir.");
        }
        /// <summary>Sıradaki departman adımının kararı: "Onay" ya da "İade". Adımda kişi yazılıysa ve işlemi başkası yapıyorsa not zorunludur, kayıt "… Adına" düşer.
        /// Son departman da onaylayınca hesap "Muhasebe Onayında" olur (muhasebe Onayla ile kapatır).</summary>
        public static (bool Ok, string Mesaj) OnayAdim(Baglam b, string sirket, string donem, string kod, string karar, string not, string kullanici)
        {
            var h = Kebirler(b).FirstOrDefault(x => x.HesapKodu == kod); if (h == null) return (false, "Hesap bulunamadı."); not = (not ?? "").Trim(); bool iade = karar == "İade"; if (!iade && karar != "Onay") return (false, "Karar geçersiz."); if (!DonemGecerli(donem)) return (false, "Dönem geçersiz."); var (hB, hA) = DonemTutar(b, h, donem);
            lock (Kilit)
            {
                var d = Yukle(); var k = d.Onaylar.FirstOrDefault(x => x.Sirket == sirket && x.Donem == donem && x.HesapKodu == kod); if (k == null || k.Durum != "Departman Onayında") return (false, $"{kod}: hesap departman onayında değil.");
                int i = k.Adimlar.FindIndex(x => x.Durum != "Onaylandı"); if (i < 0) return (false, "Bekleyen adım yok."); var a = k.Adimlar[i]; bool vekil = a.Kisi != "" && !string.Equals(a.Kisi, kullanici, StringComparison.OrdinalIgnoreCase);
                if (iade && not == "") return (false, "İade gerekçesini yazın."); if (vekil && not == "") return (false, $"Sıradaki onay {AdimAd(a.Departman, a.Kisi)} üzerinde; onun adına işlem için not yazın.");
                if (!iade && (k.Borc != hB || k.Alacak != hA)) return (false, $"{kod} {h.HesapAdi}: bakiye onaya gönderildikten sonra değişti; akışı geri çekip yeniden gönderin.");
                var t = DateTime.Now; string adim = $"{i + 1} / {k.Adimlar.Count} · {AdimAd(a.Departman, a.Kisi)}{(vekil ? " Adına" : "")}"; a.Zaman = t; a.Islemci = kullanici; a.Not = not;
                if (iade)
                {
                    a.Durum = "İade Edildi"; k.Durum = "Düzeltme Bekliyor"; k.Atanan = k.Gonderen; k.Not = not; k.Kullanici = kullanici; k.Zaman = t;
                    k.Gecmis.Add(new MzLog { Zaman = t, Kullanici = kullanici, Islem = "Departman İade Etti", Aciklama = $"{adim} · {not}" }); Kaydet();
                    // onay görevi kapanır; düzeltme gönderenin üzerine görev olarak düşer (yeniden gönderince ya da istek kapatılınca iade edenin onayına sunulur)
                    GorevMerkezi.KaynakTamamla(GK, GorevAnahtar(sirket, donem, kod), $"{adim} · {not}", kullanici, "İade Edildi");
                    GorevMerkezi.KaynakAc("Mizan", GorevAnahtar(sirket, donem, kod), "Düzeltme", sirket, "Finansal Mizan Raporu · Ay Sonu Onayı", OnayUrl(sirket, donem, kod), $"{kod} {h.HesapAdi} · {DonemAd(donem)} Bakiye Düzeltmesi", $"{a.Departman} İade Etti · {not} · Bakiye {Para(k.Borc - k.Alacak)} ₺", kullanici, k.Gonderen, "Yüksek");
                    return (true, $"{kod} {h.HesapAdi}: {a.Departman} iade etti; düzeltme {k.Gonderen} üzerinde.");
                }
                a.Durum = "Onaylandı"; bool son = i == k.Adimlar.Count - 1; k.AdimZamani = t;
                k.Gecmis.Add(new MzLog { Zaman = t, Kullanici = kullanici, Islem = "Departman Onayladı", Aciklama = adim + (not != "" ? " · " + not : "") });
                if (son) { k.Durum = "Muhasebe Onayında"; k.Gecmis.Add(new MzLog { Zaman = t, Kullanici = kullanici, Islem = "Muhasebe Onayına Geçti", Aciklama = $"Departman Onayları Tamam · {k.Adimlar.Count} Adım · Bakiye {Para(k.Borc - k.Alacak)} ₺" }); }
                Kaydet();
                // bu adımın görevi tamamlanır, sıradaki adımın (en sonda Muhasebe) görevi açılır
                GorevMerkezi.KaynakTamamla(GK, GorevAnahtar(sirket, donem, kod), adim + (not != "" ? " · " + not : ""), kullanici); AdimGorevAc(k, sirket, donem, i + 1);
                return (true, son ? $"{kod} {h.HesapAdi}: departman onayları tamamlandı; muhasebe onayı bekleniyor." : $"{kod} {h.HesapAdi}: {a.Departman} onayladı; sıradaki {k.Adimlar[i + 1].Departman}.");
            }
        }
        public static (bool Ok, string Mesaj) DuzeltmeIste(Baglam b, string sirket, string donem, string kod, string atanan, string not, string kullanici)
        {
            if (!DonemGecerli(donem)) return (false, "Dönem geçersiz."); var h = Kebirler(b).FirstOrDefault(x => x.HesapKodu == kod); if (h == null) return (false, "Hesap bulunamadı.");
            if (string.IsNullOrWhiteSpace(atanan)) return (false, "İlgili kişiyi seçin."); if (string.IsNullOrWhiteSpace(not)) return (false, "Ne düzeltileceğini yazın."); var (hB, hA) = DonemTutar(b, h, donem);
            lock (Kilit)
            {
                var d = Yukle(); var k = OnayKaydi(d, sirket, donem, h); var t = DateTime.Now;
                if (k.Durum.EndsWith("Onayında")) GorevMerkezi.KaynakIptal(GK, GorevAnahtar(sirket, donem, kod), "Düzeltme İstendi · Onay Akışı Kapandı", kullanici);
                k.Borc = hB; k.Alacak = hA; k.Durum = "Düzeltme Bekliyor"; k.Atanan = atanan.Trim(); k.Not = not.Trim(); k.Kullanici = kullanici; k.Zaman = t; k.Adimlar.Clear(); k.Gonderen = "";
                k.Gecmis.Add(new MzLog { Zaman = t, Kullanici = kullanici, Islem = "Düzeltme İstendi", Aciklama = $"{k.Atanan} · {k.Not}" }); Kaydet();
                // 8 Ara 2026 — Görev, Bildirim ve Talep Merkezi: düzeltme isteği merkezde görev olur (atanan kişi görevden bu sekmeye gelir; kapatılınca talebi oluşturanın onayına düşer)
                GorevMerkezi.KaynakAc("Mizan", GorevAnahtar(sirket, donem, kod), "Düzeltme", sirket, "Finansal Mizan Raporu · Ay Sonu Onayı", OnayUrl(sirket, donem, kod), $"{kod} {h.HesapAdi} · {DonemAd(donem)} Bakiye Düzeltmesi", $"{k.Not} · Bakiye {Para(hB - hA)} ₺", kullanici, k.Atanan, "Yüksek");
            }
            return (true, $"{kod} {h.HesapAdi}: düzeltme isteği {atanan.Trim()} adına kaydedildi; Görev Merkezi'nde izlenir.");
        }
        static string GorevAnahtar(string sirket, string donem, string kod) => $"{sirket}|{donem}|{kod}";
        // ---- 8 Ara 2026 (kullanıcı, "Departmana Gönder" sonrası: "görevlere düşmüyor, seçiyorum"): onay akışının SIRADAKİ adımı Görev Merkezi'nde görevdir (kaynak "MizanOnay", anahtar şirket|dönem|hesap).
        //   Kişi seçildiyse kişiye, seçilmediyse departmana (merkezdeki birim) atanır; adım onaylanınca görev tamamlanır ve sıradaki adımın görevi açılır, en sonda Muhasebe. İade → görev kapanır, düzeltme görevi gönderene düşer.
        //   Akış geri çekilirse / düzeltme istenirse açık görev iptal olur. Görev bağlantısı Ay Sonu Onayı sekmesini hesabın Muavin Detayı ile açar.
        const string GK = "MizanOnay";
        /// <summary>Departman onayına eklenebilen belgeler (8 Ara 2026, kullanıcı: "Dönem Takibi · Son 12 Ay'da belge seçenekleri: Cari Bakiye Bildirimi · Cari Mutabakat Talebi · Cari Ekstre · Muavin Detayı; birden fazla seçilebilmeli, ön izleme yapılabilmeli").
        /// Hesap bazında üretilir (kebir hesabın dönem bakiyesi · hareketleri); görevde bağlantı olarak durur ve Ay Sonu Onayı ekranında aynı belgeyle açılır.</summary>
        public static readonly string[] OnayBelgeler = { "Cari Bakiye Bildirimi", "Cari Mutabakat Talebi", "Cari Ekstre", "Muavin Detayı" };
        public static readonly string[] OnayTalepTurleri = { "Departman Onayı", "Mutabakat Talebi", "İnceleme", "Düzeltme", "Bilgi Talebi" };
        static string DbAnahtar(string sirket) => OrnekVeri.Sirketler.FirstOrDefault(s => s.Display == sirket)?.DbKey ?? "";
        static string OnayUrl(string sirket, string donem, string kod, string belge = null)
        {
            string db = DbAnahtar(sirket), u = "/Rapor28?sekme=onay" + (db == "" ? "" : "&db=" + Uri.EscapeDataString(db)) + "&donem=" + donem;
            return u + (belge == null || belge == "Muavin Detayı" ? "&muavin=" + Uri.EscapeDataString(kod) : "&hesap=" + Uri.EscapeDataString(kod) + "&belge=" + Uri.EscapeDataString(belge));
        }
        static string MerkezBirim(string departman) => departman == "Üretim Ve Kalite" ? "Üretim" : departman;
        /// <summary>i: adım sırası (0 tabanlı); i ≥ adım sayısı → son onay (Muhasebe).</summary>
        static void AdimGorevAc(MzOnay k, string sirket, string donem, int i)
        {
            bool muh = i >= k.Adimlar.Count; var a = muh ? null : k.Adimlar[i];
            string atanan = muh ? "Muhasebe" : !string.IsNullOrEmpty(a.Kisi) ? a.Kisi : MerkezBirim(a.Departman);
            string adim = muh ? $"Son Onay · Muhasebe · {k.Adimlar.Count} Departman Onayı Tamam" : $"Adım {i + 1} / {k.Adimlar.Count} · {AdimAd(a.Departman, a.Kisi)} · Ardından {(i + 1 < k.Adimlar.Count ? k.Adimlar[i + 1].Departman : "Muhasebe")}";
            GorevMerkezi.KaynakAc(GK, GorevAnahtar(sirket, donem, k.HesapKodu), string.IsNullOrEmpty(k.TalepTur) ? "Departman Onayı" : k.TalepTur, sirket, "Finansal Mizan Raporu · Ay Sonu Onayı", OnayUrl(sirket, donem, k.HesapKodu),
                $"{k.HesapKodu} {k.HesapAdi} · {DonemAd(donem)} Mizan Bakiye Onayı" + (muh ? " · Muhasebe" : ""), $"{adim} · Bakiye {Para(k.Borc - k.Alacak)} ₺{(string.IsNullOrEmpty(k.Not) ? "" : " · " + k.Not)}", string.IsNullOrEmpty(k.Gonderen) ? k.Kullanici : k.Gonderen, atanan,
                string.IsNullOrEmpty(k.Oncelik) ? "Normal" : k.Oncelik, k.Termin.HasValue && k.Termin.Value.Date >= DateTime.Today ? k.Termin : null, (k.Belgeler ?? new List<string>()).Select(x => (x, OnayUrl(sirket, donem, k.HesapKodu, x))).ToList());
        }
        /// <summary>Görev Merkezi'nde "Onaya Sun": sıradaki departman adımının ya da muhasebenin onayı burada verilir (kurallar ekrandakiyle aynı).</summary>
        public static (bool, string) OnayMerkez(string sirket, string donem, string kod, string not, string kullanici, string karar = "Onay")
        {
            string durum; lock (Kilit) durum = Yukle().Onaylar.FirstOrDefault(x => x.Sirket == sirket && x.Donem == donem && x.HesapKodu == kod)?.Durum ?? "";
            if (durum == "Departman Onayında") return OnayAdim(Ac(), sirket, donem, kod, karar, not, kullanici);
            if (durum == "Muhasebe Onayında" && karar == "İade") return (false, "Muhasebe adımında ret yerine Mizan › Ay Sonu Onayı ekranında \"Düzeltme İste\" kullanılır.");
            if (durum == "Muhasebe Onayında") return Onayla(Ac(), sirket, donem, new List<string> { kod }, not, kullanici);
            return (false, "Hesap onay akışında değil; Mizan › Ay Sonu Onayı ekranını açın.");
        }
        /// <summary>Onay akışında bekleyen ama merkezde açık görevi olmayan hesapların görevini açar (bağlantı eklenmeden önce gönderilenler). Görev Merkezi süreç başına bir kez çağırır.</summary>
        public static void GorevEsitle()
        {
            try
            {
                lock (Kilit)
                    foreach (var k in Yukle().Onaylar.Where(x => x.Durum == "Departman Onayında" || x.Durum == "Muhasebe Onayında"))
                    {
                        if (GorevMerkezi.KaynakAcikMi(GK, GorevAnahtar(k.Sirket, k.Donem, k.HesapKodu))) continue;
                        AdimGorevAc(k, k.Sirket, k.Donem, k.Durum == "Muhasebe Onayında" ? k.Adimlar.Count : Math.Max(0, k.Adimlar.FindIndex(x => x.Durum != "Onaylandı")));
                    }
            }
            catch (Exception ex) { Console.WriteLine("[Mizan] onay görevleri eşitlenemedi: " + ex.Message); }
        }
        /// <summary>Düzeltme bekleyen hesap onaylandı / akışa gönderildi / istek kapatıldı: merkezdeki görev onaya düşer (işlemi talebi oluşturan yaptıysa tamamlanır).</summary>
        static void GorevKapandi(string sirket, string donem, string kod, string not, string kullanici) => GorevMerkezi.KaynakSunuldu("Mizan", GorevAnahtar(sirket, donem, kod), not, kullanici);
        /// <summary>Görev merkezde onaylandı: hesap hâlâ "Düzeltme Bekliyor" ise istek kapatılır ve hesap ay sonu onayına hazır hâle döner (onaylı ya da akıştaki hesaba dokunulmaz).</summary>
        public static (bool Ok, string Mesaj) DuzeltmeKapat(string sirket, string donem, string kod, string not, string kullanici)
        {
            lock (Kilit)
            {
                var d = Yukle(); var k = d.Onaylar.FirstOrDefault(x => x.Sirket == sirket && x.Donem == donem && x.HesapKodu == kod); if (k == null || k.Durum != "Düzeltme Bekliyor") return (false, "Kapatılacak düzeltme isteği yok.");
                var t = DateTime.Now; k.Durum = "Onay Bekliyor"; k.Atanan = ""; k.Kullanici = kullanici; k.Zaman = t; k.Not = (not ?? "").Trim();
                k.Gecmis.Add(new MzLog { Zaman = t, Kullanici = kullanici, Islem = "Düzeltme Tamamlandı", Aciklama = "Görev Merkezi · " + k.Not }); Kaydet();
                return (true, $"{kod}: düzeltme isteği kapatıldı.");
            }
        }
        public static (bool Ok, string Mesaj) OnayGeriAl(string sirket, string donem, string kod, string not, string kullanici)
        {
            lock (Kilit)
            {
                var d = Yukle(); var k = d.Onaylar.FirstOrDefault(x => x.Sirket == sirket && x.Donem == donem && x.HesapKodu == kod); if (k == null || k.Durum == "Onay Bekliyor") return (false, "Geri alınacak kayıt yok.");
                var t = DateTime.Now; string eski = k.Durum; k.Durum = "Onay Bekliyor"; k.Atanan = ""; k.Kullanici = kullanici; k.Zaman = t; k.Not = (not ?? "").Trim(); k.Adimlar.Clear(); k.Gonderen = "";
                if (eski == "Düzeltme Bekliyor") GorevKapandi(sirket, donem, kod, "Düzeltme İsteği Kapatıldı" + (k.Not == "" ? "" : " · " + k.Not), kullanici);
                if (eski.EndsWith("Onayında")) GorevMerkezi.KaynakIptal(GK, GorevAnahtar(sirket, donem, kod), "Onay Akışı Geri Çekildi" + (k.Not == "" ? "" : " · " + k.Not), kullanici);
                k.Gecmis.Add(new MzLog { Zaman = t, Kullanici = kullanici, Islem = eski == "Onaylandı" ? "Onay Geri Alındı" : eski.EndsWith("Onayında") ? "Akış Geri Çekildi" : "Düzeltme İsteği Kapatıldı", Aciklama = k.Not }); Kaydet();
                return (true, $"{kod}: {(eski == "Onaylandı" ? "onay geri alındı" : eski.EndsWith("Onayında") ? "onay akışı geri çekildi" : "düzeltme isteği kapatıldı")}.");
            }
        }

        // ---------------- (5) mutabakat ----------------
        /// <summary>Departman mutabakatı: kebir hesap → departman. Eşleme ve varsayılan kişi (yalnız kasa / banka) benim varsayımım; kişi gönderim penceresinde seçilir.</summary>
        static readonly (string Kod, string Departman, string Kisi)[] DepartmanHesap = { ("100", "Finans", "Berk Berberoğlu"), ("102", "Finans", "Ahmet Özkan"), ("153", "Depo · Stok", ""), ("191", "Muhasebe", ""), ("391", "Muhasebe", ""), ("600", "Satış", ""), ("770", "İnsan Kaynakları", "") };
        class MutSatir { public string Kod, Ad, Tip, HesapKodu, Sirket, Departman, KimeAd, KimeEposta, KimeCep = "", Es; public decimal Bakiye, CariBakiye; public bool Tanimsiz; public List<(string Ad, string Eposta, string Rol)> Ilgili = new List<(string, string, string)>(); public List<MtKisi> Kisiler = new List<MtKisi>(); public MtCari C; public DateTime? SonMutabakat; }
        static List<MutSatir> MutSatirlar(Baglam b)
        {
            var l = new List<MutSatir>();
            foreach (var c in b.Cariler)
            {
                var k = c.Kart; var (hb, ha) = CariHesap(b, c); bool tanimsiz = EkstreKarsilastirmaOrnek.HesapTanimsiz(c.CariKodu); MtKisi kisi; decimal cb; DateTime? son; List<MtKisi> kisiler;
                lock (MutabakatOrnek.Kilit) { kisiler = c.Kisiler.ToList(); kisi =c.Kisiler.FirstOrDefault(x => x.MutabakatYetkilisi && !string.IsNullOrWhiteSpace(x.Eposta)) ?? c.Kisiler.FirstOrDefault(x => x.AnaYetkili && !string.IsNullOrWhiteSpace(x.Eposta)) ?? c.Kisiler.FirstOrDefault(x => !string.IsNullOrWhiteSpace(x.Eposta)); cb = c.BakiyeTl; son = c.SonMutabakat; }
                var s = new MutSatir { Kod = c.CariKodu, Ad = k.KisaAd, Tip = k.KartTipi, HesapKodu = tanimsiz ? "" : EkstreKarsilastirmaOrnek.HesapKodu(k), Sirket = k.Sirket, Bakiye = tanimsiz ? cb : hb - ha, CariBakiye = cb, Tanimsiz = tanimsiz, KimeAd = kisi?.AdSoyad ?? k.Yetkili ?? "", KimeEposta = kisi?.Eposta ?? k.Eposta ?? "", KimeCep = (kisi?.CepTelefonu ?? "").Trim(), Kisiler = kisiler, Es = k.Rol == "Çift Rol" ? (k.EsCariKodu ?? "") : "", C = c, SonMutabakat = son };
                foreach (var t in MutabakatOrnek.Temsilciler(k)) s.Ilgili.Add((t, Eposta(b, t), MutabakatOrnek.TemsilciRolu(t)));
                l.Add(s);
            }
            // 8 Ara 2026 (kullanıcı: "Ay Sonu Onayı'nda olan hesapları ayrıca mutabakat sekmesinde yazma, KASA BANKALAR gibi"): departman satırları (100 Kasa, 102 Bankalar, 153, 191, 391, 600, 770) kaldırıldı;
            // bu hesaplar Ay Sonu Onayı › departman onay akışından geçer. Mutabakat yalnız müşteri ve tedarikçi carileridir (DepartmanHesap eşlemesi ve eski departman kayıtları dosyada durur, ekranda yer almaz).
            return l;
        }
        /// <summary>Departman (şirket içi kişi) satırında e-posta kayıtlı değilse bağlantı adressiz açılır; adres posta programında yazılır (Konsolide İK Paneli'nde personel e-postaları boş). Caride e-posta yoksa bağlantı yok.</summary>
        static bool KanalVar(MzMutabakat k, string kanal) => string.IsNullOrEmpty(k.Kanal) ? kanal == "E-posta" : k.Kanal.Contains(kanal);   // eski kayıtlarda kanal boş = e-posta
        /// <summary>WhatsApp bağlantısı (wa.me): cihazdaki WhatsApp'ı hazır mesajla açar; gerçek gönderim yok (kullanıcı kendisi gönderir).</summary>
        static string WaLink(MzMutabakat k) => !KanalVar(k, "WhatsApp") || string.IsNullOrWhiteSpace(k.KimeCep) ? "" : "https://wa.me/" + EMutabakatOrnek.WaNumara(k.KimeCep) + "?text=" + Uri.EscapeDataString(k.Metin ?? "");
        static string MailLink(MzMutabakat k) => !KanalVar(k, "E-posta") || (string.IsNullOrWhiteSpace(k.KimeEposta) && k.Tip != "Departman") ? "" : "mailto:" + (k.KimeEposta ?? "").Trim() + "?" + (string.IsNullOrWhiteSpace(k.IlgiliEposta) ? "" : "cc=" + Uri.EscapeDataString(k.IlgiliEposta) + "&") + "subject=" + Uri.EscapeDataString(k.Konu ?? "") + "&body=" + Uri.EscapeDataString(k.Metin ?? "");
        static object MutKayitDto(MzMutabakat k) => k == null ? null : new
        {
            id = k.Id, durum = k.Durum, zaman = Z(k.Zaman), gonderen = k.Gonderen, kime = k.Kime, kimeEposta = k.KimeEposta, ilgili = k.Ilgili, ilgiliEposta = k.IlgiliEposta, mailLink = MailLink(k), waLink = WaLink(k), kimeCep = k.KimeCep ?? "", kanal = string.IsNullOrEmpty(k.Kanal) ? "E-posta" : k.Kanal, belgeler = k.Belgeler ?? "", aralik = k.Aralik ?? "", bakiyeTip = string.IsNullOrEmpty(k.BakiyeTip) ? "T" : k.BakiyeTip, not = k.Not, belgeNo = k.BelgeNo, tekrar = k.Tekrar, bakiye = k.Bakiye,
            bekleyenGun = k.Durum == "Hazırlandı" || k.Durum == "Gönderildi" ? (int?)(DateTime.Now - (k.GonderimZamani ?? k.Zaman)).Days : null, gecmis = k.Gecmis.Select(LogDto).ToList(),
            // 8 Ara 2026: dört durumlu özet + karşı taraf yanıtı (açıklama ayrı alan; mutabık değilse karşı tarafın bakiyesi ve fark = bildirilen − karşı taraf)
            ozet = MutOzetDurum(k), donem = k.Donem, donemAd = DonemAd(k.Donem), gonderimZamani = k.GonderimZamani.HasValue ? Z(k.GonderimZamani.Value) : "", yanitZamani = k.YanitZamani.HasValue ? Z(k.YanitZamani.Value) : "",
            yanitAciklama = !string.IsNullOrEmpty(k.YanitAciklama) ? k.YanitAciklama : (k.Durum == "Mutabık" || k.Durum == "Mutabık Değil") && string.IsNullOrEmpty(k.YanitKaynak) ? (k.Not ?? "") : "",
            karsiBakiye = k.KarsiBakiye, fark = k.KarsiBakiye.HasValue ? Math.Round(k.Bakiye - k.KarsiBakiye.Value, 2) : (decimal?)null, yanitKisi = k.YanitKisi ?? "", yanitKaynak = k.YanitKaynak ?? ""
        };
        /// <summary>Kaydın dört durumlu özeti (kullanıcı, 8 Ara 2026: "Mutabık · Mutabık Değil · Yanıt Bekleniyor · Gönderilmedi"): Gönderildi = Yanıt Bekleniyor;
        /// kayıt yoksa, hazırlanıp bağlantısı açılmadıysa (Hazırlandı) ya da gönderilemediyse = Gönderilmedi.</summary>
        static string MutOzetDurum(MzMutabakat k) => k == null ? "Gönderilmedi" : k.Durum == "Mutabık" || k.Durum == "Mutabık Değil" ? k.Durum : k.Durum == "Gönderildi" ? "Yanıt Bekleniyor" : "Gönderilmedi";
        static List<string> SonAylar() => Enumerable.Range(0, 12).Reverse().Select(i => DateTime.Today.AddMonths(-i).ToString("yyyy-MM")).ToList();
        // ---- 7 Ara 2026 (kullanıcı: "Mutabakat sekmesi [Yurt Dışı Satış CRM süzgeç çubuğu gibi] filtrelenebilir gelsin, işlem tipi de önemli; [Tahsilat › Toplu Müşteri İletişimi gibi] detaylı olsun, toplu gönderilebilsin")
        // Her satırda işlem tipi kırılımı (R / X / işlem tipi boş), cari kart süzgeç alanları ve kayıtlı kişiler; gönderim penceresi: kanal (E-posta · WhatsApp), ekler, dönem, bildirilecek bakiye türü, ek not, önizleme.
        public static readonly string[] MutBelgeler = { "Cari Bakiye Bildirimi", "Cari Mutabakat Talebi", "Cari Ekstre", "Muavin Detayı" };   // 8 Ara 2026 (kullanıcı): Muavin Detayı eklendi — muhasebe hesabının fiş satırları (hesap, fişi oluşturan, çek / vade bilgisiyle)   // 7 Ara 2026 (kullanıcı: "işlem tipi ayrı seçilsin"): X / R Ekstresi kartları kalktı; işlem tipi ve belge düzeni (ortak / ayrı) ayrı seçilir
        class MutOzet { public decimal T, R, X, Bos, DevirT, DevirR, DevirX, DBorc, DAlacak; public int N, NR, NX; }
        /// <summary>Satırın hareketleri: muhasebe hesabı (muavin); hesabı tanımsız caride cari ekstre satırları (TL karşılığı).</summary>
        static List<MzSatir> MutHareket(Baglam b, MutSatir s)
        {
            if (s.Tip == "Departman" || !s.Tanimsiz) return Satirlar(b, s.HesapKodu);
            List<EkSatir> cs; lock (MutabakatOrnek.Kilit) cs = EkstreKarsilastirmaOrnek.CariSatirlari(s.C, DateTime.MinValue, DateTime.MaxValue);
            return cs.Select(x => new MzSatir { YevNo = x.Fis ?? "", HesapKodu = s.Kod, HesapAdi = s.Ad, Tur = x.Tip, Ref = x.Belge, Aciklama = x.Aciklama, IslemTipi = x.IslemTipi, Tarih = x.Tarih, Borc = x.Borc, Alacak = x.Alacak, Pb = "TL", CariKodu = s.Kod }).ToList();
        }
        /// <summary>Aralık özeti: bit tarihine kadar bakiye (T / R / X / işlem tipi boş), bas öncesi devir, aralıktaki hareket sayısı ve borç / alacak toplamı.</summary>
        static MutOzet Ozetle(List<MzSatir> l, DateTime bas, DateTime bit)
        {
            var o = new MutOzet();
            foreach (var x in l)
            {
                if (x.Tarih.Date > bit) continue; decimal v = x.Borc - x.Alacak; string t = RX(x.IslemTipi);
                o.T += v; if (t == "R") o.R += v; else if (t == "X") o.X += v; else o.Bos += v;
                if (x.Tarih.Date < bas) { o.DevirT += v; if (t == "R") o.DevirR += v; else if (t == "X") o.DevirX += v; }
                else { o.N++; if (t == "R") o.NR++; else if (t == "X") o.NX++; o.DBorc += x.Borc; o.DAlacak += x.Alacak; }
            }
            return o;
        }
        

        /// <summary>İşlem tipi kümesi: Y (yevmiye) R ile birlikte sayılır (kullanıcı, 7 Ara 2026: "x ve r + y = R").</summary>
        static string RX(string t) => t == "Y" ? "R" : (t ?? "");
        /// <summary>Bildirilecek bakiye türü: T = R + X tek belgede (ortak) · R · X · A = R ve X ayrı ayrı. İşlem tipi seçimi gelmediyse (eski çağrı) BakiyeTip alanı geçerlidir.</summary>
        static string BakiyeTipi(MzGonderim g)
        {
            var t = (g?.IslemTipleri ?? new List<string>()).Where(x => x == "R" || x == "X").Distinct().ToList();
            if (t.Count == 0) return g?.BakiyeTip == "R" ? "R" : g?.BakiyeTip == "X" ? "X" : "T";
            return t.Count == 1 ? t[0] : g.BelgeDuzeni == "ayri" ? "A" : "T";
        }
        static string BakiyeTuruAd(string tip) => tip == "R" ? "R Bakiyesi" : tip == "X" ? "X Bakiyesi" : tip == "A" ? "R Ve X Bakiyeleri Ayrı" : "Toplam Bakiye · R + X";
        static decimal Bildirilecek(MutOzet o, string tip) => tip == "R" ? o.R : tip == "X" ? o.X : o.T;
        static string Yon(decimal v) => v > 0 ? "BORÇ" : v < 0 ? "ALACAK" : "SIFIR";
        /// <summary>Gönderilecek belgelerin adları: seçilen her belge türü işlem tipi düzenine göre çoğalır (ayrı düzende R ve X için iki belge).</summary>
        static List<string> BelgeAdlari(MzGonderim g, string tip) => (g?.Belgeler ?? new List<string>()).SelectMany(x => tip == "A" ? new[] { x + " · R", x + " · X" } : new[] { x + (tip == "T" ? " · R + X" : " · " + tip) }).ToList();
        /// <summary>Gönderim dönemi: Aylık (seçili ay) · Son 3 / 6 Aylık · Yıllık (seçili ayda biten 12 ay) · Özel Tarih Aralığı · Güncel Bakiye (bugüne kadar bütün hareketler).</summary>
        static (DateTime Bas, DateTime Bit, string Ad) Aralik(string donem, MzGonderim g)
        {
            DateTime ds = DonemSonu(donem), db = DonemBas(donem); string t = g?.DonemTur ?? "aylik";
            if (t == "guncel") return (DateTime.MinValue, DateTime.Today, "Güncel Bakiye · " + DateTime.Today.ToString("dd.MM.yyyy") + " İtibarıyla");
            if (t == "ozel" && DateTime.TryParseExact(g.Bas, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var a) && DateTime.TryParseExact(g.Bit, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var z) && a <= z) return (a, z, $"{a:dd.MM.yyyy} – {z:dd.MM.yyyy}");
            int ay = t == "son3" ? 3 : t == "son6" ? 6 : t == "yillik" ? 12 : 1; var bs = db.AddMonths(1 - ay);
            return (bs, ds, ay == 1 ? DonemAd(donem) : $"{bs:dd.MM.yyyy} – {ds:dd.MM.yyyy}");
        }
        /// <summary>Alıcı: caride seçilen kayıtlı kişi (yoksa mutabakat yetkilisi); departmanda seçilen personel (e-postası Konsolide İK Paneli'nden, cep kayıtlı değil).</summary>
        static (string Ad, string Eposta, string Cep) Alici(Baglam b, MutSatir s, string kime)
        {
            if (s.Tip == "Departman") { string ad = string.IsNullOrWhiteSpace(kime) ? (s.KimeAd ?? "") : kime.Trim(); return (ad, ad == "" ? "" : Eposta(b, ad), ""); }
            var k = string.IsNullOrWhiteSpace(kime) ? null : s.Kisiler.FirstOrDefault(x => x.AdSoyad == kime.Trim());
            return k != null ? (k.AdSoyad ?? "", (k.Eposta ?? "").Trim(), (k.CepTelefonu ?? "").Trim()) : (s.KimeAd ?? "", (s.KimeEposta ?? "").Trim(), s.KimeCep ?? "");
        }
        /// <summary>Kanal uygunluğu: seçilen kanallardan en az biri kullanılabiliyorsa Hazır (eksik kanal neden olarak yazılır).</summary>
        static (string Durum, string Neden, bool Ep, bool Wa) GonderimDurum(MutSatir s, (string Ad, string Eposta, string Cep) a, bool ep, bool wa)
        {
            if (s.Tip == "Departman" && string.IsNullOrWhiteSpace(a.Ad)) return ("Kişi Seçin", "Departman satırında alıcı seçilmedi", false, false);
            if (!ep && !wa) return ("Kanal Seçin", "E-posta ya da WhatsApp seçin", false, false);
            bool epOk = ep && (!string.IsNullOrWhiteSpace(a.Eposta) || s.Tip == "Departman"), waOk = wa && !string.IsNullOrWhiteSpace(a.Cep);
            if (!epOk && !waOk) return ("Gönderilemez", ep && wa ? "E-posta ve cep yok" : ep ? "E-posta yok" : "Cep yok", false, false);
            return ("Hazır", ep && !epOk ? "E-posta yok · yalnız WhatsApp" : wa && !waOk ? "Cep yok · yalnız e-posta" : "", epOk, waOk);
        }
        static string HesapAdi(MutSatir s) => s.Tip == "Departman" ? $"{s.Kod} {s.Ad}" : $"{(s.HesapKodu != "" ? s.HesapKodu : s.Kod)} {s.C.Kart.ResmiUnvan}";
        /// <summary>yanitUrl: karşı tarafın yanıt sayfası (boş = önizleme; bağlantı gönderimde oluşur). Mesaja "Mutabıkız" / "Mutabık Değiliz" bağlantıları olarak eklenir; bağlantı seçimi hazır getirir, yanıt sayfadaki Gönder ile kaydolur
        /// (posta tarayıcılarının bağlantıyı kendiliğinden açması yanıt sayılmasın diye).</summary>
        static string Metin(string sablon, MutSatir s, string sirket, string kime, DateTime bit, MutOzet o, string tip, MzGonderim g, string kullanici, string yanitUrl = "")
        {
            decimal bakiye = Bildirilecek(o, tip); var adlar = BelgeAdlari(g, tip); if (bit > DateTime.Today) bit = DateTime.Today;   // açık ayda "itibarıyla" tarihi bugündür
            sablon = sablon.Replace("{yanit}", string.IsNullOrEmpty(yanitUrl) ? "\n✅ Mutabıkız: (bağlantı gönderimde oluşur)\n❌ Mutabık Değiliz: (bağlantı gönderimde oluşur)" : $"\n✅ Mutabıkız: {yanitUrl}&y=m\n❌ Mutabık Değiliz: {yanitUrl}&y=d");
            if (tip == "A") sablon = sablon.Replace("{bakiye} ₺ {yon}", $"R {Para(Math.Abs(o.R))} ₺ {Yon(o.R)} · X {Para(Math.Abs(o.X))} ₺ {Yon(o.X)}");   // ayrı düzen: iki bakiye ayrı yazılır
            string ekler = adlar.Count > 0 ? "\n\nEkler: " + string.Join(", ", adlar) : "", not = string.IsNullOrWhiteSpace(g.EkNot) ? "" : "\n\nNot: " + g.EkNot.Trim();
            return sablon.Replace("{yetkili}", string.IsNullOrWhiteSpace(kime) ? "Yetkili" : kime).Replace("{sirket}", s.Tip == "Departman" ? sirket : s.Sirket).Replace("{tarih}", bit.ToString("dd.MM.yyyy")).Replace("{hesap}", HesapAdi(s))
                .Replace("{bakiye}", Para(Math.Abs(bakiye))).Replace("{yon}", Yon(bakiye)).Replace("{bakiyeTuru}", BakiyeTuruAd(tip)).Replace("{ekler}", ekler).Replace("{not}", not).Replace("{gonderen}", kullanici);
        }
        static object KisiDto(MtKisi x) => new { ad = x.AdSoyad ?? "", unvan = x.Unvan ?? "", eposta = (x.Eposta ?? "").Trim(), cep = (x.CepTelefonu ?? "").Trim(), ana = x.AnaYetkili, mutabakat = x.MutabakatYetkilisi };

        /// <summary>8 Ara 2026 (kullanıcı: "Mutabakat sekmesini de aylık takip edilebilir bir yapıda düzenleyelim; hangi müşteri veya tedarikçi ile hangi aylarda mutabakat yapıldığını tek ekran üzerinden takip edebilelim"):
        /// satırlar seçili AYIN kaydını ve dönem sonu bakiyesini taşır (kapanmış ayda dönem sonundan sonraki hareketler düşülür); aylar = carinin son 12 aydaki durumu; takip = ay bazında sayılar.</summary>
        public static object MutabakatVeri(Baglam b, string sirket, string donem)
        {
            List<MzMutabakat> tum; lock (Kilit) tum = Yukle().Mutabakatlar.Where(x => x.Sirket == sirket && x.Tip != "Departman").ToList();
            var son = tum.GroupBy(x => (x.Kod, x.Donem)).ToDictionary(g => g.Key, g => g.OrderByDescending(x => x.Id).First());
            var aylar = SonAylar(); var ds = DonemSonu(donem); bool kapali = ds < DateTime.Today; var hepsi = MutSatirlar(b);
            var satirlar = hepsi.Select(s =>
            {
                son.TryGetValue((s.Kod, donem), out var k); var hr = MutHareket(b, s); var o = Ozetle(hr, DateTime.MinValue, ds); var kt = s.C.Kart; decimal bakiye = s.Bakiye, cari = s.CariBakiye;
                List<EkSatir> cs; lock (MutabakatOrnek.Kilit) cs = EkstreKarsilastirmaOrnek.CariSatirlari(s.C, DateTime.MinValue, DateTime.MaxValue);
                decimal cr = cs.Where(x => x.Tarih.Date <= ds && RX(x.IslemTipi) == "R").Sum(x => x.Borc - x.Alacak), cx = cs.Where(x => x.Tarih.Date <= ds && x.IslemTipi == "X").Sum(x => x.Borc - x.Alacak);
                if (kapali) { bakiye -= hr.Where(x => x.Tarih.Date > ds).Sum(x => x.Borc - x.Alacak); cari -= cs.Where(x => x.Tarih.Date > ds).Sum(x => x.Borc - x.Alacak); }
                return (object)new
                {
                    kod = s.Kod, ad = s.Ad, tip = s.Tip, hesapKodu = s.HesapKodu, sirket = s.Sirket, departman = "", bakiye, cariBakiye = cari, fark = Math.Round(bakiye - cari, 2), tanimsiz = s.Tanimsiz,
                    // işlem tipi kırılımı: mizan (muavin) ve cari ekstre tarafı ayrı; bakiyeBos = işlem tipi yazılmamış fişlerin bakiyesi
                    bakiyeR = o.R, bakiyeX = o.X, bakiyeBos = o.Bos, hareket = o.N, hareketR = o.NR, hareketX = o.NX, cariR = cr, cariX = cx,
                    kime = s.KimeAd, kimeEposta = s.KimeEposta, kimeCep = s.KimeCep ?? "", kisiler = s.Kisiler.Select(KisiDto).ToList(),
                    kart = new { ulke = kt?.Ulke ?? "", bolge = kt?.Bolge ?? "", sinif = kt?.Sinif ?? "", iliski = kt?.IliskiDurumu ?? "", rol = kt?.Rol ?? "", durum = kt?.Durum ?? "", vadeSarti = kt?.VadeSarti ?? "" },
                    ilgili = s.Ilgili.Select(i => new { ad = i.Ad, eposta = i.Eposta, rol = i.Rol }).ToList(), es = s.Es, sonMutabakat = s.SonMutabakat?.ToString("yyyy-MM-dd") ?? "", kayit = MutKayitDto(k),
                    aylar = aylar.Select(d => { son.TryGetValue((s.Kod, d), out var a); return new { donem = d, ozet = MutOzetDurum(a), durum = a?.Durum ?? "", id = a?.Id ?? 0 }; }).ToList()
                };
            }).ToList();
            var kodlar = new HashSet<string>(hepsi.Select(x => x.Kod));
            var takip = aylar.Select(d =>
            {
                var l = son.Where(x => x.Key.Donem == d && kodlar.Contains(x.Key.Kod)).Select(x => MutOzetDurum(x.Value)).ToList(); int m = l.Count(x => x == "Mutabık"), dg = l.Count(x => x == "Mutabık Değil"), bk = l.Count(x => x == "Yanıt Bekleniyor");
                return (object)new { donem = d, ad = DonemAd(d), mutabik = m, degil = dg, bekleyen = bk, gonderilmedi = hepsi.Count - m - dg - bk, toplam = hepsi.Count, kapandi = DonemSonu(d) < DateTime.Today };
            }).ToList();
            return new { satirlar, takip, sablon = Sablon_, belgeler = MutBelgeler };
        }
        /// <summary>Bir carinin mutabakat arşivi: son 12 ay + daha eski kayıtlı aylar; her ayın gönderimleri (kanal, alıcı, mesaj), yanıtı (açıklama, karşı taraf bakiyesi, fark) ve işlem geçmişi. Kayıtlar silinmez.</summary>
        public static object MutabakatArsiv(Baglam b, string sirket, string kod)
        {
            var c = b.Cariler.FirstOrDefault(x => x.CariKodu == kod); if (c == null) return new { success = false, message = "Cari bulunamadı." };
            List<MzMutabakat> l; lock (Kilit) l = Yukle().Mutabakatlar.Where(x => x.Sirket == sirket && x.Kod == kod && x.Tip != "Departman").OrderByDescending(x => x.Id).ToList();
            var ay = SonAylar(); var hepsi = l.Select(x => x.Donem).Where(d => !ay.Contains(d) && DonemGecerli(d)).Distinct().OrderBy(d => d).Concat(ay).ToList();
            return new
            {
                success = true, kod, ad = c.Kart.KisaAd, tip = c.Kart.KartTipi, unvan = c.Kart.ResmiUnvan ?? "", toplamKayit = l.Count,
                aylar = hepsi.Select(d => new { donem = d, ad = DonemAd(d), kayitlar = l.Where(x => x.Donem == d).Select(k => new { kayit = MutKayitDto(k), konu = k.Konu ?? "", metin = k.Metin ?? "", jeton = k.YanitJeton ?? "" }).ToList() }).ToList()
            };
        }
        const string Sablon_ = "Sayın {yetkili},\n\n{sirket} kayıtlarına göre {tarih} tarihi itibarıyla {hesap} hesabı {bakiye} ₺ {yon} bakiye vermektedir ({bakiyeTuru}).{ekler}{not}\n\nKayıtlarınızla karşılaştırıp mutabık olup olmadığınızı aşağıdaki bağlantılardan birine tıklayarak bildirmenizi rica ederiz:{yanit}\n\nSaygılarımızla,\n{gonderen} · Muhasebe";

        /// <summary>Gönderim penceresinin ön hazırlığı (kayıt yazmaz): seçilen satırlar için alıcı, kanal uygunluğu, dönem hareketi (R / X), dönem sonu bakiyeleri, bildirilecek bakiye ve mesaj metni.</summary>
        public static object MutabakatHazirlik(Baglam b, string sirket, string donem, MzGonderim g, string kullanici)
        {
            g ??= new MzGonderim(); if (!DonemGecerli(donem)) return new { success = false, message = "Dönem geçersiz." };
            var ar = Aralik(donem, g); var hepsi = MutSatirlar(b); string tip = BakiyeTipi(g), sablon = string.IsNullOrWhiteSpace(g.Mesaj) ? Sablon_ : g.Mesaj; g.Kanallar ??= new List<string>(); g.Belgeler = (g.Belgeler ?? new List<string>()).Where(x => MutBelgeler.Contains(x)).Distinct().ToList();
            bool ep = g.Kanallar.Contains("E-posta"), wa = g.Kanallar.Contains("WhatsApp");
            List<MzMutabakat> kayit; lock (Kilit) kayit = Yukle().Mutabakatlar.Where(x => x.Sirket == sirket && x.Donem == donem).ToList();
            decimal tr = 0, tx = 0, tt = 0; var l = new List<object>();
            foreach (var i in g.Kalemler ?? new List<MzMutIstek>())
            {
                var s = hepsi.FirstOrDefault(x => x.Kod == i.Kod); if (s == null) continue;
                var o = Ozetle(MutHareket(b, s), ar.Bas, ar.Bit); var a = Alici(b, s, i.Kime); decimal bk = Bildirilecek(o, tip); tr += o.R; tx += o.X; tt += o.T;
                var d = GonderimDurum(s, a, ep, wa); var k = kayit.Where(x => x.Kod == s.Kod && x.Tip == s.Tip).OrderByDescending(x => x.Id).FirstOrDefault();
                l.Add(new
                {
                    kod = s.Kod, ad = s.Ad, tip = s.Tip, hesapKodu = s.HesapKodu, sirket = s.Tip == "Departman" ? sirket : s.Sirket, departman = s.Departman ?? "",
                    alici = new { ad = a.Ad, eposta = a.Eposta, cep = a.Cep }, ilgili = string.Join(", ", s.Ilgili.Select(x => x.Ad)),
                    hareket = o.N, hareketR = o.NR, hareketX = o.NX, r = o.R, x = o.X, bos = o.Bos, t = o.T, bildirilecek = bk, durum = d.Durum, neden = d.Neden, eposta = d.Ep, whatsapp = d.Wa,
                    sonDurum = k?.Durum ?? "", sonMutabakat = s.SonMutabakat?.ToString("yyyy-MM-dd") ?? "", mesaj = Metin(sablon, s, sirket, a.Ad, ar.Bit, o, tip, g, kullanici)

                });
            }
            return new { success = true, aralik = new { bas = ar.Bas == DateTime.MinValue ? "" : ar.Bas.ToString("yyyy-MM-dd"), bit = ar.Bit.ToString("yyyy-MM-dd"), ad = ar.Ad }, bakiyeTip = tip, bakiyeTuru = BakiyeTuruAd(tip), belgeAdlari = BelgeAdlari(g, tip), satirlar = l, toplam = new { r = tr, x = tx, t = tt } };
        }

        /// <summary>Ek belgenin içeriği (ekranda önizleme; Excel / PDF ekrandaki tablodan alınır): X / R / Cari Ekstre (devir, hareketler, yürüyen bakiye), Cari Bakiye Bildirimi, Cari Mutabakat Talebi.</summary>
        public static object MutabakatBelge(Baglam b, string sirket, string donem, string kod, string kime, string belge, MzGonderim g, string kullanici, string gorunum = "")
        {
            g ??= new MzGonderim(); var s = MutSatirlar(b).FirstOrDefault(x => x.Kod == kod); if (s == null || !DonemGecerli(donem) || !MutBelgeler.Contains(belge)) return new { success = false, message = "Belge hazırlanamadı." };
            var ar = Aralik(donem, g); var h = MutHareket(b, s); var o = Ozetle(h, ar.Bas, ar.Bit); string tip = BakiyeTipi(g); var a = Alici(b, s, kime);
            // gorunum: belgenin gösterdiği işlem tipi — ortak düzende boş (R + X birlikte), tek tipte ya da ayrı düzende "R" / "X"
            bool muavin = belge == "Muavin Detayı", ekstre = belge == "Cari Ekstre" || muavin; string f =tip == "R" || tip == "X" ? tip : tip == "A" ? (gorunum == "X" ? "X" : "R") : "";
            var rows = new List<object>(); decimal devir = 0, tb = 0, ta = 0, yur = 0;
            if (ekstre)
            {
                var fl = h.Where(x => f == "" || RX(x.IslemTipi) == f).OrderBy(x => x.Tarih).ThenBy(x => x.YevNo).ToList();
                devir = fl.Where(x => x.Tarih.Date < ar.Bas).Sum(x => x.Borc - x.Alacak); yur = devir;
                foreach (var x in fl.Where(x => x.Tarih.Date >= ar.Bas && x.Tarih.Date <= ar.Bit))
                {
                    yur += x.Borc - x.Alacak; tb += x.Borc; ta += x.Alacak;
                    rows.Add(new { tarih = x.Tarih.ToString("yyyy-MM-dd"), yevNo = x.YevNo ?? "", tur = x.Tur ?? "", @ref = x.Ref ?? "", aciklama = x.Aciklama ?? "", islemTipi = x.IslemTipi ?? "", borc = x.Borc, alacak = x.Alacak, bakiye = yur, hesapKodu = x.HesapKodu ?? "", hesapAdi = x.HesapAdi ?? "", kullanici = x.Kullanici ?? "", cekNo = x.CekNo ?? "", vade = x.Vade?.ToString("yyyy-MM-dd") ?? "" });
                }
            }
            decimal bk = f == "R" ? o.R : f == "X" ? o.X : o.T;
            return new
            {
                success = true, belge, gorunum = f, belgeAd = belge + (f == "" ? " · R + X" : " · " + f), tur = muavin ? "muavin" : ekstre ? "ekstre" : belge == "Cari Mutabakat Talebi" ? "talep" : "bildirim", kod = s.Kod, ad = s.Ad, hesap = HesapAdi(s), hesapKodu = s.HesapKodu, sirket = s.Tip == "Departman" ? sirket : s.Sirket,
                aralik = ar.Ad, bit = ar.Bit.ToString("yyyy-MM-dd"), devir, toplamBorc = tb, toplamAlacak = ta, kapanis = yur, satirlar = rows, alici = a.Ad, gonderen = kullanici, bakiyeTip = tip, bakiyeTuru = BakiyeTuruAd(f == "" ? "T" : f), bildirilecek = bk,
                ozet = new { r = o.R, x = o.X, bos = o.Bos, t = o.T, devirT = o.DevirT, devirR = o.DevirR, devirX = o.DevirX, donemBorc = o.DBorc, donemAlacak = o.DAlacak, hareket = o.N, hareketR = o.NR, hareketX = o.NX }
            };
        }

        /// <summary>Departman onayına eklenen belgenin içeriği (8 Ara 2026): kebir hesabın dönem ayındaki bakiyesi ve hareketleri — Cari Bakiye Bildirimi · Cari Mutabakat Talebi (devir · dönem hareketi · dönem sonu; R · X · Toplam),
        /// Cari Ekstre ve Muavin Detayı (devir + dönem fişleri + yürüyen bakiye). Gönderim penceresindeki ön izleme ve görevdeki belge bağlantısı (/Rapor28?sekme=onay&amp;hesap=KOD&amp;belge=AD) aynı içeriği açar; biçim MutabakatBelge ile aynıdır.</summary>
        public static object OnayBelge(Baglam b, string sirket, string donem, string kod, string belge)
        {
            if (!DonemGecerli(donem) || !OnayBelgeler.Contains(belge ?? "")) return new { success = false, message = "Belge hazırlanamadı." };
            var mz = b.Mizan.FirstOrDefault(x => x.HesapKodu == kod); if (mz == null) return new { success = false, message = "Hesap mizanda bulunamadı." };
            DateTime bas = DonemBas(donem), bit = DonemSonu(donem); var h = Satirlar(b, kod); var o = Ozetle(h, bas, bit); bool muavin = belge == "Muavin Detayı", ekstre = muavin || belge == "Cari Ekstre";
            var rows = new List<object>(); decimal devir = 0, tb = 0, ta = 0, yur = 0;
            if (ekstre)
            {
                var fl = h.OrderBy(x => x.Tarih).ThenBy(x => x.YevNo).ToList(); devir = fl.Where(x => x.Tarih.Date < bas).Sum(x => x.Borc - x.Alacak); yur = devir;
                foreach (var x in fl.Where(x => x.Tarih.Date >= bas && x.Tarih.Date <= bit))
                {
                    yur += x.Borc - x.Alacak; tb += x.Borc; ta += x.Alacak;
                    rows.Add(new { tarih = x.Tarih.ToString("yyyy-MM-dd"), yevNo = x.YevNo ?? "", tur = x.Tur ?? "", @ref = x.Ref ?? "", aciklama = x.Aciklama ?? "", islemTipi = x.IslemTipi ?? "", borc = x.Borc, alacak = x.Alacak, bakiye = yur, hesapKodu = x.HesapKodu ?? "", hesapAdi = x.HesapAdi ?? "", kullanici = x.Kullanici ?? "", cekNo = x.CekNo ?? "", vade = x.Vade?.ToString("yyyy-MM-dd") ?? "" });
                }
            }
            return new
            {
                success = true, belge, gorunum = "", belgeAd = belge, tur = muavin ? "muavin" : ekstre ? "ekstre" : belge == "Cari Mutabakat Talebi" ? "talep" : "bildirim", kod, ad = mz.HesapAdi, hesap = kod + " · " + mz.HesapAdi, hesapKodu = kod, sirket,
                aralik = DonemAd(donem), bit = bit.ToString("yyyy-MM-dd"), devir, toplamBorc = tb, toplamAlacak = ta, kapanis = yur, satirlar = rows, alici = "", gonderen = "", bakiyeTip = "A", bakiyeTuru = BakiyeTuruAd("T"), bildirilecek = o.T,
                ozet = new { r = o.R, x = o.X, bos = o.Bos, t = o.T, devirT = o.DevirT, devirR = o.DevirR, devirX = o.DevirX, donemBorc = o.DBorc, donemAlacak = o.DAlacak, hareket = o.N, hareketR = o.NR, hareketX = o.NX }
            };
        }

        /// <summary>Mutabakat gönderimi hazırlar: satır başına kayıt + e-posta (mailto) ve / veya WhatsApp (wa.me) bağlantısı — gerçek gönderim yok, bağlantıyı kullanıcı açar. Açık (sonuçlanmamış) kayıt varsa güncellenir (tekrar gönderim).
        /// 8 Ara 2026: her kayda yanıt anahtarı verilir; mesajdaki "Mutabıkız" / "Mutabık Değiliz" bağlantıları {kok}/MizanIslem/MutabakatYanit sayfasını açar, verilen yanıt bu kayda (cari × ay) kendiliğinden işlenir.</summary>
        public static (bool Ok, string Mesaj, List<object> Sonuc) MutabakatHazirla(Baglam b, string sirket, string donem, MzGonderim g, string kullanici, string kok = "")
        {
            var sonuc = new List<object>(); g ??= new MzGonderim(); if (!DonemGecerli(donem)) return (false, "Dönem geçersiz.", sonuc); if (g.Kalemler == null || g.Kalemler.Count == 0) return (false, "Mutabakat gönderilecek satırları seçin.", sonuc);
            g.Kanallar = (g.Kanallar ?? new List<string>()).Where(x => x == "E-posta" || x == "WhatsApp").Distinct().ToList(); if (g.Kanallar.Count == 0) return (false, "Kanal seçin: E-posta ya da WhatsApp.", sonuc);
            g.Belgeler = (g.Belgeler ?? new List<string>()).Where(x => MutBelgeler.Contains(x)).Distinct().ToList();
            bool ep = g.Kanallar.Contains("E-posta"), wa = g.Kanallar.Contains("WhatsApp"); var ar = Aralik(donem, g); string tip = BakiyeTipi(g);
            var hepsi = MutSatirlar(b); var sec = new List<(MutSatir S, (string Ad, string Eposta, string Cep) A)>();
            foreach (var i in g.Kalemler) { var s = hepsi.FirstOrDefault(x => x.Kod == i.Kod); if (s != null) sec.Add((s, Alici(b, s, i.Kime))); }
            if (sec.Count == 0) return (false, "Seçilen satırlar bulunamadı.", sonuc);
            string sablon = string.IsNullOrWhiteSpace(g.Mesaj) ? Sablon_ : g.Mesaj.Trim(), ekEp = string.IsNullOrWhiteSpace(g.EkIlgili) ? "" : Eposta(b, g.EkIlgili); int tamam = 0, olmaz = 0;
            foreach (var (s, a) in sec)
            {
                var o = Ozetle(MutHareket(b, s), ar.Bas, ar.Bit); decimal bk = Bildirilecek(o, tip); var d = GonderimDurum(s, a, ep, wa); bool ok = d.Durum == "Hazır";
                var ilgili = s.Ilgili.Select(x => (x.Ad, x.Eposta)).ToList(); if (!string.IsNullOrWhiteSpace(g.EkIlgili) && !ilgili.Any(x => x.Ad == g.EkIlgili.Trim())) ilgili.Add((g.EkIlgili.Trim(), ekEp));
                string sir = s.Sirket, belge = "";
                string kanal = ok ? string.Join(" + ", new[] { d.Ep ? "E-posta" : null, d.Wa ? "WhatsApp" : null }.Where(x => x != null)) : string.Join(" + ", g.Kanallar);
                string adres = string.Join(" · ", new[] { d.Ep ? a.Eposta : null, d.Wa ? a.Cep : null }.Where(x => x != null));
                if (ok && s.C != null) { var gn = MutabakatOrnek.GonderimEkle(s.C, new MtGonderim { Kanal = d.Ep ? "E-posta" : "WhatsApp", Kime = $"{a.Ad} · {(d.Ep ? a.Eposta : a.Cep)}", Sonuc = "Bekliyor", YanitAciklama = "", Ozet = $"TL {Para(bk)} (mizan · {BakiyeTuruAd(tip)} · {ar.Ad})", TlKarsiligi = bk }, kullanici); lock (MutabakatOrnek.Kilit) gn.BakiyeTarihi = ar.Bit; belge = gn.BelgeNo; }
                MzMutabakat k;
                lock (Kilit)
                {
                    var dp = Yukle(); var t = DateTime.Now; k = dp.Mutabakatlar.Where(x => x.Sirket == sirket && x.Donem == donem && x.Kod == s.Kod && x.Tip == s.Tip && x.Durum != "Mutabık" && x.Durum != "Mutabık Değil").OrderByDescending(x => x.Id).FirstOrDefault(); bool yeni = k == null;
                    if (yeni) { k = new MzMutabakat { Id = dp.Mutabakatlar.Count == 0 ? 1 : dp.Mutabakatlar.Max(x => x.Id) + 1, Sirket = sirket, Donem = donem, Kod = s.Kod, Tip = s.Tip }; dp.Mutabakatlar.Add(k); } else k.Tekrar++;
                    if (string.IsNullOrEmpty(k.YanitJeton)) k.YanitJeton = Guid.NewGuid().ToString("N");
                    k.Ad = s.Ad; k.HesapKodu = s.HesapKodu; k.HesapAd = HesapAdi(s); k.SirketAd = sir; k.BakiyeTarihi = ar.Bit > DateTime.Today ? DateTime.Today : ar.Bit; k.Bakiye = bk; k.Kime = a.Ad ?? ""; k.KimeEposta = a.Eposta ?? ""; k.KimeCep = a.Cep ?? ""; k.Kanal = kanal; k.Belgeler = string.Join(", ", BelgeAdlari(g, tip)); k.Aralik = ar.Ad; k.BakiyeTip = tip;
                    k.Ilgili = string.Join(", ", ilgili.Select(x => x.Ad)); k.IlgiliEposta = string.Join(",", ilgili.Where(x => !string.IsNullOrWhiteSpace(x.Eposta)).Select(x => x.Eposta).Distinct());
                    k.Konu = $"{sir} · {s.Ad} · {ar.Ad} Mutabakat"; k.Metin = Metin(sablon, s, sirket, a.Ad, ar.Bit, o, tip, g, kullanici, YanitUrl(kok, k.YanitJeton)); k.Durum = ok ? "Hazırlandı" : "Gönderilemedi"; k.Not = d.Neden; k.Gonderen = kullanici; k.Zaman = t; k.GonderimZamani = null;
                    k.YanitZamani = null; k.YanitAciklama = ""; k.KarsiBakiye = null; k.YanitKisi = ""; k.YanitKaynak = ""; if (belge != "") k.BelgeNo = belge;
                    k.Gecmis.Add(new MzLog { Zaman = t, Kullanici = kullanici, Islem = ok ? (yeni ? "Hazırlandı" : "Yeniden Hazırlandı") : "Gönderilemedi", Aciklama = ok ? $"{k.Kime} · {kanal} · {adres} · {ar.Ad} · {BakiyeTuruAd(tip)} {Para(bk)} ₺{(g.Belgeler.Count > 0 ? " · ekler: " + k.Belgeler : "")}{(k.Ilgili != "" ? " · bilgi: " + k.Ilgili : "")}" : $"{kanal} · {d.Neden}" });
                    Kaydet();
                }
                if (ok) tamam++; else olmaz++; sonuc.Add(new { kod = s.Kod, ad = s.Ad, tip = s.Tip, kayit = MutKayitDto(k) });
            }
            return (tamam > 0, tamam > 0 ? $"{tamam} mutabakat hazırlandı ({ar.Ad}){(olmaz > 0 ? $" · {olmaz} satır gönderilemedi (e-posta / cep yok)" : "")}. Satırdaki E-Posta Aç / WhatsApp Aç bağlantılarıyla gönderin." : "Seçilen satırlarda kullanılabilir e-posta ya da cep yok; mutabakat hazırlanamadı.", sonuc);
        }
        static string YanitUrl(string kok, string jeton) => $"{(kok ?? "").TrimEnd('/')}/MizanIslem/MutabakatYanit?k={jeton}";
        static string Kisalt(string s, int n) { s = (s ?? "").Trim(); return s.Length > n ? s.Substring(0, n) : s; }
        /// <summary>Yanıtı kayda işler (karşı taraf bağlantıdan ya da muhasebe elle): durum, yanıt zamanı, açıklama (ayrı alan), mutabık değilse karşı tarafın bakiyesi; geçmişe yazılır (önceki yanıtlar geçmişte kalır).</summary>
        static void YanitUygula(MzMutabakat k, bool mutabik, decimal? karsi, string aciklama, string kisi, string kaynak, string kullanici)
        {
            var t = DateTime.Now; k.Durum = mutabik ? "Mutabık" : "Mutabık Değil"; k.YanitZamani = t; if (k.GonderimZamani == null) k.GonderimZamani = k.Zaman;
            k.YanitAciklama = aciklama ?? ""; k.KarsiBakiye = mutabik ? (decimal?)null : karsi; k.YanitKisi = kisi ?? ""; k.YanitKaynak = kaynak;
            string fark = k.KarsiBakiye.HasValue ? $"Karşı Taraf Bakiyesi {Para(Math.Abs(k.KarsiBakiye.Value))} ₺ {Yon(k.KarsiBakiye.Value)} · Fark {Para(k.Bakiye - k.KarsiBakiye.Value)} ₺" : "";
            k.Gecmis.Add(new MzLog
            {
                Zaman = t, Kullanici = kaynak == "Bağlantı" ? (string.IsNullOrEmpty(k.YanitKisi) ? "Karşı Taraf" : k.YanitKisi) + " · Yanıt Bağlantısı" : kullanici, Islem = k.Durum,
                Aciklama = string.Join(" · ", new[] { kaynak == "Bağlantı" || string.IsNullOrEmpty(k.YanitKisi) ? "" : "Yanıtlayan " + k.YanitKisi, fark, k.YanitAciklama }.Where(x => !string.IsNullOrEmpty(x)))
            });
        }
        /// <summary>Cari Mutabakat'taki gönderim de aynı sonucu taşır.</summary>
        static void CariYansit(MzMutabakat k)
        {
            if (string.IsNullOrEmpty(k.BelgeNo) || k.Tip == "Departman") return; var c = MutabakatOrnek.Bul(k.Kod); if (c == null) return; bool y = k.Durum == "Mutabık" || k.Durum == "Mutabık Değil";
            lock (MutabakatOrnek.Kilit) { var g = c.Gonderimler.FirstOrDefault(x => x.BelgeNo == k.BelgeNo); if (g != null) { g.Sonuc = k.Durum == "Mutabık" ? "Mutabık" : k.Durum == "Mutabık Değil" ? "İtirazlı" : "Bekliyor"; g.YanitTarihi = y ? (k.YanitZamani ?? DateTime.Now) : (DateTime?)null; g.YanitAciklama = y ? (k.YanitAciklama ?? "") : ""; } }
        }
        static readonly string[] MutDurumlar = { "Hazırlandı", "Gönderildi", "Mutabık", "Mutabık Değil" };
        /// <summary>Durumu elle değiştirir. Mutabık / Mutabık Değil = yanıtı muhasebe işler (karsi: karşı tarafın bildirdiği bakiye, bizim yönümüzle; kisi: yanıtlayan); Mutabık Değil için açıklama ya da karşı taraf bakiyesi gerekir.</summary>
        public static (bool Ok, string Mesaj) MutabakatDurum(int id, string durum, string not, string kullanici, decimal? karsi = null, string kisi = null)
        {
            if (!MutDurumlar.Contains(durum)) return (false, "Durum geçersiz."); bool yanit = durum == "Mutabık" || durum == "Mutabık Değil"; not = Kisalt(not, 1000);
            if (durum == "Mutabık Değil" && not == "" && karsi == null) return (false, "Karşı tarafın bildirdiği bakiyeyi ya da açıklamasını yazın.");
            MzMutabakat k;
            lock (Kilit)
            {
                var d = Yukle(); k = d.Mutabakatlar.FirstOrDefault(x => x.Id == id); if (k == null) return (false, "Mutabakat kaydı bulunamadı."); if (k.Durum == "Gönderilemedi") return (false, "Gönderim kanalı olmayan kayıt; önce cari kartındaki yetkili e-postasını / cep telefonunu tamamlayıp yeniden gönderin.");
                bool yanitli = k.Durum == "Mutabık" || k.Durum == "Mutabık Değil";
                if (yanit) YanitUygula(k, durum == "Mutabık", karsi, not, Kisalt(kisi, 120), "Elle", kullanici);
                else
                {
                    if (yanitli && durum == "Gönderildi") return (true, "Yanıt kayıtlı; durum değişmedi.");   // yanıtlanmış kayıtta bağlantı yeniden açılırsa yanıt silinmez
                    if (k.Durum == durum) return (true, "Durum zaten \"" + durum + "\"."); var t = DateTime.Now; k.Durum = durum; if (not != "") k.Not = not;
                    k.GonderimZamani = durum == "Gönderildi" ? t : (DateTime?)null; k.YanitZamani = null; k.YanitAciklama = ""; k.KarsiBakiye = null; k.YanitKisi = ""; k.YanitKaynak = "";
                    k.Gecmis.Add(new MzLog { Zaman = t, Kullanici = kullanici, Islem = durum, Aciklama = not });
                }
                Kaydet();
            }
            CariYansit(k);
            return (true, $"{k.Kod} {k.Ad}: \"{durum}\" olarak işaretlendi.");
        }
        /// <summary>Yanıt sayfasının verisi (anahtar geçersizse null). Sayfa portal girişi istemez; yalnız gönderimde bildirilen bakiye ve verilmiş yanıt gösterilir.</summary>
        public static MzYanitSayfa YanitSayfa(string jeton)
        {
            if (string.IsNullOrWhiteSpace(jeton) || jeton.Length < 20) return null;
            lock (Kilit)
            {
                var k = Yukle().Mutabakatlar.FirstOrDefault(x => x.YanitJeton == jeton); if (k == null) return null; bool y = k.Durum == "Mutabık" || k.Durum == "Mutabık Değil";
                return new MzYanitSayfa
                {
                    Jeton = jeton, Sirket = string.IsNullOrEmpty(k.SirketAd) ? k.Sirket : k.SirketAd, Hesap = string.IsNullOrEmpty(k.HesapAd) ? k.Ad : k.HesapAd, Tarih = (k.BakiyeTarihi ?? k.Zaman).ToString("dd.MM.yyyy"), Bakiye = k.Bakiye,
                    BakiyeTuru = BakiyeTuruAd(string.IsNullOrEmpty(k.BakiyeTip) ? "T" : k.BakiyeTip), Kime = k.Kime ?? "", Durum = k.Durum, Yanitli = y, YanitZamani = k.YanitZamani?.ToString("dd.MM.yyyy HH:mm") ?? "",
                    YanitAciklama = k.YanitAciklama ?? "", YanitKisi = k.YanitKisi ?? "", KarsiBakiye = k.KarsiBakiye
                };
            }
        }
        /// <summary>Karşı tarafın yanıtı (yanıt sayfasından): sonuc "m" = Mutabıkız, "d" = Mutabık Değiliz; karsi = kendi kayıtlarındaki bakiye (yon "B" = borçluyuz → bizde borç bakiye, "A" = alacaklıyız → bizde alacak bakiye).
        /// Yanıt ilgili carinin o ayki kaydına işlenir; yeniden yanıt verilirse öncekiler geçmişte kalır.</summary>
        public static (bool Ok, string Mesaj) YanitIsle(string jeton, string sonuc, string karsi, string yon, string aciklama, string kisi)
        {
            bool m = sonuc == "m"; if (!m && sonuc != "d") return (false, "Mutabıkız ya da Mutabık Değiliz seçeneklerinden birini işaretleyin.");
            aciklama = Kisalt(aciklama, 1000); kisi = Kisalt(kisi, 120); decimal? kb = null;
            if (!m && !string.IsNullOrWhiteSpace(karsi))
            {
                if (!decimal.TryParse(karsi.Trim().Replace(',', '.'), NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out var v) || v < 0 || v > 999999999999m) return (false, "Bakiye tutarını yalnız rakamla yazın (ör. 125000,50).");
                kb = yon == "A" ? -Math.Round(v, 2) : Math.Round(v, 2);
            }
            if (!m && kb == null && aciklama == "") return (false, "Mutabık değilseniz kayıtlarınızdaki bakiyeyi ya da açıklamanızı yazın.");
            MzMutabakat k;
            lock (Kilit)
            {
                k = string.IsNullOrWhiteSpace(jeton) ? null : Yukle().Mutabakatlar.FirstOrDefault(x => x.YanitJeton == jeton); if (k == null) return (false, "Yanıt bağlantısı geçersiz.");
                YanitUygula(k, m, kb, aciklama, kisi, "Bağlantı", ""); Kaydet();
            }
            CariYansit(k);
            return (true, "");
        }

        // ---------------- (6) bağlı cariler ----------------
        public static object BagliVeri(Baglam b, string sirket, string donem)
        {
            List<MzBagli> kayit; List<MzMutabakat> mut; lock (Kilit) { kayit = Yukle().Bagli.Where(x => x.Sirket == sirket && x.Donem == donem).ToList(); mut = Yukle().Mutabakatlar.Where(x => x.Sirket == sirket && x.Donem == donem).ToList(); }
            List<CariKart> kartlar; lock (CariKartOrnek.Kilit) kartlar = CariKartOrnek.Kartlar.Where(k => k.KartTipi == "Müşteri" || k.KartTipi == "Tedarikçi").ToList();
            decimal Net(string kod) { var c = b.Cariler.FirstOrDefault(x => x.CariKodu == kod); if (c == null) return 0; if (EkstreKarsilastirmaOrnek.HesapTanimsiz(kod)) { lock (MutabakatOrnek.Kilit) return c.BakiyeTl; } var (hb, ha) = CariHesap(b, c); return hb - ha; }
            string MutDurum(string kod) => mut.Where(x => x.Kod == kod).OrderByDescending(x => x.Id).Select(x => x.Durum).FirstOrDefault() ?? "";
            object K(CariKart k) => new { kod = k.Kod, ad = k.KisaAd, unvan = k.ResmiUnvan, vkn = k.VergiNo ?? "", sirket = k.Sirket, hesapKodu = EkstreKarsilastirmaOrnek.HesapTanimsiz(k.Kod) ? "" : EkstreKarsilastirmaOrnek.HesapKodu(k), mutabakat = MutDurum(k.Kod) };
            var ciftler = new List<object>(); var bagli = new HashSet<string>();
            foreach (var m in kartlar.Where(k => k.KartTipi == "Müşteri" && k.Rol == "Çift Rol" && !string.IsNullOrEmpty(k.EsCariKodu)))
            {
                var t = kartlar.FirstOrDefault(k => k.Kod == m.EsCariKodu && k.KartTipi == "Tedarikçi"); if (t == null) continue; bagli.Add(m.Kod); bagli.Add(t.Kod);
                decimal alacak = Net(m.Kod), borc = -Net(t.Kod), net = alacak - borc, mahsup = alacak > 0 && borc > 0 ? Math.Min(alacak, borc) : 0; var k0 = kayit.Where(x => x.MusteriKodu == m.Kod && x.TedarikciKodu == t.Kod).OrderByDescending(x => x.Id).FirstOrDefault();
                ciftler.Add(new
                {
                    musteri = K(m), tedarikci = K(t), vknAyni = !string.IsNullOrWhiteSpace(m.VergiNo) && m.VergiNo == t.VergiNo, alacak, borc, net, mahsup,
                    kontrol = k0 == null ? null : new { kullanici = k0.Kullanici, zaman = Z(k0.Zaman), not = k0.Not, degisti = k0.Alacak != alacak || k0.Borc != borc, alacak = k0.Alacak, borc = k0.Borc }
                });
            }
            string Sade(string s) => new string((s ?? "").ToLower(Tr).Where(char.IsLetterOrDigit).ToArray());
            var serbestM = kartlar.Where(k => k.KartTipi == "Müşteri" && !bagli.Contains(k.Kod) && string.IsNullOrEmpty(k.EsCariKodu)).ToList(); var serbestT = kartlar.Where(k => k.KartTipi == "Tedarikçi" && !bagli.Contains(k.Kod) && string.IsNullOrEmpty(k.EsCariKodu)).ToList();
            var adaylar = new List<object>();
            foreach (var m in serbestM) foreach (var t in serbestT)
                {
                    bool vkn = !string.IsNullOrWhiteSpace(m.VergiNo) && m.VergiNo == t.VergiNo, ad = Sade(m.KisaAd) != "" && Sade(m.KisaAd) == Sade(t.KisaAd), unvan = Sade(m.ResmiUnvan) != "" && Sade(m.ResmiUnvan) == Sade(t.ResmiUnvan);
                    if (vkn || ad || unvan) adaylar.Add(new { musteri = K(m), tedarikci = K(t), neden = vkn ? "Vergi No Aynı" : unvan ? "Resmi Unvan Aynı" : "Kısa Ad Aynı", alacak = Net(m.Kod), borc = -Net(t.Kod) });
                }
            return new { ciftler, adaylar, musteriler = serbestM.Select(k => new { kod = k.Kod, ad = k.KisaAd, vkn = k.VergiNo ?? "" }).ToList(), tedarikciler = serbestT.Select(k => new { kod = k.Kod, ad = k.KisaAd, vkn = k.VergiNo ?? "" }).ToList() };
        }
        public static (bool Ok, string Mesaj) BagliKontrol(Baglam b, string sirket, string donem, string musteriKodu, string tedarikciKodu, string not, string kullanici)
        {
            if (!DonemGecerli(donem)) return (false, "Dönem geçersiz."); var m = CariKartOrnek.KartBul(musteriKodu); var t = CariKartOrnek.KartBul(tedarikciKodu);
            if (m == null || t == null || m.EsCariKodu != t.Kod) return (false, "Bağlı cari çifti bulunamadı.");
            decimal Net(string kod) { var c = b.Cariler.FirstOrDefault(x => x.CariKodu == kod); if (c == null) return 0; if (EkstreKarsilastirmaOrnek.HesapTanimsiz(kod)) { lock (MutabakatOrnek.Kilit) return c.BakiyeTl; } var (hb, ha) = CariHesap(b, c); return hb - ha; }
            lock (Kilit) { var d = Yukle(); d.Bagli.Add(new MzBagli { Id = d.Bagli.Count == 0 ? 1 : d.Bagli.Max(x => x.Id) + 1, Sirket = sirket, Donem = donem, MusteriKodu = m.Kod, TedarikciKodu = t.Kod, Alacak = Net(m.Kod), Borc = -Net(t.Kod), Not = (not ?? "").Trim(), Kullanici = kullanici, Zaman = DateTime.Now }); Kaydet(); }
            return (true, $"{m.KisaAd}: {m.Kod} ↔ {t.Kod} bağlı cari kontrolü kaydedildi ({DonemAd(donem)}).");
        }
        /// <summary>Müşteri ve tedarikçi kartını birbirine bağlar (Cari Master: Rol = Çift Rol, Eş Cari Kodu karşılıklı); kart günlüğüne yazılır.</summary>
        public static (bool Ok, string Mesaj) BagliBagla(string musteriKodu, string tedarikciKodu, string kullanici)
        {
            lock (CariKartOrnek.Kilit)
            {
                var m = CariKartOrnek.Kartlar.FirstOrDefault(k => k.Kod == musteriKodu && k.KartTipi == "Müşteri"); var t = CariKartOrnek.Kartlar.FirstOrDefault(k => k.Kod == tedarikciKodu && k.KartTipi == "Tedarikçi");
                if (m == null || t == null) return (false, "Bir müşteri ve bir tedarikçi kartı seçin."); if (!string.IsNullOrEmpty(m.EsCariKodu) || !string.IsNullOrEmpty(t.EsCariKodu)) return (false, "Seçilen kartlardan biri zaten başka bir cariye bağlı.");
                var z = DateTime.Now;
                CariKartOrnek.Gunluk(m, z, kullanici, "Eş Cari Kodu", "", t.Kod, "Kart Düzenleme", "Finansal Mizan Raporu › Bağlı Cariler"); if (m.Rol != "Çift Rol") CariKartOrnek.Gunluk(m, z, kullanici, "Rol", m.Rol, "Çift Rol", "Kart Düzenleme", "Finansal Mizan Raporu › Bağlı Cariler");
                CariKartOrnek.Gunluk(t, z, kullanici, "Eş Cari Kodu", "", m.Kod, "Kart Düzenleme", "Finansal Mizan Raporu › Bağlı Cariler"); if (t.Rol != "Çift Rol") CariKartOrnek.Gunluk(t, z, kullanici, "Rol", t.Rol, "Çift Rol", "Kart Düzenleme", "Finansal Mizan Raporu › Bağlı Cariler");
                m.EsCariKodu = t.Kod; m.Rol = "Çift Rol"; t.EsCariKodu = m.Kod; t.Rol = "Çift Rol";
                return (true, $"{m.Kod} {m.KisaAd} ↔ {t.Kod} {t.KisaAd} bağlandı; iki kartın günlüğüne yazıldı.");
            }
        }
    }
}
