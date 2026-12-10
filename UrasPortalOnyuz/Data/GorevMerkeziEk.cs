// ============================================================
// GÖREV MERKEZİ · EK YAPI — 8 Ara 2026 (kullanıcı şartnamesi "Kapsamlı Sistem Geliştirme ve Entegrasyon Çalışması", 25 başlık)
// Bu dosya GorevMerkezi sınıfının ikinci parçasıdır (aynı kayıt dosyası, aynı kilit):
//   · SABİT VE PERİYODİK GÖREVLER: tanım (grup, periyot, şirket içi termin, yasal son tarih, zorunlu belgeler, kontrol türü) × şirket kapsamı (tabi mi, sorumlu, onaylayan).
//       Dönemi gelen görev kendiliğinden açılır (günde bir kez, ilk veri isteğinde): Günlük = iş günü · Haftalık = hafta · Aylık = dönem ayı (termin Ofset ay sonra) · Üç Aylık · Yıllık.
//       Geçmiş dönemler için kayıt ÜRETİLMEZ (Son 12 Ay ızgarası boş başlar ve gerçek kayıtlarla dolar). Tanım etkinleştiğinde şirket içi termini geçmiş ilk dönemin termini
//       etkinleştirme + 3 gün verilir (doğarken gecikmiş görev olmasın); yasal son tarih değişmez.
//   · MUHASEBE KÜTÜPHANESİ: kullanıcının 49 görevlik listesi tohum olarak yüklenir. Kapsam başlangıçta yalnız ilk şirket (Uras Kimya); öbür şirketler ekranda tek tıkla eklenir —
//       "bir şirketin tabi olmadığı yükümlülük için görev oluşturulmamalı" ve mükellefiyet bilgisi bende yok. Yükümlülüğü belirsiz olanlar (GEKAP, Kur Değerleme) pasif.
//   · YASAL TARİHLER sabit yazılmaz: tanımda "dönemden kaç ay sonra, ayın kaçı" olarak durur, yönetici değiştirir; hafta sonu / tatil ilk iş gününe kayar (Tatil Günleri listesi).
//       Tohumdaki günler VARSAYIMDIR (kullanıcının örnek tablosu + genel uygulama) — GİB / SGK takvimiyle doğrulanmalı.
//   · PERSONEL GÖREV TANIMLARI (sorumluluk kartı), pozisyon şablonları, vekil (izin aralığında yeni görev vekile yönlenir), departman yöneticisi (bağlı personelin görevlerini görür).
//   · TOPLANTI YÖNETİMİ: katılımcı yanıtı, gündem, notlar, kararlar → görev, yinelenen toplantı (sıradaki kendiliğinden açılır), arşiv. Katılımcı satırları görev listesine yansıtılır (TK-…).
//   · BELGE: yükleme (sürümlü; onaylı belgenin yeni sürümü yeniden onaya düşer), indirme / ön izleme, Excel · CSV tablo ön izlemesi. Dosyalar App_Data/gorev-belge altında.
//   · HATIRLATMALAR ve performans ağırlıkları (yönetim değiştirir; pozisyona göre ayrı).
// ============================================================
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text;

namespace WebApplication3.Data
{
    public class GmSabitKapsam { public string Sirket { get; set; } = ""; public bool Aktif { get; set; } public string Sorumlu { get; set; } = ""; public string Onaylayan { get; set; } = ""; public string Baslangic { get; set; } = ""; }
    public class GmSabit
    {
        public int Id { get; set; } public string Grup { get; set; } = ""; public string Ad { get; set; } = ""; public string Departman { get; set; } = "Muhasebe";
        /// <summary>Periyot: Günlük | Haftalık | Aylık | Üç Aylık | Yıllık; PeriyotNot: "Yükümlülüğe Göre" gibi açıklama; Tip: kontrol alanı şablonu (SabitTipler).</summary>
        public string Periyot { get; set; } = "Aylık"; public string PeriyotNot { get; set; } = ""; public string Tip { get; set; } = "Genel"; public string Oncelik { get; set; } = "Normal";
        /// <summary>Ofset: şirket içi terminin dönemden kaç ay sonra olduğu (0 = dönemin kendi ayı); IcGun: ayın günü (0 = ay sonu), haftalıkta 1–7 (Pazartesi = 1); IcSaat: günlük görevde saat; Ay: yıllık görevin termin ayı.</summary>
        public int Ofset { get; set; } = 1; public int IcGun { get; set; } public string IcSaat { get; set; } = ""; public int Ay { get; set; }
        /// <summary>YasalOfset: yasal son tarihin dönemden kaç ay sonra olduğu (0 = yasal tarih yok); YasalGun: ayın günü (0 = ay sonu).</summary>
        public int YasalOfset { get; set; } public int YasalGun { get; set; }
        public List<string> ZorunluBelgeler { get; set; } = new List<string>(); public string Url { get; set; } = ""; public string Kriter { get; set; } = "";
        public int Agirlik { get; set; } = 1; public List<int> Hatirlatma { get; set; } = new List<int>(); public bool Aktif { get; set; } = true;
        public List<GmSabitKapsam> Kapsam { get; set; } = new List<GmSabitKapsam>();
    }
    public class GmTanim
    {
        public string Personel { get; set; } = ""; public List<string> Sirketler { get; set; } = new List<string>(); public string Pozisyon { get; set; } = ""; public string Yonetici { get; set; } = "";
        public string GorevTanimi { get; set; } = ""; public string Yetkiler { get; set; } = ""; public string Raporlar { get; set; } = ""; public string Kriterler { get; set; } = "";
        public string Vekil { get; set; } = ""; public string IzinBas { get; set; } = ""; public string IzinBit { get; set; } = "";
        /// <summary>Şirket sorumluluğu: Sirketler = doğrudan sorumlu olduğu şirketler, DestekSirketler = destek verdiği şirketler (aynı şirket ikisinde birden olmaz).</summary>
        public List<string> DestekSirketler { get; set; } = new List<string>(); public string PersonelKodu { get; set; } = ""; public string CatiDepartman { get; set; } = "";
    }
    public class GmSablon { public string Pozisyon { get; set; } = ""; public string GorevTanimi { get; set; } = ""; public string Yetkiler { get; set; } = ""; public string Raporlar { get; set; } = ""; public string Kriterler { get; set; } = ""; }
    public class GmKatilimci { public string Ad { get; set; } = ""; public string Yanit { get; set; } = "Bekliyor"; public string YanitNot { get; set; } = ""; public bool? Katildi { get; set; } }
    public class GmKarar { public int Id { get; set; } public string Metin { get; set; } = ""; public string Sorumlu { get; set; } = ""; public string Termin { get; set; } = ""; public int GorevId { get; set; } public string GorevNo { get; set; } = ""; }
    public class GmToplanti
    {
        public int Id { get; set; } public string Konu { get; set; } = ""; public string Sirket { get; set; } = ""; public string Departman { get; set; } = ""; public string Olusturan { get; set; } = "";
        public DateTime Tarih { get; set; } public int SureDk { get; set; } = 60; public int GercekSureDk { get; set; } public string Yer { get; set; } = "";
        public string Gundem { get; set; } = ""; public string Raporlar { get; set; } = ""; public string Notlar { get; set; } = "";
        /// <summary>Tekrar: Yok | Günlük | Haftalık | Aylık | Yıllık; SeriId: yinelenen dizinin ilk toplantısı. Durum: Planlandı | Yapıldı | İptal.</summary>
        public string Tekrar { get; set; } = "Yok"; public int SeriId { get; set; } public string Durum { get; set; } = "Planlandı";
        public List<GmKatilimci> Katilimcilar { get; set; } = new List<GmKatilimci>(); public List<GmKarar> Kararlar { get; set; } = new List<GmKarar>(); public int SonKararId { get; set; }
        public List<GmBelge> Belgeler { get; set; } = new List<GmBelge>(); public int SonBelgeId { get; set; } public List<GmOlay> Gecmis { get; set; } = new List<GmOlay>();
    }
    /// <summary>Islem: sabitKaydet · sabitKapsam · tanimKaydet · sablonKaydet · sablonSil · agirlikKaydet · tatilKaydet · toplantiKaydet · toplantiYanit · toplantiSonuc · toplantiKarar · toplantiIptal.</summary>
    public class GmEkIstek
    {
        public string Islem { get; set; } public int Id { get; set; } public GmSabit Sabit { get; set; } public GmTanim Tanim { get; set; } public GmSablon Sablon { get; set; } public GmToplanti Toplanti { get; set; }
        public Dictionary<string, Dictionary<string, int>> Agirliklar { get; set; } public List<string> Tatiller { get; set; } public List<string> KisiListesi { get; set; }
        public string Sirket { get; set; } public bool Aktif { get; set; } public string Sorumlu { get; set; } public string Onaylayan { get; set; } public string Yanit { get; set; } public string Not { get; set; }
        public GmKarar Karar { get; set; } public string Pozisyon { get; set; } public Dictionary<string, bool> Katilim { get; set; } public int GercekSureDk { get; set; } public string Notlar { get; set; }
        /// <summary>tanimIsKaydet · tanimIsSil: birim görev tanımı satırı (Data/GorevMerkeziTanim.cs).</summary>
        public GmIsTanim IsTanim { get; set; }
    }

    public static partial class GorevMerkezi
    {
        partial class Depo_
        {
            public List<GmSabit> Sabitler { get; set; } = new List<GmSabit>(); public int SonSabitId { get; set; } public int SabitSurum { get; set; }
            public List<GmTanim> Tanimlar { get; set; } = new List<GmTanim>(); public List<GmSablon> Sablonlar { get; set; } = new List<GmSablon>();
            /// <summary>Görev Merkezi'nde görünen kişiler (kullanıcının verdiği güncel kişi listesi, 8 Ara 2026). Boş = sınır yok. Adlar koda gömülmez; "tanimKisiListesi" işlemiyle yazılır.</summary>
            public List<string> KisiListesi { get; set; } = new List<string>();
            public List<GmToplanti> Toplantilar { get; set; } = new List<GmToplanti>(); public int SonToplantiId { get; set; }
            public Dictionary<string, Dictionary<string, int>> Agirliklar { get; set; } = new Dictionary<string, Dictionary<string, int>>(); public List<string> Tatiller { get; set; } = new List<string>();
        }
        public static readonly string[] Periyotlar = { "Günlük", "Haftalık", "Aylık", "Üç Aylık", "Yıllık" };
        public static readonly string[] SabitTipler = { "Genel", "Beyanname", "Vergi Ödemesi", "SGK", "E-Defter", "Banka Mutabakatı", "Kasa Kontrolü", "Cari Mutabakat", "Grup Şirketleri Mutabakatı", "Mizan Kontrolü", "Muavin Kontrolü", "Çek Ve Senet Kontrolü", "Stok Mutabakatı", "Fatura Kontrolü", "Ay Sonu Kapanışı", "Rapor Hazırlama" };
        public static readonly string[] ToplantiTekrar_ = { "Yok", "Günlük", "Haftalık", "Aylık", "Yıllık" };
        /// <summary>Performans ağırlıkları (kullanıcının örneği; yönetim değiştirir): Yasal Sürelere Uyum · Şirket İçi Terminlere Uyum · Sabit Görevlerin Tamamlanması · İşlem Doğruluğu · Belge Eksiksizliği · Ek Görev Performansı.</summary>
        static Dictionary<string, int> VarsayilanAgirlik() => new Dictionary<string, int> { ["yasal"] = 30, ["termin"] = 20, ["sabit"] = 20, ["dogruluk"] = 15, ["belge"] = 10, ["ek"] = 5 };
        static readonly string[] AyAd = { "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık" };
        static readonly string[] SabitTatil = { "01-01", "04-23", "05-01", "05-19", "07-15", "08-30", "10-29" };   // sabit tarihli resmî tatiller; dinî bayramlar ve idari izinler ekrandan eklenir

        // ---------------- takvim yardımcıları ----------------
        static bool IsGunu(Depo_ d, DateTime t) => t.DayOfWeek != DayOfWeek.Saturday && t.DayOfWeek != DayOfWeek.Sunday && !d.Tatiller.Contains(t.ToString("MM-dd")) && !d.Tatiller.Contains(t.ToString("yyyy-MM-dd"));
        static DateTime IsGunuIleri(Depo_ d, DateTime t) { t = t.Date; for (int n = 0; n < 15 && !IsGunu(d, t); n++) t = t.AddDays(1); return t; }
        static DateTime AyGunu(DateTime ay, int gun) => gun <= 0 ? new DateTime(ay.Year, ay.Month, DateTime.DaysInMonth(ay.Year, ay.Month)) : new DateTime(ay.Year, ay.Month, Math.Min(gun, DateTime.DaysInMonth(ay.Year, ay.Month)));
        public static string DonemAd(string donem)
        {
            donem = donem ?? ""; var p = donem.Split('-');
            if (p.Length == 3) return $"{p[2]}.{p[1]}.{p[0]}"; if (p.Length == 1) return donem;
            if (p[1].StartsWith("W")) return $"{p[1].Substring(1).TrimStart('0')}. Hafta {p[0]}"; if (p[1].StartsWith("Q")) return $"{p[1].Substring(1)}. Çeyrek {p[0]}";
            return int.TryParse(p[1], out int ay) && ay >= 1 && ay <= 12 ? $"{AyAd[ay - 1]} {p[0]}" : donem;
        }
        /// <summary>Tanımın bugün açılması gereken dönemi: (dönem anahtarı, şirket içi termin, yasal son tarih). Dönemi bugün açılmıyorsa null.</summary>
        static (string Donem, DateTime Termin, DateTime? Yasal)? SabitDonem(Depo_ d, GmSabit s, DateTime bugun)
        {
            var ay = new DateTime(bugun.Year, bugun.Month, 1);
            switch (s.Periyot)
            {
                case "Günlük": if (!IsGunu(d, bugun)) return null; return (bugun.ToString("yyyy-MM-dd"), bugun, null);
                case "Haftalık": { var pzt = bugun.AddDays(-(((int)bugun.DayOfWeek + 6) % 7)); return ($"{ISOWeek.GetYear(bugun)}-W{ISOWeek.GetWeekOfYear(bugun):00}", pzt.AddDays(Math.Min(7, Math.Max(1, s.IcGun)) - 1), null); }
                case "Aylık": { var dn = ay.AddMonths(-Math.Max(0, s.Ofset)); return (dn.ToString("yyyy-MM"), IsGunuIleri(d, AyGunu(ay, s.IcGun)), s.YasalOfset > 0 ? IsGunuIleri(d, AyGunu(dn.AddMonths(s.YasalOfset), s.YasalGun)) : (DateTime?)null); }
                case "Üç Aylık": { var qs = ay.AddMonths(-Math.Max(0, s.Ofset)); if (qs.Month % 3 != 0) return null; return ($"{qs.Year}-Q{qs.Month / 3}", IsGunuIleri(d, AyGunu(ay, s.IcGun)), s.YasalOfset > 0 ? IsGunuIleri(d, AyGunu(qs.AddMonths(s.YasalOfset), s.YasalGun)) : (DateTime?)null); }
                case "Yıllık": if (bugun.Month != Math.Min(12, Math.Max(1, s.Ay))) return null; return ((bugun.Year - 1).ToString(), IsGunuIleri(d, AyGunu(ay, s.IcGun)), s.YasalOfset > 0 ? IsGunuIleri(d, AyGunu(ay, s.YasalGun)) : (DateTime?)null);
            }
            return null;
        }

        // ---------------- sabit görev kütüphanesi (tohum) ----------------
        // Grup|Ad|Periyot|PeriyotNot|Ofset|IcGun|YasalOfset|YasalGun|Tip|Url|ZorunluBelgeler|Aktif|Ay|Departman|IcSaat
        static readonly string[] SabitTohum_ =
        {
            "Beyanname|KDV 1 Beyannamesi|Aylık||1|24|1|28|Beyanname|/VergiRaporu|Beyanname PDF;Tahakkuk Fişi PDF;Hesaplama Detayı Excel|1",
            "Beyanname|KDV 2 Beyannamesi|Aylık|Yükümlülüğe Göre|1|21|1|25|Beyanname|/VergiRaporu|Beyanname PDF;Tahakkuk Fişi PDF|1",
            "Beyanname|Muhtasar ve Prim Hizmet Beyannamesi|Aylık|Yükümlülüğe Göre|1|22|1|26|Beyanname|/VergiRaporu|Beyanname PDF;Tahakkuk Fişi PDF|1",
            "Beyanname|Damga Vergisi Beyannamesi|Aylık|Yükümlülüğe Göre|1|22|1|26|Beyanname|/VergiRaporu|Beyanname PDF;Tahakkuk Fişi PDF|1",
            "Beyanname|Geçici Vergi Beyannamesi|Üç Aylık|İlgili Dönemlerde|2|14|2|17|Beyanname|/VergiRaporu|Beyanname PDF;Tahakkuk Fişi PDF;Hesaplama Detayı Excel|1",
            "Beyanname|Kurumlar Vergisi Beyannamesi|Yıllık||0|25|1|30|Beyanname|/VergiRaporu|Beyanname PDF;Tahakkuk Fişi PDF;Hesaplama Detayı Excel|1|4",
            "Beyanname|GEKAP Beyannamesi|Üç Aylık|İlgili Dönemlerde|1|25|1|0|Beyanname|/VergiRaporu|Beyanname PDF;Tahakkuk Fişi PDF|0",
            "Vergi|Vergi Tahakkuk Kontrolü|Aylık|İlgili Dönemlerde|1|27|0|0|Genel|/VergiRaporu||1",
            "Vergi|Vergi Ödeme Kontrolü|Aylık|Yasal Takvime Göre|1|26|1|28|Vergi Ödemesi|/VergiRaporu|Ödeme Dekontu|1",
            "Vergi|Vergi Borcu Kontrolü|Aylık||1|10|0|0|Genel|/VergiRaporu||1",
            "SGK|SGK Prim Tahakkuk Kontrolü|Aylık||1|24|1|26|SGK|/VergiRaporu||1",
            "SGK|SGK Prim Ödeme Kontrolü|Aylık||1|27|1|0|SGK|/VergiRaporu|Ödeme Dekontu|1",
            "SGK|SGK Teşvik Kontrolü|Aylık||1|24|0|0|SGK|/VergiRaporu||1",
            "SGK|SGK Borç Kontrolü|Aylık||1|10|0|0|SGK|/VergiRaporu||1",
            "E-Defter|E-Defter Oluşturulması|Aylık||3|20|3|0|E-Defter|||1",
            "E-Defter|E-Defter Berat Yükleme Kontrolü|Aylık|Yasal Takvime Göre|3|25|3|0|E-Defter||Onaylı Berat|1",
            "E-Defter|Onaylı Beratların Arşivlenmesi|Aylık|İlgili Dönemlerde|4|5|0|0|E-Defter|||1",
            "E-Fatura|Gelen Fatura Kontrolü|Günlük||0|0|0|0|Fatura Kontrolü|/FaturaGiris||1",
            "E-Fatura|Giden Fatura Kontrolü|Günlük||0|0|0|0|Fatura Kontrolü|/FaturaGiris||1",
            "E-Fatura|İptal ve İade Fatura Kontrolü|Günlük||0|0|0|0|Fatura Kontrolü|/FaturaGiris||1",
            "E-Fatura|İşlenmeyen Fatura Kontrolü|Günlük||0|0|0|0|Fatura Kontrolü|/FaturaGiris||1",
            "Muhasebe|Banka Hareketlerinin İşlenmesi|Günlük||0|0|0|0|Genel|||1",
            "Muhasebe|Kasa Hareketlerinin İşlenmesi|Günlük||0|0|0|0|Genel|||1",
            "Muhasebe|Çek ve Senet Kayıt Kontrolü|Günlük||0|0|0|0|Çek Ve Senet Kontrolü|/Rapor123||1",
            "Muhasebe|Masraf ve Gider Kayıt Kontrolü|Haftalık||0|5|0|0|Genel|||1",
            "Muhasebe|Eksik ve Hatalı Fiş Kontrolü|Haftalık||0|5|0|0|Muavin Kontrolü|/Rapor28||1",
            "Muhasebe|Personel Avans Kontrolü|Aylık||1|5|0|0|Genel|||1",
            "Muhasebe|Şirket Kredi Kartı Kontrolü|Aylık||1|5|0|0|Genel|||1",
            "Mutabakat|Banka Mutabakatı|Aylık||1|5|0|0|Banka Mutabakatı|/Rapor28||1",
            "Mutabakat|Kasa Mutabakatı|Aylık||1|5|0|0|Kasa Kontrolü|/Rapor123?sekme=uyum||1",
            "Mutabakat|Müşteri Mutabakatı|Aylık||1|5|0|0|Cari Mutabakat|/Rapor28?sekme=mutabakat||1",
            "Mutabakat|Tedarikçi Mutabakatı|Aylık||1|5|0|0|Cari Mutabakat|/Rapor28?sekme=mutabakat||1",
            "Mutabakat|Grup Şirketleri Arası Mutabakat|Aylık||1|7|0|0|Grup Şirketleri Mutabakatı|/Rapor28?sekme=mutabakat||1",
            "Mutabakat|Çek ve Senet Mutabakatı|Aylık||1|5|0|0|Çek Ve Senet Kontrolü|/Rapor123?sekme=uyum||1",
            "Mutabakat|Kredi ve Finansman Hesapları Mutabakatı|Aylık||1|7|0|0|Banka Mutabakatı|/KrediYapilandirma||1",
            "Dönem Kapanışı|Mizan Kontrolü|Aylık||1|10|0|0|Mizan Kontrolü|/Rapor28?sekme=onay||1",
            "Dönem Kapanışı|Ters Bakiye Kontrolü|Aylık||1|8|0|0|Mizan Kontrolü|/Rapor28||1",
            "Dönem Kapanışı|Muavin Hesap Kontrolü|Aylık||1|8|0|0|Muavin Kontrolü|/Rapor28||1",
            "Dönem Kapanışı|Amortisman Kayıtları|Aylık||1|7|0|0|Genel|||1",
            "Dönem Kapanışı|Kur Değerleme İşlemleri|Aylık|Belirlenen Dönemlerde|1|5|0|0|Genel|||0",
            "Dönem Kapanışı|Stok ve Muhasebe Mutabakatı|Aylık||1|7|0|0|Stok Mutabakatı|/StokRaporu||1",
            "Dönem Kapanışı|Maliyet Kayıtlarının Kontrolü|Aylık||1|8|0|0|Genel|||1",
            "Dönem Kapanışı|Dönemsellik ve Tahakkuk Kontrolü|Aylık||1|8|0|0|Genel|||1",
            "Dönem Kapanışı|Grup Şirketleri Yansıtma Faturaları Kontrolü|Aylık||1|5|0|0|Genel|/PersonelMuhasebe||1",
            "Dönem Kapanışı|Ay Sonu Muhasebe Kapanışı|Aylık||1|12|0|0|Ay Sonu Kapanışı|/Rapor28?sekme=onay||1",
            "Dönem Kapanışı|Yıl Sonu Muhasebe Kapanışı|Yıllık||0|31|0|0|Ay Sonu Kapanışı|/Rapor28?sekme=onay||1|1",
            "Raporlama|Vergi ve SGK Raporu|Aylık||1|12|0|0|Rapor Hazırlama|/VergiRaporu|Rapor Dosyası|1",
            "Raporlama|Bilanço ve Gelir Tablosu|Aylık||1|15|0|0|Rapor Hazırlama||Rapor Dosyası|1",
            "Raporlama|Konsolide Finansal Raporlar|Aylık||1|18|0|0|Rapor Hazırlama||Rapor Dosyası|1",
            // kullanıcının "Genel Görev Örnekleri" tablosundan, muhasebe kütüphanesinde karşılığı olmayanlar — öbür departmanlar için tanım hazır, kapsam boş (görev açmaz)
            "Finans|Kasa Kontrolü|Günlük||0|0|0|0|Kasa Kontrolü|/Rapor123||0||Finans|17:00",
            "Finans|Banka Kontrolü|Günlük||0|0|0|0|Banka Mutabakatı|/Rapor123||0||Finans|10:00",
            "Finans|Nakit Akış Raporu|Haftalık||0|1|0|0|Rapor Hazırlama|/Rapor79|Rapor Dosyası|0||Finans",
            "Satış|Satış Prim Raporu|Aylık||1|5|0|0|Rapor Hazırlama||Rapor Dosyası|0||Satış",
            "Yönetim|Bütçe Kontrolü|Üç Aylık||0|0|0|0|Genel|||0||Finans"
        };
        /// <summary>Kütüphane ilk kez yüklenir (SabitSurum = 1). Etkin tanımların kapsamı: ilk şirket, bugünden başlayarak.</summary>
        static bool SabitTohum(Depo_ d)
        {
            if (d.SabitSurum >= 1) return false; string ilk = OrnekVeri.Sirketler.FirstOrDefault()?.Display ?? "", bugun = DateTime.Today.ToString("yyyy-MM-dd");
            foreach (var satir in SabitTohum_)
            {
                var p = satir.Split('|'); string P(int n) => n < p.Length ? p[n] : ""; int N(int n) => int.TryParse(P(n), out int v) ? v : 0; bool yasal = N(6) > 0, aktif = P(11) == "1";
                var s = new GmSabit
                {
                    Id = ++d.SonSabitId, Grup = P(0), Ad = P(1), Periyot = P(2), PeriyotNot = P(3), Ofset = N(4), IcGun = N(5), YasalOfset = N(6), YasalGun = N(7), Tip = P(8), Url = P(9),
                    ZorunluBelgeler = P(10).Split(';', StringSplitOptions.RemoveEmptyEntries).ToList(), Aktif = aktif, Ay = N(12), Departman = P(13) == "" ? "Muhasebe" : P(13), IcSaat = P(14),
                    Oncelik = yasal ? "Yüksek" : "Normal", Hatirlatma = yasal ? new List<int> { 7, 3, 1 } : new List<int> { 1 }, Agirlik = yasal ? 3 : P(2) == "Günlük" ? 1 : 2
                };
                if (aktif && ilk != "") s.Kapsam.Add(new GmSabitKapsam { Sirket = ilk, Aktif = true, Baslangic = bugun });
                d.Sabitler.Add(s);
            }
            foreach (var t in SabitTatil) if (!d.Tatiller.Contains(t)) d.Tatiller.Add(t);
            if (!d.Agirliklar.ContainsKey("Genel")) d.Agirliklar["Genel"] = VarsayilanAgirlik();
            d.SabitSurum = 1; return true;
        }
        /// <summary>Dönemi gelen sabit görevleri açar (tanım × kapsamdaki şirket × dönem başına bir görev; iptal edilmiş olsa da yeniden açılmaz).</summary>
        static bool SabitUret(Depo_ d, DateTime bugun)
        {
            bool deg = false; var simdi = DateTime.Now;
            foreach (var s in d.Sabitler.Where(x => x.Aktif))
                foreach (var k in s.Kapsam.Where(x => x.Aktif))
                {
                    var dn = SabitDonem(d, s, bugun); if (dn == null) continue; var (donem, termin, yasal) = dn.Value;
                    if (d.Gorevler.Any(g => g.SabitId == s.Id && g.Sirket == k.Sirket && g.Donem == donem)) continue;
                    DateTime bas = DateTime.TryParseExact(k.Baslangic, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var b0) ? b0 : bugun; bool ilk = termin.Date < bas.Date;
                    if (ilk) termin = IsGunuIleri(d, bas.AddDays(3));
                    string atanan = AtananCoz(k.Sorumlu) ?? (BirimMi(s.Departman) ? s.Departman : "Muhasebe"), onayci = AtananCoz(k.Onaylayan) ?? "";
                    var g = new GmGorev
                    {
                        Id = ++d.SonId, Tur = "Sabit Görev", Sirket = k.Sirket, Modul = "Sabit Görev · " + s.Grup, Url = s.Url ?? "", Baslik = $"{s.Ad} · {DonemAd(donem)}",
                        Aciklama = $"{s.Periyot} Sabit Görev · {s.Grup}{(s.PeriyotNot == "" ? "" : " · " + s.PeriyotNot)}{(s.IcSaat == "" ? "" : " · Saat " + s.IcSaat)}{(s.Kriter == "" ? "" : " · " + s.Kriter)}{(ilk ? " · İlk Dönem: Termin Etkinleştirme Tarihine Göre Verildi" : "")}",
                        Olusturan = "Sistem", Atanan = atanan, Onayci = onayci, Tarih = simdi, Termin = termin.Date, Oncelik = Oncelikler.Contains(s.Oncelik) ? s.Oncelik : "Normal", SabitId = s.Id, Donem = donem, YasalSon = yasal
                    };
                    g.No = $"GRV-{simdi.Year}-{g.Id:0000}"; Olay(g, simdi, "Sistem", "Oluşturuldu", $"{g.Atanan}{(onayci == "" ? "" : " · Onay " + onayci)} · Termin {termin:dd.MM.yyyy}{(yasal.HasValue ? " · Yasal Son " + yasal.Value.ToString("dd.MM.yyyy") : "")}");
                    Vekil(g, simdi); d.Gorevler.Add(g); deg = true;
                }
            return deg;
        }
        static string _gunluk = "";
        /// <summary>Günde bir kez (ilk veri / rozet isteğinde): kütüphane tohumu, dönemi gelen sabit görevler, yinelenen toplantıların sıradaki oturumu. Merkez kilidi dışında çağrılır.</summary>
        static void GunlukIsler()
        {
            string bugun = DateTime.Today.ToString("yyyy-MM-dd"); if (_gunluk == bugun) return;
            try { lock (Kilit) { if (_gunluk == bugun) return; var d = Yukle(); bool deg = SabitTohum(d); deg |= SabitUret(d, DateTime.Today); deg |= ToplantiSiradaki(d, DateTime.Now); _gunluk = bugun; if (deg) Kaydet(); } }
            catch (Exception ex) { Console.WriteLine("[Görev Merkezi] günlük işler yapılamadı: " + ex.Message); }
        }
        /// <summary>Sabit görev onaya sunulmadan önce: zorunlu alanlar ve belgeler; ay sonu kapanışında bağlı görevlerin hepsi tamam olmalı (yönetici istisnası gerekçeli).</summary>
        static string SabitEksik(Depo_ d, GmGorev g)
        {
            if (g.SabitId == 0) return ""; var s = d.Sabitler.FirstOrDefault(x => x.Id == g.SabitId); if (s == null) return "";
            string F(string k) => g.Form.TryGetValue(k, out var v) ? v ?? "" : "";
            bool yok = F("beyanDurum") == "Verilmedi" || F("beyanDurum") == "Yükümlülük Yok";
            if (s.Tip == "Beyanname")
            {
                if (F("beyanDurum") == "") return "Beyanname durumunu seçin (Bilgileri Kaydet).";
                if (yok) return F("gerekce") == "" ? $"{F("beyanDurum")}: gerekçe yazın." : "";
                if (F("beyanDurum") != "Verildi" && F("beyanDurum") != "Düzeltme Beyannamesi Verildi") return "Beyanname henüz verilmedi; durum \"Verildi\" olmadan görev onaya sunulmaz.";
                if (F("verilmeTarihi") == "") return "Beyannamenin verilme tarihini girin.";
            }
            if (s.Tip == "Ay Sonu Kapanışı" && F("istisna") == "")
            {
                string ayOn = g.Donem.Length >= 7 ? g.Donem.Substring(0, 7) : g.Donem;
                var acik = d.Gorevler.Where(x => x.SabitId > 0 && x.Id != g.Id && x.Sirket == g.Sirket && x.Durum != "İptal" && Acik(x) && (x.Donem == g.Donem || (g.Donem.Length == 7 && x.Donem.StartsWith(ayOn + "-"))) && d.Sabitler.Any(y => y.Id == x.SabitId && y.Departman == s.Departman && y.Tip != "Ay Sonu Kapanışı")).ToList();
                if (acik.Count > 0) return $"Kapanış tamamlanamaz: {acik.Count} görev açık ({string.Join(", ", acik.Take(4).Select(x => x.Baslik.Split(new[] { " · " }, StringSplitOptions.None)[0]))}{(acik.Count > 4 ? "…" : "")}). Yetkili istisnası gerekçeyle kaydedilir.";
            }
            var eksik = s.ZorunluBelgeler.Where(z => (z != "Ödeme Dekontu" || F("odemeDurum") == "Ödendi" || F("odemeDurum") == "Kısmi Ödendi" || s.Tip != "Beyanname") && !g.Belgeler.Any(b => !b.Eski && b.Dosya != "" && b.Etiket == z)).ToList();
            return eksik.Count > 0 ? "Zorunlu belgeler eksik: " + string.Join(", ", eksik) + "." : "";
        }

        // ---------------- görev tanımları · vekil · departman yöneticisi ----------------
        /// <summary>Atanan kişi izindeyse (tanımındaki izin aralığı) görev vekiline yönlenir. Kilit içinde çağrılır.</summary>
        static void Vekil(GmGorev g, DateTime t)
        {
            var d = _d; if (d == null || BirimMi(g.Atanan)) return; var tn = d.Tanimlar.FirstOrDefault(x => Esit(x.Personel, g.Atanan)); if (tn == null || string.IsNullOrWhiteSpace(tn.Vekil) || Esit(tn.Vekil, g.Atanan)) return;
            string b = t.ToString("yyyy-MM-dd"); if (string.IsNullOrEmpty(tn.IzinBas) || string.CompareOrdinal(b, tn.IzinBas) < 0 || (!string.IsNullOrEmpty(tn.IzinBit) && string.CompareOrdinal(b, tn.IzinBit) > 0)) return;
            string eski = g.Atanan; g.Atanan = tn.Vekil; Olay(g, t, "Sistem", "Vekile Yönlendirildi", $"{eski} İzinli ({tn.IzinBas}{(tn.IzinBit == "" ? "" : " – " + tn.IzinBit)}) → {tn.Vekil}");
        }
        /// <summary>ad, atanan kişinin tanımlı yöneticisi mi (departman yöneticisi bağlı personelin görevlerini görür).</summary>
        static bool Bagli(string ad, string atanan) { if (string.IsNullOrEmpty(ad) || string.IsNullOrEmpty(atanan)) return false; lock (Kilit) { var d = Yukle(); return d.Tanimlar.Any(x => Esit(x.Personel, atanan) && Esit(x.Yonetici, ad)); } }

        // ---------------- toplantılar ----------------
        static string ToplantiUrl(int id) => "/GorevMerkezi?sekme=toplanti&toplanti=" + id;
        /// <summary>Toplantının her katılımcısı görev listesinde bir satırdır (TK-…): davet yanıtı ve katılım görev durumu olarak görünür; işlemi Toplantı Yönetimi'nde yapılır.</summary>
        static List<GmGorev> ToplantiYansit(Depo_ d)
        {
            var l = new List<GmGorev>();
            foreach (var t in d.Toplantilar)
                for (int n = 0; n < t.Katilimcilar.Count; n++)
                {
                    var k = t.Katilimcilar[n]; bool yapildi = t.Durum == "Yapıldı";
                    l.Add(new GmGorev
                    {
                        Id = t.Id * 100 + n, No = $"TPL-{t.Id:0000}", Tur = "Toplantı", Sirket = t.Sirket, Modul = "Toplantı Yönetimi", Url = ToplantiUrl(t.Id), Baslik = t.Konu, Aciklama = $"{t.Tarih:dd.MM.yyyy HH:mm} · {t.SureDk} Dk{(t.Yer == "" ? "" : " · " + t.Yer)}{(t.Gundem == "" ? "" : " · " + t.Gundem)}",
                        Olusturan = t.Olusturan, Atanan = k.Ad, Tarih = t.Gecmis.Count > 0 ? t.Gecmis[0].Zaman : t.Tarih, Termin = t.Tarih.Date, Oncelik = "Normal", Kaynak = "Toplanti", KaynakId = t.Id.ToString(), ToplantiId = t.Id,
                        Durum = t.Durum == "İptal" ? "İptal" : yapildi ? (k.Katildi == false ? "Reddedildi" : "Tamamlandı") : k.Yanit == "Katılacak" ? "İşleme Alındı" : k.Yanit == "Katılamayacak" ? "Reddedildi" : "Bekliyor",
                        Sonuc = yapildi ? (k.Katildi == false ? "Katılmadı" : "Katıldı") : k.Yanit == "Bekliyor" ? "" : k.Yanit, Tamamlanma = yapildi ? t.Tarih.AddMinutes(t.GercekSureDk > 0 ? t.GercekSureDk : t.SureDk) : (DateTime?)null, Tamamlayan = yapildi ? k.Ad : ""
                    });
                }
            return l;
        }
        /// <summary>Yinelenen toplantının tarihi geçtiyse dizinin sıradaki oturumu açılır (katılımcı yanıtları sıfırlanır).</summary>
        static bool ToplantiSiradaki(Depo_ d, DateTime simdi)
        {
            bool deg = false;
            foreach (var t in d.Toplantilar.Where(x => x.Tekrar != "Yok" && x.Durum != "İptal" && x.Tarih < simdi).ToList())
            {
                int seri = t.SeriId > 0 ? t.SeriId : t.Id; if (d.Toplantilar.Any(x => (x.SeriId == seri || x.Id == seri) && x.Tarih > t.Tarih)) continue;
                var yt = t.Tarih; for (int n = 0; n < 400 && yt <= simdi; n++) yt = t.Tekrar == "Günlük" ? yt.AddDays(1) : t.Tekrar == "Haftalık" ? yt.AddDays(7) : t.Tekrar == "Aylık" ? yt.AddMonths(1) : yt.AddYears(1);
                if (t.Tekrar == "Günlük") while (yt.DayOfWeek == DayOfWeek.Saturday || yt.DayOfWeek == DayOfWeek.Sunday) yt = yt.AddDays(1);
                var y = new GmToplanti { Id = ++d.SonToplantiId, Konu = t.Konu, Sirket = t.Sirket, Departman = t.Departman, Olusturan = t.Olusturan, Tarih = yt, SureDk = t.SureDk, Yer = t.Yer, Gundem = t.Gundem, Raporlar = t.Raporlar, Tekrar = t.Tekrar, SeriId = seri, Katilimcilar = t.Katilimcilar.Select(k => new GmKatilimci { Ad = k.Ad }).ToList() };
                y.Gecmis.Add(new GmOlay { Zaman = simdi, Kullanici = "Sistem", Islem = "Oluşturuldu", Aciklama = $"{t.Tekrar} Yinelenen Toplantı · Önceki {t.Tarih:dd.MM.yyyy}" }); d.Toplantilar.Add(y); t.SeriId = seri; deg = true;
            }
            return deg;
        }
        static object ToplantiDto(GmToplanti t, string ad, bool yon)
        {
            bool sahip = yon || Esit(t.Olusturan, ad), katilimci = t.Katilimcilar.Any(k => Esit(k.Ad, ad));
            return new
            {
                id = t.Id, konu = t.Konu, sirket = t.Sirket, departman = t.Departman, olusturan = t.Olusturan, tarih = t.Tarih.ToString("yyyy-MM-dd HH:mm"), sureDk = t.SureDk, gercekSureDk = t.GercekSureDk, yer = t.Yer, gundem = t.Gundem, raporlar = t.Raporlar, notlar = t.Notlar,
                tekrar = t.Tekrar, seriId = t.SeriId > 0 ? t.SeriId : (t.Tekrar != "Yok" ? t.Id : 0), durum = t.Durum, gecti = t.Durum == "Planlandı" && t.Tarih < DateTime.Now,
                katilimcilar = t.Katilimcilar.Select(k => new { ad = k.Ad, yanit = k.Yanit, yanitNot = k.YanitNot, katildi = k.Katildi }).ToList(),
                kararlar = t.Kararlar.Select(k => new { id = k.Id, metin = k.Metin, sorumlu = k.Sorumlu, termin = k.Termin, gorevId = k.GorevId > 0 ? "GM-" + k.GorevId : "", gorevNo = k.GorevNo }).ToList(),
                belgeler = t.Belgeler.OrderBy(b => b.Eski).ThenByDescending(b => b.Zaman).Select(b => new { id = b.Id, ad = b.Ad, etiket = b.Etiket, url = b.Url, dosya = b.Dosya != "", uzanti = Path.GetExtension(b.Ad ?? "").ToLowerInvariant(), boyut = b.Boyut, yukleyen = b.Yukleyen, zaman = Z(b.Zaman), surum = b.Surum, eski = b.Eski, onay = b.Onay, not = b.Not }).ToList(),
                gecmis = t.Gecmis.OrderBy(o => o.Zaman).Select(o => new { zaman = Z(o.Zaman), kullanici = o.Kullanici, islem = o.Islem, aciklama = o.Aciklama }).ToList(),
                yetki = new { duzenle = sahip && t.Durum != "İptal", yanit = katilimci && t.Durum == "Planlandı", belge = sahip || katilimci }
            };
        }
        static void TOlay(GmToplanti t, string kullanici, string islem, string aciklama) => t.Gecmis.Add(new GmOlay { Zaman = DateTime.Now, Kullanici = kullanici ?? "", Islem = islem, Aciklama = (aciklama ?? "").Trim() });

        // ---------------- ek veri (Veri ile birlikte döner) ----------------
        static object EkVeri(string ad, string birim, bool yon)
        {
            lock (Kilit)
            {
                var d = Yukle(); var bugun = DateTime.Today; if (!d.Agirliklar.ContainsKey("Genel")) d.Agirliklar["Genel"] = VarsayilanAgirlik();
                var hat = new List<object>(); void H(string tur, string renk, string metin, string id, DateTime? tarih) => hat.Add(new { tur, renk, metin, id, tarih = tarih?.ToString("yyyy-MM-dd") ?? "" });
                foreach (var g in d.Gorevler.Where(Acik))
                {
                    bool bende = Bende(g, ad, birim), onay = OnayBende(g, ad, birim), ust = yon || Bagli(ad, g.Atanan); string kim = bende ? "" : $" · {g.Atanan}"; var s = g.SabitId > 0 ? d.Sabitler.FirstOrDefault(x => x.Id == g.SabitId) : null;
                    if (g.Durum == "Onay Bekliyor") { if (onay) H("Onay Gerekiyor", "sari", $"{g.No} · {g.Baslik}", "GM-" + g.Id, g.Sunum); continue; }
                    if (!bende && !ust) continue;
                    if (g.YasalSon.HasValue) { int kalan = (g.YasalSon.Value.Date - bugun).Days; if (kalan < 0) H("Yasal Süre Geçti", "kirmizi", $"{g.No} · {g.Baslik} · {-kalan} Gün{kim}", "GM-" + g.Id, g.YasalSon); else if (kalan <= 7) H("Yasal Süre Yaklaşıyor", kalan <= 1 ? "kirmizi" : "sari", $"{g.No} · {g.Baslik} · {(kalan == 0 ? "Bugün" : kalan + " Gün Kaldı")}{kim}", "GM-" + g.Id, g.YasalSon); }
                    if (g.Termin.HasValue)
                    {
                        int kalan = (g.Termin.Value.Date - bugun).Days; int esik = s != null && s.Hatirlatma.Count > 0 ? s.Hatirlatma.Max() : 1; if (g.YasalSon.HasValue) esik = Math.Min(esik, 3);
                        if (kalan < 0) { if (bende || ust) H(bende ? "Görev Gecikti" : "Geciken Görev · Bağlı Personel", "kirmizi", $"{g.No} · {g.Baslik} · {-kalan} Gün{kim}", "GM-" + g.Id, g.Termin); }
                        else if (bende && kalan <= esik) H("Termin Yaklaşıyor", kalan == 0 ? "kirmizi" : "sari", $"{g.No} · {g.Baslik} · {(kalan == 0 ? "Bugün" : kalan + " Gün Kaldı")}", "GM-" + g.Id, g.Termin);
                        if (bende && s != null && kalan <= 3 && kalan >= 0) { var eksik = s.ZorunluBelgeler.Where(z => !g.Belgeler.Any(b => !b.Eski && b.Dosya != "" && b.Etiket == z)).ToList(); if (eksik.Count > 0) H("Belge Eksik", "sari", $"{g.No} · {g.Baslik} · {string.Join(", ", eksik)}", "GM-" + g.Id, g.Termin); }
                    }
                    if (bende && g.Durum == "Revize İstendi") H("Revize İstendi", "kirmizi", $"{g.No} · {g.Baslik}", "GM-" + g.Id, null);
                    // sabit görevler her dönem kendiliğinden açılır: "yeni görev" hatırlatması üretmez (termin · yasal süre · belge hatırlatmaları sürer)
                    if (bende && g.Durum == "Bekliyor" && g.Tarih.Date == bugun && g.SabitId == 0) H("Yeni Görev", "mavi", $"{g.No} · {g.Baslik} · {g.Olusturan}", "GM-" + g.Id, g.Tarih);
                }
                foreach (var t in d.Toplantilar.Where(x => x.Durum == "Planlandı" && x.Tarih.Date >= bugun))
                {
                    var k = t.Katilimcilar.FirstOrDefault(x => Esit(x.Ad, ad)); if (k == null && !Esit(t.Olusturan, ad)) continue; int kalan = (t.Tarih.Date - bugun).Days;
                    if (k != null && k.Yanit == "Bekliyor") H("Toplantı Daveti", "mor", $"{t.Konu} · {t.Tarih:dd.MM.yyyy HH:mm} · {t.Olusturan}", "TP-" + t.Id, t.Tarih);
                    else if (kalan <= 1) H(kalan == 0 ? "Bugün Toplantı" : "Yarın Toplantı", "mor", $"{t.Konu} · {t.Tarih:HH:mm}{(t.Yer == "" ? "" : " · " + t.Yer)}", "TP-" + t.Id, t.Tarih);
                }
                return new
                {
                    periyotlar = Periyotlar, sabitTipler = SabitTipler, tekrarlar = ToplantiTekrar_, isTanim = IsTanimVeri(d, ad, birim, yon),
                    sabitler = d.Sabitler.Select(s => new { id = s.Id, grup = s.Grup, ad = s.Ad, departman = s.Departman, periyot = s.Periyot, periyotNot = s.PeriyotNot, tip = s.Tip, oncelik = s.Oncelik, ofset = s.Ofset, icGun = s.IcGun, icSaat = s.IcSaat, ay = s.Ay, yasalOfset = s.YasalOfset, yasalGun = s.YasalGun, zorunluBelgeler = s.ZorunluBelgeler, url = s.Url, kriter = s.Kriter, agirlik = s.Agirlik, hatirlatma = s.Hatirlatma, aktif = s.Aktif, kapsam = s.Kapsam.Select(k => new { sirket = k.Sirket, aktif = k.Aktif, sorumlu = k.Sorumlu, onaylayan = k.Onaylayan, baslangic = k.Baslangic }).ToList() }).ToList(),
                    tanimlar = d.Tanimlar.Where(x => yon || Esit(x.Personel, ad) || Esit(x.Yonetici, ad)).Select(x => new { personel = x.Personel, sirketler = x.Sirketler, pozisyon = x.Pozisyon, yonetici = x.Yonetici, gorevTanimi = x.GorevTanimi, yetkiler = x.Yetkiler, raporlar = x.Raporlar, kriterler = x.Kriterler, vekil = x.Vekil, izinBas = x.IzinBas, izinBit = x.IzinBit, destek = x.DestekSirketler ?? new List<string>(), personelKodu = x.PersonelKodu ?? "", catiDepartman = x.CatiDepartman ?? "" }).ToList(),
                    sorumluSirketler = SorumluSirketler(), tanimBirimleri = TanimBirimleri, gorevDosya = GorevDosyaEk(ad, yon),
                    sablonlar = d.Sablonlar.Select(x => new { pozisyon = x.Pozisyon, gorevTanimi = x.GorevTanimi, yetkiler = x.Yetkiler, raporlar = x.Raporlar, kriterler = x.Kriterler }).ToList(),
                    toplantilar = d.Toplantilar.Where(t => yon || Esit(t.Olusturan, ad) || t.Katilimcilar.Any(k => Esit(k.Ad, ad))).OrderBy(t => t.Tarih).Select(t => ToplantiDto(t, ad, yon)).ToList(),
                    agirliklar = d.Agirliklar, tatiller = d.Tatiller.OrderBy(x => x.Length).ThenBy(x => x).ToList(), hatirlatmalar = hat, bagliPersonel = d.Tanimlar.Where(x => Esit(x.Yonetici, ad)).Select(x => x.Personel).ToList()
                };
            }
        }

        // ---------------- ek işlemler ----------------
        static bool TarihMi(string s) => DateTime.TryParseExact((s ?? "").Trim(), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out _);
        public static (bool Ok, string Mesaj) EkIslem(GmEkIstek i, string kod)
        {
            if (i == null) return (false, "Geçersiz istek."); string ad = OrnekVeri.KullaniciAdi(kod ?? ""), islem = (i.Islem ?? "").Trim(), not = Kirp(i.Not, 1000); bool yon = Yonetici(kod);
            if (string.IsNullOrWhiteSpace(ad)) return (false, "Kullanıcı tanınmadı.");
            bool yonetimIsi = islem.StartsWith("sabit") || islem.StartsWith("tanim") || islem.StartsWith("sablon") || islem.StartsWith("agirlik") || islem.StartsWith("tatil");
            if (yonetimIsi && !yon) return (false, "Bu tanımı yalnız yönetici değiştirir.");
            var sirketler = OrnekVeri.Sirketler.Select(s => s.Display).ToList();
            lock (Kilit)
            {
                var d = Yukle(); var t = DateTime.Now;
                switch (islem)
                {
                    case "sabitKaydet":
                    {
                        var s = i.Sabit; if (s == null) return (false, "Tanım boş."); s.Ad = Kirp(s.Ad, 120); s.Grup = Kirp(s.Grup, 60); if (s.Ad == "" || s.Grup == "") return (false, "Görev grubunu ve görev tanımını yazın.");
                        if (!Periyotlar.Contains(s.Periyot)) return (false, "Görev periyodunu seçin."); if (!SabitTipler.Contains(s.Tip)) s.Tip = "Genel"; if (!Birimler.Contains(s.Departman)) return (false, "İlgili departmanı seçin."); if (!Oncelikler.Contains(s.Oncelik)) s.Oncelik = "Normal";
                        s.Ofset = Math.Min(12, Math.Max(0, s.Ofset)); s.IcGun = Math.Min(31, Math.Max(0, s.IcGun)); s.YasalOfset = Math.Min(12, Math.Max(0, s.YasalOfset)); s.YasalGun = Math.Min(31, Math.Max(0, s.YasalGun)); s.Ay = Math.Min(12, Math.Max(0, s.Ay)); s.Agirlik = Math.Min(10, Math.Max(1, s.Agirlik));
                        if (s.Periyot == "Haftalık" && (s.IcGun < 1 || s.IcGun > 7)) return (false, "Haftalık görevde termin gününü seçin (Pazartesi – Pazar)."); if (s.Periyot == "Yıllık" && s.Ay == 0) return (false, "Yıllık görevde termin ayını seçin.");
                        if (s.YasalOfset > 0 && s.Periyot != "Yıllık" && s.YasalOfset < s.Ofset) return (false, "Yasal son tarih şirket içi terminden önce olamaz.");
                        s.PeriyotNot = Kirp(s.PeriyotNot, 60); s.IcSaat = Kirp(s.IcSaat, 5); s.Kriter = Kirp(s.Kriter, 500); s.Url = Kirp(s.Url, 300); if (s.Url != "" && (!s.Url.StartsWith("/") || s.Url.StartsWith("//"))) s.Url = "";
                        s.ZorunluBelgeler = (s.ZorunluBelgeler ?? new List<string>()).Select(x => Kirp(x, 60)).Where(x => x != "").Distinct().Take(10).ToList(); s.Hatirlatma = (s.Hatirlatma ?? new List<int>()).Where(x => x >= 0 && x <= 30).Distinct().OrderByDescending(x => x).Take(5).ToList();
                        var eski = d.Sabitler.FirstOrDefault(x => x.Id == s.Id);
                        if (d.Sabitler.Any(x => x.Id != s.Id && Esit(x.Ad, s.Ad) && Esit(x.Departman, s.Departman))) return (false, "Bu departmanda aynı adlı sabit görev var.");
                        if (eski == null) { s.Id = ++d.SonSabitId; s.Kapsam = new List<GmSabitKapsam>(); d.Sabitler.Add(s); } else { s.Kapsam = eski.Kapsam; d.Sabitler[d.Sabitler.IndexOf(eski)] = s; }
                        SabitUret(d, DateTime.Today); Kaydet(); return (true, $"{s.Ad}: sabit görev tanımı kaydedildi.");
                    }
                    case "sabitKapsam":
                    {
                        var s = d.Sabitler.FirstOrDefault(x => x.Id == i.Id); if (s == null) return (false, "Tanım bulunamadı."); string sirket = (i.Sirket ?? "").Trim(); if (!sirketler.Contains(sirket)) return (false, "Şirket seçin.");
                        string sorumlu = string.IsNullOrWhiteSpace(i.Sorumlu) ? "" : AtananCoz(i.Sorumlu), onaylayan = string.IsNullOrWhiteSpace(i.Onaylayan) ? "" : AtananCoz(i.Onaylayan);
                        if (sorumlu == null || onaylayan == null) return (false, "Sorumlu / onaylayan kişi bulunamadı."); if (sorumlu != "" && Esit(sorumlu, onaylayan)) return (false, "Sorumlu ile onaylayan aynı kişi olamaz.");
                        var k = s.Kapsam.FirstOrDefault(x => x.Sirket == sirket); if (k == null) { k = new GmSabitKapsam { Sirket = sirket }; s.Kapsam.Add(k); }
                        bool acildi = i.Aktif && !k.Aktif; k.Aktif = i.Aktif; k.Sorumlu = sorumlu; k.Onaylayan = onaylayan; if (acildi || k.Baslangic == "") k.Baslangic = t.ToString("yyyy-MM-dd");
                        int n = 0;
                        foreach (var g in d.Gorevler.Where(x => x.SabitId == s.Id && x.Sirket == sirket && Acik(x)))
                        {
                            if (!k.Aktif) { g.Durum = "İptal"; Olay(g, t, ad, "İptal Edildi", "Şirket Bu Yükümlülüğün Kapsamından Çıkarıldı" + (not == "" ? "" : " · " + not)); n++; continue; }
                            string ya = sorumlu != "" ? sorumlu : (BirimMi(s.Departman) ? s.Departman : "Muhasebe");   // açık görevler yeni sorumluya / onaylayana geçer
                            if (!Esit(ya, g.Atanan)) { string e = g.Atanan; g.Atanan = ya; Olay(g, t, ad, "Yönlendirildi", $"{e} → {ya} · Sabit Görev Sorumlusu Değişti"); n++; }
                            g.Onayci = onaylayan;
                        }
                        if (s.Aktif) SabitUret(d, DateTime.Today); Kaydet();
                        return (true, $"{s.Ad} · {sirket}: {(k.Aktif ? "kapsamda" : "kapsam dışı")}{(sorumlu == "" ? "" : " · sorumlu " + sorumlu)}{(n > 0 ? $" · {n} açık görev güncellendi" : "")}.");
                    }
                    case "tanimIsKaydet": case "tanimIsSil": return IsTanimIslem(d, i, islem);
                    case "tanimKisiListesi":
                    {
                        var tum = Kisiler(); var yeni = (i.KisiListesi ?? new List<string>()).Select(a => tum.FirstOrDefault(k => Esit(k.Ad, (a ?? "").Trim())).Ad).Where(a => a != null).Distinct().ToList();
                        d.KisiListesi = yeni; Kaydet(); return (true, yeni.Count == 0 ? "Kişi listesi sınırı kaldırıldı; herkes görünür." : $"Kişi listesi kaydedildi: {yeni.Count} kişi.");
                    }
                case "tanimKaydet":
                    {
                        var x = i.Tanim; if (x == null) return (false, "Tanım boş."); string kisi = Kisiler().FirstOrDefault(k => Esit(k.Ad, x.Personel)).Ad; if (kisi == null) return (false, "Personeli seçin."); x.Personel = kisi;
                        string K(string v) { if (string.IsNullOrWhiteSpace(v)) return ""; return Kisiler().FirstOrDefault(k => Esit(k.Ad, v)).Ad; }
                        x.Yonetici = K(x.Yonetici); x.Vekil = K(x.Vekil); if (x.Yonetici == null || x.Vekil == null) return (false, "Yönetici / vekil personel listesinde bulunamadı.");
                        if (Esit(x.Yonetici, kisi) || Esit(x.Vekil, kisi)) return (false, "Kişi kendisinin yöneticisi ya da vekili olamaz.");
                        x.IzinBas = (x.IzinBas ?? "").Trim(); x.IzinBit = (x.IzinBit ?? "").Trim(); if ((x.IzinBas != "" && !TarihMi(x.IzinBas)) || (x.IzinBit != "" && !TarihMi(x.IzinBit))) return (false, "İzin tarihleri geçersiz.");
                        if (x.IzinBas != "" && x.Vekil == "") return (false, "İzin aralığı girildiyse vekil personeli seçin."); if (x.IzinBit != "" && string.CompareOrdinal(x.IzinBit, x.IzinBas) < 0) return (false, "İzin bitişi başlangıçtan önce olamaz.");
                        var grup = SorumluSirketler(); x.Sirketler = SirketSec(x.Sirketler, grup); x.DestekSirketler = SirketSec(x.DestekSirketler, grup).Where(s => !x.Sirketler.Contains(s)).ToList(); x.PersonelKodu = Kirp(x.PersonelKodu, 20); x.CatiDepartman = Kirp(x.CatiDepartman, 60);
                        x.Pozisyon = Kirp(x.Pozisyon, 80); x.GorevTanimi = Kirp(x.GorevTanimi, 2000); x.Yetkiler = Kirp(x.Yetkiler, 1000); x.Raporlar = Kirp(x.Raporlar, 1000); x.Kriterler = Kirp(x.Kriterler, 1000);
                        d.Tanimlar.RemoveAll(y => Esit(y.Personel, kisi)); d.Tanimlar.Add(x); Kaydet(); return (true, $"{kisi}: görev tanımı kaydedildi.");
                    }
                    case "sablonKaydet":
                    {
                        var x = i.Sablon; if (x == null || string.IsNullOrWhiteSpace(x.Pozisyon)) return (false, "Pozisyon adını yazın."); x.Pozisyon = Kirp(x.Pozisyon, 80); x.GorevTanimi = Kirp(x.GorevTanimi, 2000); x.Yetkiler = Kirp(x.Yetkiler, 1000); x.Raporlar = Kirp(x.Raporlar, 1000); x.Kriterler = Kirp(x.Kriterler, 1000);
                        d.Sablonlar.RemoveAll(y => Esit(y.Pozisyon, x.Pozisyon)); d.Sablonlar.Add(x); Kaydet(); return (true, $"{x.Pozisyon}: pozisyon şablonu kaydedildi.");
                    }
                    case "sablonSil": { int n = d.Sablonlar.RemoveAll(y => Esit(y.Pozisyon, i.Pozisyon)); d.Agirliklar.Remove((i.Pozisyon ?? "").Trim()); Kaydet(); return (n > 0, n > 0 ? "Pozisyon şablonu silindi." : "Şablon bulunamadı."); }
                    case "agirlikKaydet":
                    {
                        if (i.Agirliklar == null || i.Agirliklar.Count == 0) return (false, "Ağırlık yok."); var anahtarlar = VarsayilanAgirlik().Keys.ToList();
                        foreach (var kv in i.Agirliklar)
                        {
                            string p = Kirp(kv.Key, 80); if (p == "") continue; var a = anahtarlar.ToDictionary(k => k, k => kv.Value != null && kv.Value.TryGetValue(k, out int v) ? Math.Max(0, v) : 0);
                            if (a.Values.Sum() == 0 && p != "Genel") { d.Agirliklar.Remove(p); continue; } if (a.Values.Sum() != 100) return (false, $"{p}: ağırlıkların toplamı %100 olmalı (şimdi %{a.Values.Sum()}).");
                            d.Agirliklar[p] = a;
                        }
                        Kaydet(); return (true, "Performans ağırlıkları kaydedildi.");
                    }
                    case "tatilKaydet":
                    {
                        var l = (i.Tatiller ?? new List<string>()).Select(x => (x ?? "").Trim()).Where(x => TarihMi(x) || (x.Length == 5 && TarihMi("2024-" + x))).Distinct().ToList(); d.Tatiller = l; Kaydet(); return (true, $"Tatil günleri kaydedildi ({l.Count} gün).");
                    }
                    case "toplantiKaydet":
                    {
                        var x = i.Toplanti; if (x == null) return (false, "Toplantı boş."); x.Konu = Kirp(x.Konu, 200); if (x.Konu == "") return (false, "Toplantı konusunu yazın."); if (x.Tarih.Year < 2000) return (false, "Toplantı tarihini ve saatini seçin.");
                        var kisiler = (x.Katilimcilar ?? new List<GmKatilimci>()).Select(k => Kisiler().FirstOrDefault(p => Esit(p.Ad, k?.Ad)).Ad).Where(a => a != null).Distinct().ToList(); if (kisiler.Count == 0) return (false, "En az bir katılımcı seçin.");
                        if (!ToplantiTekrar_.Contains(x.Tekrar)) x.Tekrar = "Yok"; x.SureDk = Math.Min(600, Math.Max(5, x.SureDk)); if (!string.IsNullOrEmpty(x.Sirket) && !sirketler.Contains(x.Sirket)) x.Sirket = ""; if (!string.IsNullOrEmpty(x.Departman) && !Birimler.Contains(x.Departman)) x.Departman = "";
                        var e = d.Toplantilar.FirstOrDefault(y => y.Id == x.Id);
                        if (e == null)
                        {
                            if (x.Tarih < t.AddMinutes(-5)) return (false, "Toplantı tarihi geçmişte olamaz.");
                            var y = new GmToplanti { Id = ++d.SonToplantiId, Konu = x.Konu, Sirket = x.Sirket ?? "", Departman = x.Departman ?? "", Olusturan = ad, Tarih = x.Tarih, SureDk = x.SureDk, Yer = Kirp(x.Yer, 120), Gundem = Kirp(x.Gundem, 2000), Raporlar = Kirp(x.Raporlar, 1500), Tekrar = x.Tekrar, Katilimcilar = kisiler.Select(a => new GmKatilimci { Ad = a, Yanit = Esit(a, ad) ? "Katılacak" : "Bekliyor" }).ToList() };
                            TOlay(y, ad, "Oluşturuldu", $"{y.Tarih:dd.MM.yyyy HH:mm} · {kisiler.Count} Katılımcı{(y.Tekrar == "Yok" ? "" : " · " + y.Tekrar + " Yinelenir")}"); d.Toplantilar.Add(y); Kaydet(); return (true, $"Toplantı açıldı: {y.Konu} · {y.Tarih:dd.MM.yyyy HH:mm} · {kisiler.Count} katılımcı.");
                        }
                        if (!yon && !Esit(e.Olusturan, ad)) return (false, "Toplantıyı yalnız oluşturan düzenler."); if (e.Durum == "İptal") return (false, "İptal edilmiş toplantı düzenlenmez.");
                        var deg = new List<string>(); if (e.Tarih != x.Tarih && e.Durum == "Planlandı") { deg.Add($"Tarih {e.Tarih:dd.MM.yyyy HH:mm} → {x.Tarih:dd.MM.yyyy HH:mm}"); e.Tarih = x.Tarih; foreach (var k in e.Katilimcilar.Where(k => !Esit(k.Ad, e.Olusturan))) { k.Yanit = "Bekliyor"; k.YanitNot = ""; } }
                        if (e.Konu != x.Konu) { deg.Add("Konu"); e.Konu = x.Konu; } e.Sirket = x.Sirket ?? ""; e.Departman = x.Departman ?? ""; e.SureDk = x.SureDk; e.Yer = Kirp(x.Yer, 120); e.Tekrar = x.Tekrar;
                        if (e.Gundem != Kirp(x.Gundem, 2000)) { deg.Add("Gündem"); e.Gundem = Kirp(x.Gundem, 2000); } e.Raporlar = Kirp(x.Raporlar, 1500); if (e.Notlar != Kirp(x.Notlar, 4000)) { deg.Add("Toplantı Notları"); e.Notlar = Kirp(x.Notlar, 4000); }
                        var yeni = kisiler.Where(a => !e.Katilimcilar.Any(k => Esit(k.Ad, a))).ToList(); var cikan = e.Katilimcilar.Where(k => !kisiler.Any(a => Esit(a, k.Ad))).Select(k => k.Ad).ToList();
                        if (yeni.Count > 0) { e.Katilimcilar.AddRange(yeni.Select(a => new GmKatilimci { Ad = a })); deg.Add("Eklenen: " + string.Join(", ", yeni)); } if (cikan.Count > 0) { e.Katilimcilar.RemoveAll(k => cikan.Contains(k.Ad)); deg.Add("Çıkarılan: " + string.Join(", ", cikan)); }
                        TOlay(e, ad, "Güncellendi", deg.Count > 0 ? string.Join(" · ", deg) : "Bilgiler"); Kaydet(); return (true, $"Toplantı güncellendi: {e.Konu}.");
                    }
                    case "toplantiYanit":
                    {
                        var e = d.Toplantilar.FirstOrDefault(y => y.Id == i.Id); if (e == null) return (false, "Toplantı bulunamadı."); var k = e.Katilimcilar.FirstOrDefault(y => Esit(y.Ad, ad)); if (k == null) return (false, "Bu toplantının katılımcısı değilsiniz.");
                        if (e.Durum != "Planlandı") return (false, "Toplantı kapandı."); string y2 = (i.Yanit ?? "").Trim(); if (y2 != "Katılacak" && y2 != "Katılamayacak") return (false, "Yanıtınızı seçin."); if (y2 == "Katılamayacak" && not == "") return (false, "Katılamama nedeninizi yazın.");
                        k.Yanit = y2; k.YanitNot = not; TOlay(e, ad, y2 == "Katılacak" ? "Katılacağını Bildirdi" : "Katılamayacağını Bildirdi", not); Kaydet(); return (true, $"{e.Konu}: yanıtınız kaydedildi ({y2}).");
                    }
                    case "toplantiSonuc":
                    {
                        var e = d.Toplantilar.FirstOrDefault(y => y.Id == i.Id); if (e == null) return (false, "Toplantı bulunamadı."); if (!yon && !Esit(e.Olusturan, ad)) return (false, "Toplantıyı yalnız oluşturan kapatır."); if (e.Durum == "İptal") return (false, "Toplantı iptal edilmiş.");
                        if (e.Tarih > t) return (false, "Toplantı henüz yapılmadı."); if (i.Katilim == null || i.Katilim.Count == 0) return (false, "Katılım durumlarını işaretleyin.");
                        foreach (var k in e.Katilimcilar) k.Katildi = i.Katilim.TryGetValue(k.Ad, out bool v) && v;
                        e.GercekSureDk = Math.Min(900, Math.Max(0, i.GercekSureDk)); if (i.Notlar != null) e.Notlar = Kirp(i.Notlar, 4000); e.Durum = "Yapıldı";
                        TOlay(e, ad, "Toplantı Yapıldı", $"{e.Katilimcilar.Count(k => k.Katildi == true)} / {e.Katilimcilar.Count} Katılım{(e.GercekSureDk > 0 ? " · " + e.GercekSureDk + " Dk" : "")}"); Kaydet(); return (true, $"{e.Konu}: toplantı kapatıldı.");
                    }
                    case "toplantiKarar":
                    {
                        var e = d.Toplantilar.FirstOrDefault(y => y.Id == i.Id); if (e == null) return (false, "Toplantı bulunamadı."); if (!yon && !Esit(e.Olusturan, ad)) return (false, "Kararı toplantıyı oluşturan yazar."); if (e.Durum == "İptal") return (false, "Toplantı iptal edilmiş.");
                        var k = i.Karar; string metin = Kirp(k?.Metin, 500); if (metin == "") return (false, "Kararı yazın."); string sorumlu = string.IsNullOrWhiteSpace(k.Sorumlu) ? "" : AtananCoz(k.Sorumlu); if (sorumlu == null) return (false, "Sorumlu kişi / birim bulunamadı.");
                        string termin = (k.Termin ?? "").Trim(); if (sorumlu != "" && !TarihMi(termin)) return (false, "Kararın terminini seçin."); if (termin != "" && TarihMi(termin) && DateTime.Parse(termin) < t.Date) return (false, "Termin bugünden önce olamaz.");
                        var kr = new GmKarar { Id = ++e.SonKararId, Metin = metin, Sorumlu = sorumlu, Termin = sorumlu == "" ? "" : termin };
                        if (sorumlu != "")   // karar göreve dönüşür: sorumlu ve terminle merkezde açılır, toplantıya bağlı kalır
                        {
                            var g = new GmGorev { Id = ++d.SonId, Tur = "Görev", Sirket = e.Sirket, Modul = "Toplantı Yönetimi", Url = ToplantiUrl(e.Id), Baslik = Kirp(metin, 200), Aciklama = $"Toplantı Kararı · {e.Konu} · {e.Tarih:dd.MM.yyyy HH:mm}{(metin.Length > 200 ? " · " + metin : "")}", Olusturan = ad, Atanan = sorumlu, Tarih = t, Termin = DateTime.Parse(termin), Oncelik = "Normal", ToplantiId = e.Id };
                            g.No = $"GRV-{t.Year}-{g.Id:0000}"; Olay(g, t, ad, "Oluşturuldu", $"{sorumlu} · Toplantı Kararı · {e.Konu}"); Vekil(g, t); d.Gorevler.Add(g); kr.GorevId = g.Id; kr.GorevNo = g.No;
                        }
                        e.Kararlar.Add(kr); TOlay(e, ad, "Karar Eklendi", metin + (sorumlu == "" ? "" : $" · {sorumlu} · Termin {DateTime.Parse(termin):dd.MM.yyyy} · {kr.GorevNo}")); Kaydet(); return (true, sorumlu == "" ? "Karar kaydedildi." : $"Karar göreve dönüştü: {kr.GorevNo} · {sorumlu}.");
                    }
                    case "toplantiIptal":
                    {
                        var e = d.Toplantilar.FirstOrDefault(y => y.Id == i.Id); if (e == null) return (false, "Toplantı bulunamadı."); if (!yon && !Esit(e.Olusturan, ad)) return (false, "Toplantıyı yalnız oluşturan iptal eder."); if (e.Durum != "Planlandı") return (false, "Yalnız planlanmış toplantı iptal edilir."); if (not == "") return (false, "İptal nedenini yazın.");
                        e.Durum = "İptal"; e.Tekrar = "Yok"; TOlay(e, ad, "İptal Edildi", not); Kaydet(); return (true, $"{e.Konu}: toplantı iptal edildi.");
                    }
                    default: return (false, "Tanımsız işlem.");
                }
            }
        }

        // ---------------- belgeler (görev GM-… · toplantı TP-…) ----------------
        static string BelgeDizin => string.IsNullOrEmpty(PersonelMaliyetKalici.Dizin) ? null : Path.Combine(PersonelMaliyetKalici.Dizin, "App_Data", "gorev-belge");
        static string BelgeYol(string on, GmBelge b) => BelgeDizin == null || string.IsNullOrEmpty(b.Dosya) ? null : Path.Combine(BelgeDizin, b.Dosya);
        static void BelgeDosyaSil(GmGorev g, GmBelge b) { try { var y = BelgeYol("", b); if (y != null && File.Exists(y)) File.Delete(y); } catch { } }
        /// <summary>Kimliğe göre belge listesi ve yetkiler. Kilit içinde çağrılır.</summary>
        static (List<GmBelge> L, string On, bool Gor, bool Yaz, GmGorev G, GmToplanti T) BelgeSahibi(Depo_ d, string kimlik, string ad, string birim, bool yon)
        {
            kimlik = (kimlik ?? "").Trim();
            if (kimlik.StartsWith("GM-") && int.TryParse(kimlik.Substring(3), out int gid)) { var g = d.Gorevler.FirstOrDefault(x => x.Id == gid); if (g == null) return (null, "", false, false, null, null); bool at = Bende(g, ad, birim), ol = Esit(g.Olusturan, ad) || OnayBende(g, ad, birim); return (g.Belgeler, "G" + g.Id, Gorunur(g, ad, birim, yon), yon || ((at || ol) && Acik(g)), g, null); }
            if (kimlik.StartsWith("TP-") && int.TryParse(kimlik.Substring(3), out int tid)) { var t = d.Toplantilar.FirstOrDefault(x => x.Id == tid); if (t == null) return (null, "", false, false, null, null); bool uye = yon || Esit(t.Olusturan, ad) || t.Katilimcilar.Any(k => Esit(k.Ad, ad)); return (t.Belgeler, "T" + t.Id, uye, uye && t.Durum != "İptal", null, t); }
            return (null, "", false, false, null, null);
        }
        /// <summary>Dosya yükler. Aynı belge türünden (etiket) ya da aynı adda dosya varsa yeni SÜRÜM olur, eskisi arşivde kalır; onaylı belgenin yeni sürümü yeniden onaya düşer.</summary>
        public static (bool Ok, string Mesaj) BelgeYukle(string kimlik, string kod, string dosyaAdi, string etiket, byte[] icerik)
        {
            string ad = OrnekVeri.KullaniciAdi(kod ?? ""), birim = BirimBul(ad); bool yon = Yonetici(kod); if (string.IsNullOrWhiteSpace(ad)) return (false, "Kullanıcı tanınmadı.");
            dosyaAdi = Kirp(Path.GetFileName(dosyaAdi ?? ""), 150); string uz = Path.GetExtension(dosyaAdi).ToLowerInvariant(); etiket = Kirp(etiket, 60);
            if (dosyaAdi == "" || !BelgeUzantilari.Contains(uz)) return (false, "Bu dosya türü yüklenemez (Excel, PDF, Word, CSV, görsel, metin, e-posta, zip)."); if (icerik == null || icerik.Length == 0) return (false, "Dosya boş."); if (icerik.Length > BelgeEnCok) return (false, "Dosya 20 MB sınırını aşıyor.");
            if (BelgeDizin == null) return (false, "Belge klasörü tanımlı değil.");
            lock (Kilit)
            {
                var d = Yukle(); var s = BelgeSahibi(d, kimlik, ad, birim, yon); if (s.L == null) return (false, "Kayıt bulunamadı."); if (!s.Yaz) return (false, "Bu kayda belge ekleme yetkiniz yok.");
                var t = DateTime.Now; var onceki = s.L.FirstOrDefault(b => !b.Eski && b.Dosya != "" && (etiket != "" && etiket != "Diğer Destekleyici Belge" ? b.Etiket == etiket : Esit(b.Ad, dosyaAdi)));
                int id = s.G != null ? ++s.G.SonBelgeId : ++s.T.SonBelgeId; var yeni = new GmBelge { Id = id, Ad = dosyaAdi, Etiket = etiket, Dosya = $"{s.On}_{id}{uz}", Boyut = icerik.Length, Yukleyen = ad, Zaman = t, Surum = onceki == null ? 1 : onceki.Surum + 1 };
                try { Directory.CreateDirectory(BelgeDizin); File.WriteAllBytes(Path.Combine(BelgeDizin, yeni.Dosya), icerik); } catch (Exception ex) { Console.WriteLine("[Görev Merkezi] belge yazılamadı: " + ex.Message); return (false, "Dosya kaydedilemedi."); }
                string ek = ""; if (onceki != null) { onceki.Eski = true; ek = $" · Sürüm {yeni.Surum}" + (onceki.Onay == "Onaylandı" ? " · Onaylı Belgenin Yeni Sürümü, Yeniden Onay Gerekir" : ""); }
                s.L.Add(yeni); string acik = $"{(etiket == "" ? "" : etiket + " · ")}{dosyaAdi}{ek}";
                if (s.G != null) Olay(s.G, t, ad, "Belge Yüklendi", acik); else TOlay(s.T, ad, "Belge Yüklendi", acik);
                Kaydet(); return (true, $"{dosyaAdi} yüklendi{(yeni.Surum > 1 ? " · sürüm " + yeni.Surum : "")}.");
            }
        }
        static string Mime(string uz) => uz == ".pdf" ? "application/pdf" : uz == ".png" ? "image/png" : uz == ".jpg" || uz == ".jpeg" ? "image/jpeg" : uz == ".gif" ? "image/gif" : uz == ".webp" ? "image/webp" : uz == ".txt" || uz == ".csv" ? "text/plain; charset=utf-8"
            : uz == ".xlsx" ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : uz == ".xls" ? "application/vnd.ms-excel" : uz == ".docx" ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : uz == ".doc" ? "application/msword" : "application/octet-stream";
        public static (string Yol, string Ad, string Mime, bool Icinde) BelgeDosya(string kimlik, int belgeId, string kod)
        {
            string ad = OrnekVeri.KullaniciAdi(kod ?? ""), birim = BirimBul(ad); bool yon = Yonetici(kod);
            lock (Kilit)
            {
                var s = BelgeSahibi(Yukle(), kimlik, ad, birim, yon); if (s.L == null || !s.Gor) return (null, null, null, false); var b = s.L.FirstOrDefault(x => x.Id == belgeId); if (b == null) return (null, null, null, false);
                var y = BelgeYol(s.On, b); if (y == null || !File.Exists(y)) return (null, null, null, false); string uz = Path.GetExtension(b.Ad).ToLowerInvariant();
                return (y, b.Ad, Mime(uz), uz == ".pdf" || uz == ".png" || uz == ".jpg" || uz == ".jpeg" || uz == ".gif" || uz == ".webp" || uz == ".txt");
            }
        }
        /// <summary>Excel / CSV dosyasının tablo ön izlemesi: çalışma sayfaları, sayfa başına en çok 300 satır × 40 sütun.</summary>
        public static object BelgeTablo(string kimlik, int belgeId, string kod)
        {
            var f = BelgeDosya(kimlik, belgeId, kod); if (f.Yol == null) return new { success = false, message = "Belge bulunamadı ya da görme yetkiniz yok." };
            string uz = Path.GetExtension(f.Ad).ToLowerInvariant(); const int SATIR = 300, SUTUN = 40; var sayfalar = new List<object>();
            try
            {
                if (uz == ".xlsx")
                {
                    using var wb = new ClosedXML.Excel.XLWorkbook(f.Yol);
                    foreach (var ws in wb.Worksheets)
                    {
                        var r = ws.RangeUsed(); var satirlar = new List<List<string>>(); int toplam = 0;
                        if (r != null) { toplam = r.RowCount(); int sut = Math.Min(SUTUN, r.ColumnCount()); foreach (var row in r.Rows().Take(SATIR)) { var h = new List<string>(); for (int c = 1; c <= sut; c++) h.Add(row.Cell(c).GetFormattedString()); satirlar.Add(h); } }
                        sayfalar.Add(new { ad = ws.Name, toplam, satirlar });
                    }
                }
                else if (uz == ".xls")
                {
                    using var fs = File.OpenRead(f.Yol); var wb = new NPOI.HSSF.UserModel.HSSFWorkbook(fs); var fmt = new NPOI.SS.UserModel.DataFormatter(new CultureInfo("tr-TR"));
                    for (int n = 0; n < wb.NumberOfSheets; n++)
                    {
                        var sh = wb.GetSheetAt(n); var satirlar = new List<List<string>>();
                        for (int r = sh.FirstRowNum; r <= sh.LastRowNum && satirlar.Count < SATIR; r++) { var row = sh.GetRow(r); var h = new List<string>(); if (row != null) for (int c = 0; c < Math.Min(SUTUN, (int)row.LastCellNum); c++) h.Add(row.GetCell(c) == null ? "" : fmt.FormatCellValue(row.GetCell(c))); satirlar.Add(h); }
                        sayfalar.Add(new { ad = sh.SheetName, toplam = sh.LastRowNum - sh.FirstRowNum + 1, satirlar });
                    }
                }
                else if (uz == ".csv")
                {
                    var tum = File.ReadAllLines(f.Yol, Encoding.UTF8); char ayrac = tum.Length > 0 && tum[0].Count(c => c == ';') >= tum[0].Count(c => c == ',') ? ';' : ',';
                    var satirlar = tum.Take(SATIR).Select(s => { var h = new List<string>(); var sb = new StringBuilder(); bool t = false; foreach (char c in s) { if (c == '"') t = !t; else if (c == ayrac && !t) { h.Add(sb.ToString()); sb.Clear(); } else sb.Append(c); } h.Add(sb.ToString()); return h.Take(SUTUN).ToList(); }).ToList();
                    sayfalar.Add(new { ad = "CSV", toplam = tum.Length, satirlar });
                }
                else return new { success = false, message = "Bu dosya türünün tablo ön izlemesi yok." };
            }
            catch (Exception ex) { Console.WriteLine("[Görev Merkezi] belge okunamadı: " + ex.Message); return new { success = false, message = "Dosya okunamadı." }; }
            return new { success = true, ad = f.Ad, sayfalar, satirSiniri = SATIR };
        }
    }
}
