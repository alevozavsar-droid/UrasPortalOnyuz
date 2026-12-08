// ============================================================
// VERGİ VE SGK RAPORU KAYITLARI (1 Ara 2026) — /VergiRaporu ekranının kalıcı kayıtları.
//   Kaynak şablon: Sirket_Vergi_SGK_Raporu_2026_Gelistirilmis_1.xlsx (Yönetim Özeti · Vergi Detayı · Vergi Takvimi · Geçmiş Dönem Borçları · Ayarlar). Şablon BOŞTUR (tutar yok);
//   bu dosya da örnek / tohum kayıt üretmez — yalnız kullanıcının girdiği tahakkuk, hesaplama ve ödemeler saklanır.
//   Yükümlülük takvimi (hangi ay hangi beyan, vade günü, hafta sonu / resmi tatil kaydırması) tarayıcıda üretilir (wwwroot/js/vergi-raporu.js); buradaki kayıt takvim satırına
//   şirket | yıl | rapor ayı | yükümlülük ile bağlanır (Elle = false). İşlem bazlı ek satırlar Elle = true; geçmiş dönem borçları Tip = "gecmis".
//   Her değişiklik İşlem Günlüğü'ne yazılır (kim, ne zaman, ne yaptı, eski → yeni değer); ekrandaki "kayıt geçmişi" bu günlükten okunur.
//   Saklama: App_Data/vergi-rapor.json (PersonelMaliyetKalici.Dizin altında). Dizin yoksa kayıtlar yalnız bellekte durur.
// ============================================================
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text.Encodings.Web;
using System.Text.Json;

namespace WebApplication3.Data
{
    public static partial class VergiRaporKayit
    {
        public static readonly string[] Durumlar = { "Uygulanır", "Kontrol Edilecek", "Uygulanmaz" };
        /// <summary>Nakit = banka / kasa; Mahsup = iade / alacaktan mahsup; Başka Şirket = borcu grup şirketi ödedi (cari üzerinden). Kalan borç hesabında üçü de düşülür.</summary>
        /// "Sayılmaz" = vergi hesabına işleyen ama ödeme sayılmayan hareket (tahakkuk ters kaydı, 368'e virman, teşvik / bordro netleştirmesi): kalan borcu düşürmez, Ödeme Sayılmayanlar sekmesinde listelenir.
        public static readonly string[] OdemeTurleri = { "Nakit", "Mahsup", "Başka Şirket", "Sayılmaz" };

        /// <summary>DAYANAK BELGE (1 Ara 2026, kullanıcı: "Muhtasar'a tıkladığımda kalem kalem hangi gider faturalarından nasıl çıktığını görebilmeliyim"): tahakkuku oluşturan kaynak belge
        /// (ücret bordrosu, kira faturası, serbest meslek makbuzu, tevkifatlı fatura …). Matrah × Oran = Tutar; belgelerin toplamı tahakkukla karşılaştırılır.</summary>
        public class Dayanak
        {
            public int Id { get; set; }
            public string Tur { get; set; }
            /// <summary>Belgenin bağlı olduğu hesaplama kalemi (ör. Muhtasar › Huzur Hakkı Stopajı).</summary>
            public string Kalem { get; set; }
            public string BelgeNo { get; set; }
            public string Tarih { get; set; }
            public string Cari { get; set; }
            public string Aciklama { get; set; }
            public decimal? Matrah { get; set; }
            public decimal? Oran { get; set; }
            public decimal Tutar { get; set; }
            public string Hesap { get; set; }
            public string Giren { get; set; }
            public DateTime Zaman { get; set; }
        }
        public class DayanakIstek { public KayitIstek Kayit { get; set; } public Dayanak Dayanak { get; set; } }

        public static string DayanakEkle(DayanakIstek g, string kisi)
        {
            var b = g?.Dayanak; if (b == null || g.Kayit == null) return "Belge okunamadı.";
            string tur = Kirp(b.Tur, 60); if (tur == "") return "Belge türü girilmeli.";
            if (!TarihMi(b.Tarih, out var tarih)) return "Belge tarihi geçersiz.";
            bool oranli = b.Matrah.HasValue && b.Oran.HasValue; if (oranli && (b.Oran < 0 || b.Oran > 100)) return "Oran 0 ile 100 arasında olmalı.";
            decimal tutar = Math.Round(oranli ? b.Matrah.Value * b.Oran.Value / 100m : b.Tutar, 2); if (tutar == 0 || Math.Abs(tutar) > 1_000_000_000_000m) return "Vergi tutarı girilmeli.";
            lock (Kilit)
            {
                var d = Yukle(); var (k, yeniK, hata) = BulYaDaAc(d, g.Kayit, kisi); if (hata != null) return hata;
                { string kh = KilitHata(d, k); if (kh != null) { if (yeniK) d.Kayitlar.Remove(k); return kh; } }
                var y = new Dayanak { Id = d.Kayitlar.SelectMany(x => x.Dayanaklar).Select(x => x.Id).DefaultIfEmpty(0).Max() + 1, Tur = tur, Kalem = Kirp(b.Kalem, 120), BelgeNo = Kirp(b.BelgeNo, 60), Tarih = tarih, Cari = Kirp(b.Cari, 120), Aciklama = Kirp(b.Aciklama, 300), Matrah = b.Matrah.HasValue ? Math.Round(b.Matrah.Value, 2) : (decimal?)null, Oran = b.Oran, Tutar = tutar, Hesap = Kirp(b.Hesap, 30), Giren = kisi, Zaman = DateTime.Now };
                k.Dayanaklar.Add(y);
                Gunluk(d, kisi, "Kaynak Belge Ekleme", k, $"{y.Tur}{(y.BelgeNo != "" ? " · " + y.BelgeNo : "")}{(y.Cari != "" ? " · " + y.Cari : "")} · {Para(y.Tutar)}" + (oranli ? $" (matrah {Para(y.Matrah)} × % {y.Oran})" : ""));
                Yaz();
            }
            return null;
        }

        public static string DayanakSil(SilIstek g, string kisi)
        {
            lock (Kilit)
            {
                var d = Yukle(); var k = d.Kayitlar.FirstOrDefault(x => x.Id == (g?.Id ?? 0)); if (k == null) return "Kayıt bulunamadı.";
                var b = k.Dayanaklar.FirstOrDefault(x => x.Id == g.OdemeId); if (b == null) return "Belge bulunamadı.";
                { string kh = KilitHata(d, k); if (kh != null) return kh; }
                k.Dayanaklar.Remove(b); Gunluk(d, kisi, "Kaynak Belge Silme", k, $"{b.Tur} · {b.BelgeNo} · {b.Cari} · {Para(b.Tutar)} silindi."); Yaz();
            }
            return null;
        }

        public class Kalem
        {
            public string Ad { get; set; }
            /// <summary>+1 eklenir, −1 düşülür.</summary>
            public int Isaret { get; set; } = 1;
            /// <summary>Matrah ve oran (%) doluysa tutar = matrah × oran / 100.</summary>
            public decimal? Matrah { get; set; }
            public decimal? Oran { get; set; }
            public decimal Tutar { get; set; }
            /// <summary>Kalemin bağlı olduğu muhasebe hesabı (ör. 391, 191, 190); boş olabilir.</summary>
            public string Hesap { get; set; }
        }

        public class HesapDetay
        {
            public string Sablon { get; set; }
            public List<Kalem> Kalemler { get; set; } = new List<Kalem>();
            public decimal Sonuc { get; set; }
            /// <summary>Sonuç eksi çıktıysa tahakkuk 0 yazılır; eksi tutar burada durur (ör. sonraki döneme devreden KDV).</summary>
            public decimal Devreden { get; set; }
            public string Not { get; set; }
            public string Hesaplayan { get; set; }
            public DateTime Zaman { get; set; }
        }

        public class Odeme
        {
            public int Id { get; set; }
            public string Tarih { get; set; }
            public decimal Tutar { get; set; }
            /// <summary>Nakit · Mahsup</summary>
            public string Tur { get; set; }
            /// <summary>Banka / ödeme kanalı (serbest metin).</summary>
            public string Kanal { get; set; }
            public string BelgeNo { get; set; }
            public string KarsiKod { get; set; }
            public string HesapKod { get; set; }
            public int NakitDoc { get; set; }
            public string Aciklama { get; set; }
            public string Giren { get; set; }
            public DateTime Zaman { get; set; }
        }

        public class Kayit
        {
            public int Id { get; set; }
            /// <summary>cari · gecmis</summary>
            public string Tip { get; set; }
            public string Sirket { get; set; }
            public int Yil { get; set; }
            /// <summary>Rapor ayı (vadenin ait olduğu ay) 1 … 12; geçmiş dönem borcunda 0.</summary>
            public int Ay { get; set; }
            public string Yukumluluk { get; set; }
            public string Kurum { get; set; }
            public string Donem { get; set; }
            /// <summary>Takvimde olmayan, kullanıcının eklediği satır.</summary>
            public bool Elle { get; set; }
            /// <summary>Tip = "yap" (yapilandirma taksiti): bagli yapilandirma ve taksit sirasi.</summary>
            /// <summary>Örnek Veri Yükle ile üretilmiş kayıt (OrnekSil hepsini kaldırır).</summary>
            public bool Ornek { get; set; }
            public int YapId { get; set; }
            public int TaksitNo { get; set; }
            public bool NakitAkis { get; set; } public string NakitSirket { get; set; } public string NakitVade { get; set; }
            public string BeyanVeren { get; set; } public DateTime? BeyanZamani { get; set; } public string Onaylayan { get; set; } public DateTime? OnayZamani { get; set; }
            public string Kaynak { get; set; }
            public List<Belge> Belgeler { get; set; } = new List<Belge>();
            /// <summary>Kesin vade (yyyy-MM-dd); boşsa takvimden hesaplanan vade geçerlidir.</summary>
            public string Vade { get; set; }
            public decimal? Tahakkuk { get; set; }
            public decimal? Ceza { get; set; }
            public string FisNo { get; set; }
            public string Aciklama { get; set; }
            public HesapDetay Hesap { get; set; }
            public List<Odeme> Odemeler { get; set; } = new List<Odeme>();
            public List<Dayanak> Dayanaklar { get; set; } = new List<Dayanak>();
            public string Giren { get; set; }
            public DateTime GirisZamani { get; set; }
            public string Guncelleyen { get; set; }
            public DateTime? GuncellemeZamani { get; set; }
        }

        public class Olay
        {
            public int Id { get; set; }
            public DateTime Zaman { get; set; }
            public string Kisi { get; set; }
            public string Islem { get; set; }
            public int KayitId { get; set; }
            public string Sirket { get; set; }
            public string Yukumluluk { get; set; }
            public string Donem { get; set; }
            public string Detay { get; set; }
        }

        public class HesapAyar { public string Yukumluluk { get; set; } public List<string> Kodlar { get; set; } = new List<string>(); }
        public class Hesap { public string Kod { get; set; } public string Ad { get; set; } }
        public class Yapilandirma
        {
            public int Id { get; set; }
            public string Sirket { get; set; }
            public string Kurum { get; set; }
            public string Ad { get; set; }
            public string DosyaNo { get; set; }
            public string Tarih { get; set; }
            public decimal Toplam { get; set; }
            public int TaksitSayisi { get; set; }
            public int PeriyotAy { get; set; }
            public string IlkTaksit { get; set; }
            public string Aciklama { get; set; }
            public List<string> Hesaplar { get; set; } = new List<string>();
            /// <summary>Bir takvim yılında süresinde ödenmeyebilecek taksit sayısı (6183/48 tecilinde 2; aksayan taksit izleyen ay içinde ödenmek şartıyla).</summary>
            public int IhlalHakki { get; set; } = 2;
            public bool NakitAkisaAktar { get; set; }
            public string NakitSirket { get; set; }
            public string AktaranKisi { get; set; }
            public DateTime? AktarimZamani { get; set; }
            public List<Belge> Belgeler { get; set; } = new List<Belge>();
            public string Giren { get; set; }
            public DateTime GirisZamani { get; set; }
            public string Guncelleyen { get; set; }
            public DateTime? GuncellemeZamani { get; set; }
        }
        public class Tatil { public string Tarih { get; set; } public string Ad { get; set; } }
        public class DurumAyar { public string Sirket { get; set; } public string Yukumluluk { get; set; } public string Durum { get; set; } }

        class Depo_
        {
            public List<Kayit> Kayitlar { get; set; } = new List<Kayit>();
            public List<Olay> Gunluk { get; set; } = new List<Olay>();
            public List<DurumAyar> Durumlar { get; set; } = new List<DurumAyar>();
            public List<Tatil> Tatiller { get; set; }
            public List<HesapAyar> Hesaplar { get; set; } = new List<HesapAyar>();
            public List<Hesap> OzelHesaplar { get; set; } = new List<Hesap>();
            public List<Yapilandirma> Yapilandirmalar { get; set; } = new List<Yapilandirma>();
            public List<SorumluAyar> Sorumlular { get; set; } = new List<SorumluAyar>();
            public decimal? GecikmeOrani { get; set; }
            public List<ButceSatir> Butceler { get; set; } = new List<ButceSatir>();
            public List<Mutabakat> Mutabakatlar { get; set; } = new List<Mutabakat>();
            // yönetim ve kontrol (Data/VergiRaporYonetim.cs, Data/VergiRaporGorev.cs)
            public List<YetkiAyar> Yetkiler { get; set; } = new List<YetkiAyar>();
            public List<DonemKilit> Kilitler { get; set; } = new List<DonemKilit>();
            public List<SirketAyar> SirketAyarlari { get; set; } = new List<SirketAyar>();
            public List<OranDonem> Oranlar { get; set; } = new List<OranDonem>();
            public bool NakitOtomatik { get; set; }
            public List<Gorev> Gorevler { get; set; } = new List<Gorev>();
            public List<NakitTahmin> NakitTahminler { get; set; } = new List<NakitTahmin>();
            public List<MaliVeri> MaliVeriler { get; set; } = new List<MaliVeri>();          // Data/VergiRaporAnaliz.cs
            public List<SimDuzeltme> Simulasyonlar { get; set; } = new List<SimDuzeltme>();
        }

        // ---- istekler
        public class KayitIstek : Kayit { public bool HesapKaydet { get; set; } }
        public class OdemeIstek { public KayitIstek Kayit { get; set; } public Odeme Odeme { get; set; } }
        public class SilIstek { public int Id { get; set; } public int OdemeId { get; set; } }
        public class AyarIstek { public List<DurumAyar> Durumlar { get; set; } public List<Tatil> Tatiller { get; set; } public List<HesapAyar> Hesaplar { get; set; } public List<Hesap> OzelHesaplar { get; set; } }

        static readonly object Kilit = new object();
        static Depo_ _d;
        static readonly JsonSerializerOptions Secenek = new JsonSerializerOptions { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping, PropertyNameCaseInsensitive = true, WriteIndented = true };
        static string Dosya => string.IsNullOrEmpty(PersonelMaliyetKalici.Dizin) ? null : Path.Combine(PersonelMaliyetKalici.Dizin, "App_Data", "vergi-rapor.json");

        /// <summary>2026 resmi tatilleri (tam gün) — şablonun Ayarlar sayfasından; arife günleri yarım gün olduğu için yoktur. Ayarlar sekmesinden değiştirilebilir.</summary>
        static List<Tatil> VarsayilanTatiller() => new List<Tatil>
        {
            new Tatil { Tarih = "2026-01-01", Ad = "Yılbaşı" },
            new Tatil { Tarih = "2026-03-20", Ad = "Ramazan Bayramı 1. Gün" }, new Tatil { Tarih = "2026-03-21", Ad = "Ramazan Bayramı 2. Gün" }, new Tatil { Tarih = "2026-03-22", Ad = "Ramazan Bayramı 3. Gün" },
            new Tatil { Tarih = "2026-04-23", Ad = "Ulusal Egemenlik ve Çocuk Bayramı" }, new Tatil { Tarih = "2026-05-01", Ad = "Emek ve Dayanışma Günü" }, new Tatil { Tarih = "2026-05-19", Ad = "Atatürk'ü Anma, Gençlik ve Spor Bayramı" },
            new Tatil { Tarih = "2026-05-27", Ad = "Kurban Bayramı 1. Gün" }, new Tatil { Tarih = "2026-05-28", Ad = "Kurban Bayramı 2. Gün" }, new Tatil { Tarih = "2026-05-29", Ad = "Kurban Bayramı 3. Gün" }, new Tatil { Tarih = "2026-05-30", Ad = "Kurban Bayramı 4. Gün" },
            new Tatil { Tarih = "2026-07-15", Ad = "Demokrasi ve Millî Birlik Günü" }, new Tatil { Tarih = "2026-08-30", Ad = "Zafer Bayramı" }, new Tatil { Tarih = "2026-10-29", Ad = "Cumhuriyet Bayramı" },
        };

        static string SirketStd(string s) => s == "Selvi" ? "Selvi Kimya" : s;
        static Depo_ Yukle()
        {
            if (_d != null) return _d;
            _d = new Depo_(); bool ilkKurulum = false;
            try { var f = Dosya; if (f != null && File.Exists(f)) _d = JsonSerializer.Deserialize<Depo_>(File.ReadAllText(f), Secenek) ?? new Depo_(); else ilkKurulum = f != null; }
            catch (Exception ex) { Console.WriteLine($"[Kalıcı] Vergi raporu kayıtları okunamadı: {ex.Message}"); }
            _d.Kayitlar ??= new List<Kayit>(); _d.Gunluk ??= new List<Olay>(); _d.Durumlar ??= new List<DurumAyar>(); _d.Tatiller ??= VarsayilanTatiller();
            foreach (var k in _d.Kayitlar) { k.Odemeler ??= new List<Odeme>(); k.Dayanaklar ??= new List<Dayanak>(); k.Belgeler ??= new List<Belge>(); }
            _d.Sorumlular ??= new List<SorumluAyar>(); _d.Butceler ??= new List<ButceSatir>(); _d.Mutabakatlar ??= new List<Mutabakat>();
            _d.Yetkiler ??= new List<YetkiAyar>(); _d.Kilitler ??= new List<DonemKilit>(); _d.SirketAyarlari ??= new List<SirketAyar>(); _d.Oranlar ??= new List<OranDonem>(); _d.Gorevler ??= new List<Gorev>(); _d.NakitTahminler ??= new List<NakitTahmin>(); _d.MaliVeriler ??= new List<MaliVeri>(); _d.Simulasyonlar ??= new List<SimDuzeltme>();
            _d.Hesaplar ??= new List<HesapAyar>(); _d.OzelHesaplar ??= new List<Hesap>(); _d.Yapilandirmalar ??= new List<Yapilandirma>(); foreach (var y in _d.Yapilandirmalar) y.Belgeler ??= new List<Belge>();
            // 8 Ara 2026 (şirket adı standardı "Selvi Kimya"): dosyada eski kısa adla ("Selvi") duran şirket alanları okunurken standart ada çevrilir; dosya elle değiştirilmez, sonraki yazımda yeni adla kaydedilir.
            foreach (var k in _d.Kayitlar) { k.Sirket = SirketStd(k.Sirket); k.NakitSirket = SirketStd(k.NakitSirket); foreach (var o in k.Odemeler ?? new List<Odeme>()) if (o?.Kanal != null && o.Kanal.StartsWith("Selvi Ödedi")) o.Kanal = "Selvi Kimya" + o.Kanal.Substring(5); }
            foreach (var y in _d.Yapilandirmalar) { y.Sirket = SirketStd(y.Sirket); y.NakitSirket = SirketStd(y.NakitSirket); }
            foreach (var x in _d.Gunluk) if (x != null) x.Sirket = SirketStd(x.Sirket);
            foreach (var x in _d.Durumlar) if (x != null) x.Sirket = SirketStd(x.Sirket);
            foreach (var x in _d.Mutabakatlar) if (x != null) x.Sirket = SirketStd(x.Sirket);
            foreach (var x in _d.SirketAyarlari) if (x != null) { x.Sirket = SirketStd(x.Sirket); x.Odeyen = SirketStd(x.Odeyen); }
            foreach (var x in _d.Gorevler) if (x != null) x.Sirket = SirketStd(x.Sirket);
            foreach (var x in _d.NakitTahminler) if (x != null) { x.Sirket = SirketStd(x.Sirket); x.Odeyen = SirketStd(x.Odeyen); }
            foreach (var x in _d.MaliVeriler) if (x != null) x.Sirket = SirketStd(x.Sirket);
            foreach (var x in _d.Simulasyonlar) if (x != null) x.Sirket = SirketStd(x.Sirket);
            // 2 Ara 2026 (kullanıcı: "grafikler gözükmemiş" — depodan alınan kopyada veri dosyası olmadığından rapor boş açılıyordu): veri dosyası HİÇ YOKSA
            // (yeni kurulum) "Örnek" işaretli veri bir kez üretilir. Dosya varsa — içi boş ya da okunamaz olsa bile — dokunulmaz; gerçek kayıt üretilmez.
            if (ilkKurulum)
            {
                try { OrnekYukle("Sistem"); Console.WriteLine($"[Kalıcı] Vergi raporu: veri dosyası yok, {_d.Kayitlar.Count} örnek kayıt üretildi."); }
                catch (Exception ex) { Console.WriteLine($"[Kalıcı] Vergi raporu örnek verisi üretilemedi: {ex.Message}"); }
            }
            return _d;
        }

        static void Yaz()
        {
            var f = Dosya; if (f == null) return;
            try { Directory.CreateDirectory(Path.GetDirectoryName(f)); File.WriteAllText(f, JsonSerializer.Serialize(_d, Secenek)); }
            catch (Exception ex) { Console.WriteLine($"[Kalıcı] Vergi raporu kayıtları yazılamadı: {ex.Message}"); }
        }

        /// <summary>Ekranın veri paketi: kayıtlar, günlük (yeniden eskiye), şirket bazında uygulanabilirlik ayarları, resmi tatiller.</summary>
        public static object Paket()
        {
            lock (Kilit)
            {
                var d = Yukle();
                return new { kayitlar = d.Kayitlar.ToList(), gunluk = d.Gunluk.OrderByDescending(x => x.Id).ToList(), durumlar = d.Durumlar.ToList(), tatiller = d.Tatiller.OrderBy(x => x.Tarih).ToList(), hesaplar = d.Hesaplar.ToList(), ozelHesaplar = d.OzelHesaplar.OrderBy(x => x.Kod).ToList(), yapilandirmalar = d.Yapilandirmalar.ToList() };
            }
        }

        static readonly CultureInfo Tr = CultureInfo.GetCultureInfo("tr-TR");
        static string Kirp(string s, int uzunluk) { s = (s ?? "").Trim(); return s.Length > uzunluk ? s.Substring(0, uzunluk) : s; }
        static string Para(decimal? v) => v.HasValue ? v.Value.ToString("N2", Tr) + " ₺" : "—";
        static bool TarihMi(string s, out string duz)
        {
            duz = ""; if (string.IsNullOrWhiteSpace(s)) return true;
            if (!DateTime.TryParseExact(s.Trim(), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var t)) return false;
            duz = t.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture); return true;
        }
        static string TarihYaz(string iso) => DateTime.TryParseExact(iso, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var t) ? t.ToString("dd.MM.yyyy") : "—";

        static void Gunluk(Depo_ d, string kisi, string islem, Kayit k, string detay)
            => d.Gunluk.Add(new Olay { Id = d.Gunluk.Count == 0 ? 1 : d.Gunluk.Max(x => x.Id) + 1, Zaman = DateTime.Now, Kisi = kisi, Islem = islem, KayitId = k?.Id ?? 0, Sirket = k?.Sirket ?? "", Yukumluluk = k?.Yukumluluk ?? "", Donem = k?.Donem ?? "", Detay = detay });

        /// <summary>Kaydı bulur; yoksa (takvim satırına ilk veri girişi, elle satır, geçmiş dönem borcu) açar. Kilit içinde çağrılır.</summary>
        static (Kayit Kayit, bool Yeni, string Hata) BulYaDaAc(Depo_ d, Kayit g, string kisi)
        {
            if (g == null) return (null, false, "Kayıt okunamadı.");
            if (g.Id > 0) { var m = d.Kayitlar.FirstOrDefault(x => x.Id == g.Id); return m == null ? (null, false, "Kayıt bulunamadı.") : (m, false, null); }
            string tip = g.Tip == "gecmis" ? "gecmis" : "cari", sirket = Kirp(g.Sirket, 60), yuk = Kirp(g.Yukumluluk, 80), kurum = Kirp(g.Kurum, 40), donem = Kirp(g.Donem, 60);
            if (sirket == "" || !Sirketler.Contains(sirket)) return (null, false, "Şirket seçilmeli.");
            if (yuk == "") return (null, false, "Yükümlülük seçilmeli.");
            if (tip == "cari" && (g.Yil < 2000 || g.Yil > 2100 || g.Ay < 1 || g.Ay > 12)) return (null, false, "Rapor yılı / ayı geçersiz.");
            if (tip == "gecmis" && donem == "") return (null, false, "Vergi dönemi girilmeli.");
            bool elle = tip == "gecmis" || g.Elle;
            if (!elle)
            {
                var m = d.Kayitlar.FirstOrDefault(x => x.Tip == "cari" && !x.Elle && x.Sirket == sirket && x.Yil == g.Yil && x.Ay == g.Ay && x.Yukumluluk == yuk);
                if (m != null) return (m, false, null);
            }
            var k = new Kayit { Id = d.Kayitlar.Count == 0 ? 1 : d.Kayitlar.Max(x => x.Id) + 1, Tip = tip, Sirket = sirket, Yil = tip == "gecmis" ? 0 : g.Yil, Ay = tip == "gecmis" ? 0 : g.Ay, Yukumluluk = yuk, Kurum = kurum, Donem = donem, Elle = elle, Giren = kisi, GirisZamani = DateTime.Now };
            d.Kayitlar.Add(k);
            return (k, true, null);
        }

        /// <summary>Tahakkuk / ceza / vade / fiş no / açıklama (ve istenirse hesaplama dökümü) kaydeder. Değişen her alan günlüğe eski → yeni değeriyle yazılır.</summary>
        public static string Kaydet(KayitIstek g, string kisi)
        {
            if (g == null) return "Kayıt okunamadı.";
            foreach (var v in new[] { g.Tahakkuk, g.Ceza }) if (v.HasValue && (v < 0 || v > 1_000_000_000_000m)) return "Tutar 0 ya da daha büyük olmalı.";
            if (!TarihMi(g.Vade, out var vade)) return "Vade tarihi geçersiz.";
            HesapDetay hesap = null;
            if (g.HesapKaydet)
            {
                if (g.Hesap == null || g.Hesap.Kalemler == null || g.Hesap.Kalemler.Count == 0) return "Hesaplama kalemi yok.";
                if (g.Hesap.Kalemler.Count > 40) return "En çok 40 hesaplama kalemi girilebilir.";
                hesap = new HesapDetay { Sablon = Kirp(g.Hesap.Sablon, 80), Not = Kirp(g.Hesap.Not, 400), Hesaplayan = kisi, Zaman = DateTime.Now };
                foreach (var x in g.Hesap.Kalemler)
                {
                    string ad = Kirp(x?.Ad, 120); if (ad == "") return "Hesaplama kaleminin adı boş olamaz.";
                    bool oranli = x.Matrah.HasValue && x.Oran.HasValue;
                    if (oranli && (x.Oran < 0 || x.Oran > 100)) return "Oran 0 ile 100 arasında olmalı.";
                    decimal tutar = Math.Round(oranli ? x.Matrah.Value * x.Oran.Value / 100m : x.Tutar, 2);
                    if (Math.Abs(tutar) > 1_000_000_000_000m) return "Hesaplama kalemi çok büyük.";
                    hesap.Kalemler.Add(new Kalem { Ad = ad, Isaret = x.Isaret < 0 ? -1 : 1, Matrah = oranli ? x.Matrah : null, Oran = oranli ? x.Oran : null, Tutar = tutar, Hesap = Kirp(x.Hesap, 30) });
                }
                // sonuç sunucuda yeniden toplanır (ekrandan gelen toplam kullanılmaz)
                decimal sonuc = hesap.Kalemler.Sum(x => x.Isaret * x.Tutar);
                hesap.Sonuc = Math.Round(sonuc, 2); hesap.Devreden = sonuc < 0 ? Math.Round(-sonuc, 2) : 0m;
            }
            lock (Kilit)
            {
                var d = Yukle(); var (k, yeni, hata) = BulYaDaAc(d, g, kisi); if (hata != null) return hata;
                { string kh = KilitHata(d, k); if (kh != null) { if (yeni) d.Kayitlar.Remove(k); return kh; } }   // kilitli rapor ayında tahakkuk / hesaplama değişmez
                var fark = new List<string>();
                void Degis(string ad, string eski, string yeniDeger) { if (eski != yeniDeger) fark.Add($"{ad}: {eski} → {yeniDeger}"); }
                decimal? tah = hesap != null ? Math.Max(0m, hesap.Sonuc) : (g.Tahakkuk.HasValue ? Math.Round(g.Tahakkuk.Value, 2) : (decimal?)null);
                decimal? ceza = g.Ceza.HasValue ? Math.Round(g.Ceza.Value, 2) : (decimal?)null;
                string fis = Kirp(g.FisNo, 60), acik = Kirp(g.Aciklama, 400);
                Degis("Tahakkuk", Para(k.Tahakkuk), Para(tah)); Degis("Ceza / Faiz", Para(k.Ceza), Para(ceza)); Degis("Kesin Vade", TarihYaz(k.Vade), TarihYaz(vade));
                Degis("Fiş No", string.IsNullOrEmpty(k.FisNo) ? "—" : k.FisNo, fis == "" ? "—" : fis); Degis("Açıklama", string.IsNullOrEmpty(k.Aciklama) ? "—" : k.Aciklama, acik == "" ? "—" : acik);
                k.Tahakkuk = tah; k.Ceza = ceza; k.Vade = vade; k.FisNo = fis; k.Aciklama = acik;
                if (k.Tip == "gecmis" || k.Elle)
                {
                    string donem = Kirp(g.Donem, 60), kurum = Kirp(g.Kurum, 40);
                    if (donem != "" && donem != k.Donem) { Degis("Vergi Dönemi", k.Donem, donem); k.Donem = donem; }
                    if (kurum != "" && kurum != k.Kurum) { Degis("Kurum", k.Kurum ?? "—", kurum); k.Kurum = kurum; }
                }
                else if (string.IsNullOrEmpty(k.Donem)) { k.Donem = Kirp(g.Donem, 60); k.Kurum = Kirp(g.Kurum, 40); }
                if (hesap != null)
                {
                    k.Hesap = hesap;
                    fark.Add($"Hesaplama ({hesap.Sablon}): " + string.Join(" ; ", hesap.Kalemler.Select(x => $"{(x.Isaret < 0 ? "−" : "+")} {x.Ad}{(string.IsNullOrEmpty(x.Hesap) ? "" : " [" + x.Hesap + "]")} {Para(x.Tutar)}")) + $" = {Para(hesap.Sonuc)}" + (hesap.Devreden > 0 ? $" (Devreden {Para(hesap.Devreden)}; Tahakkuk 0)" : ""));
                }
                if (!yeni && fark.Count > 0 && k.Onaylayan != null) { fark.Add("Onay düştü (önceki onaylayan " + k.Onaylayan + ")"); k.Onaylayan = null; k.OnayZamani = null; }
                if (!yeni) { k.Guncelleyen = kisi; k.GuncellemeZamani = DateTime.Now; }
                if (yeni || fark.Count > 0) Gunluk(d, kisi, hesap != null ? "Hesaplama Kaydı" : yeni ? (k.Tip == "gecmis" ? "Geçmiş Dönem Borcu Girişi" : "Tahakkuk Girişi") : "Düzeltme", k, fark.Count > 0 ? string.Join(" · ", fark) : "Kayıt açıldı.");
                Yaz();
            }
            return null;
        }

        /// <summary>Ödeme ekler (Nakit ya da Mahsup). Takvim satırında henüz kayıt yoksa önce kayıt açılır.</summary>
        public static string OdemeEkle(OdemeIstek g, string kisi)
        {
            var o = g?.Odeme; if (o == null || g.Kayit == null) return "Ödeme okunamadı.";
            if (o.Tutar <= 0 || o.Tutar > 1_000_000_000_000m) return "Ödeme tutarı 0'dan büyük olmalı.";
            if (string.IsNullOrWhiteSpace(o.Tarih) || !TarihMi(o.Tarih, out var tarih)) return "Ödeme tarihi girilmeli.";
            string tur = OdemeTurleri.Contains(o.Tur) ? o.Tur : null; if (tur == null) return "Ödeme türü Nakit, Mahsup ya da Başka Şirket olmalı.";
            lock (Kilit)
            {
                var d = Yukle(); var (k, yeni, hata) = BulYaDaAc(d, g.Kayit, kisi); if (hata != null) return hata;
                if (yeni && string.IsNullOrEmpty(k.Vade) && TarihMi(g.Kayit.Vade, out var vade)) k.Vade = vade;
                var od = new Odeme { Id = d.Kayitlar.SelectMany(x => x.Odemeler).Select(x => x.Id).DefaultIfEmpty(0).Max() + 1, Tarih = tarih, Tutar = Math.Round(o.Tutar, 2), Tur = tur, Kanal = Kirp(o.Kanal, 80), BelgeNo = Kirp(o.BelgeNo, 60), KarsiKod = Kirp(o.KarsiKod, 40), HesapKod = Kirp(o.HesapKod, 80), Aciklama = Kirp(o.Aciklama, 300), Giren = kisi, Zaman = DateTime.Now };
                k.Odemeler.Add(od);
                Gunluk(d, kisi, tur == "Mahsup" ? "Mahsup Kaydı" : "Ödeme Kaydı", k, $"{TarihYaz(od.Tarih)} · {Para(od.Tutar)} · {tur}" + (od.Kanal != "" ? " · " + od.Kanal : "") + (od.BelgeNo != "" ? " · Belge " + od.BelgeNo : "") + (od.Aciklama != "" ? " · " + od.Aciklama : ""));
                Yaz();
            }
            return null;
        }

        public static string OdemeSil(SilIstek g, string kisi)
        {
            lock (Kilit)
            {
                var d = Yukle(); var k = d.Kayitlar.FirstOrDefault(x => x.Id == (g?.Id ?? 0)); if (k == null) return "Kayıt bulunamadı.";
                var o = k.Odemeler.FirstOrDefault(x => x.Id == g.OdemeId); if (o == null) return "Ödeme bulunamadı.";
                { string kh = KilitHata(d, k); if (kh != null) return kh; }
                k.Odemeler.Remove(o);
                Gunluk(d, kisi, "Ödeme Silme", k, $"{TarihYaz(o.Tarih)} · {Para(o.Tutar)} · {o.Tur} (giren {o.Giren}, {o.Zaman:dd.MM.yyyy HH:mm}) silindi.");
                Yaz();
            }
            return null;
        }

        /// <summary>Kaydı siler: takvim satırı boş haline döner; elle satır ve geçmiş dönem borcu listeden kalkar. Silinen değerler günlükte kalır.</summary>
        public static string Sil(SilIstek g, string kisi)
        {
            lock (Kilit)
            {
                var d = Yukle(); var k = d.Kayitlar.FirstOrDefault(x => x.Id == (g?.Id ?? 0)); if (k == null) return "Kayıt bulunamadı.";
                { string kh = KilitHata(d, k); if (kh != null) return kh; }
                d.Kayitlar.Remove(k);
                Gunluk(d, kisi, "Kayıt Silme", k, $"Tahakkuk {Para(k.Tahakkuk)} · Ceza / Faiz {Para(k.Ceza)} · {k.Odemeler.Count} ödeme ({Para(k.Odemeler.Sum(x => x.Tutar))}) silindi.");
                Yaz();
            }
            return null;
        }

        /// <summary>YAPILANDIRMA (1 Ara 2026, kullanıcı: "SGK yapılandırması yapıldı, o da buraya eklensin"): yeni kayıtta taksitler üretilir — eşit taksit, kuruş farkı son taksitte;
        /// vade = ilk taksit vadesi + sıra × taksit aralığı (ay). Her taksit Tip = "yap" bir Kayit'tır (ödeme, inceleme penceresi, günlük ortak); tutarı / vadesi sonradan taksit bazında düzeltilebilir.
        /// Var olan kayıtta yalnız ad, dosya no, tarih, açıklama ve muhasebe hesapları değişir (taksitler yeniden üretilmez).</summary>
        public class TaksitGiris { public string Vade { get; set; } public decimal Tutar { get; set; } public decimal Faiz { get; set; } }
        /// <summary>Yeni yapılandırma isteği; Taksitler doluysa plan belgedeki gibi (taksit tutarı + tecil faizi + vade) aynen kurulur, boşsa eşit taksit üretilir.</summary>
        public class YapIstek : Yapilandirma { public List<TaksitGiris> Taksitler { get; set; } }
        /// <summary>Raporun şirket listesi: portal şirketleri + portal listesinde olmayan grup şirketleri (ALV Filo: 1 Ara 2026, vergi tecil planları bu şirkete ait).</summary>
        public static List<string> Sirketler => OrnekVeri.Sirketler.Select(s => s.Display).Concat(new[] { "ALV Filo", "Asia Kimya", "Avrasya", "URS Makine" }).GroupBy(s => s, StringComparer.OrdinalIgnoreCase).Select(g => g.Last()).ToList();   // aynı şirketin iki yazımı (Alv Filo / ALV Filo) tek satır: bu raporun kayıtlarındaki yazım kalır

        // ---------- ÖRNEK VERİ (1 Ara 2026, kullanıcı: "Grup Şirketleri KDV Durumu sana gönderdiğim gibi dolu gelsin, tüm rapor rakamlar olsun, örnek") ----------
        //   Ornek = true işaretli kayıtlar üretir; gerçek kayıtlara (ör. ALV Filo tecil planları) dokunmaz, gerçek kaydı olan takvim satırını atlar. OrnekSil hepsini kaldırır.
        //   Aralık rapor ayının KDV 1 satırları kullanıcının gönderdiği "Grup Şirketleri KDV Raporu Paneli" görüntüsündeki rakamlardır (01.01 – 01.12.2026 kümülatif; 190 · 191 · 391);
        //   öbür bütün tutarlar şirket ölçeğine göre ÜRETİLMİŞ örnek rakamlardır (sabit tohumlu, her yüklemede aynı).
        static readonly (string Sirket, decimal D190, decimal I191, decimal H391)[] KdvPanel =
        {
            ("Alv Kimya", 1230463.69m, 1854948.53m, 5780574.98m), ("ALV Filo", 23000.17m, 16810.95m, 0m), ("Asia Kimya", -1409667.34m, 1246452.09m, 1209752.54m), ("Avrasya", 0m, 760182.04m, 1813966.39m),
            ("Avrupa Paper", 4281532.72m, 47102.99m, 4127625.33m), ("Daf Kimya", -1657002.95m, 0m, 0m), ("Selvi Kimya", -8971120.37m, 6439452.84m, 9272456.28m), ("Uras Holding", 1606497.21m, 13392.72m, 1590000.00m),
            ("Uras Kimya", -15979039.34m, 389430554.62m, 6851751.09m), ("URS Makine", 213461.25m, 2540.00m, 0m),
        };
        static readonly (string Sirket, decimal Olcek)[] OrnekOlcek =
        {
            ("Uras Kimya", 900000m), ("Selvi Kimya", 700000m), ("Avrupa Paper", 450000m), ("Alv Kimya", 550000m), ("Daf Kimya", 120000m), ("Uras Kimya A.Ş.", 200000m), ("Uras Power", 150000m), ("Uras Holding", 90000m),
            ("ALV Filo", 40000m), ("Asia Kimya", 180000m), ("Avrasya", 160000m), ("URS Makine", 30000m),
        };
        /// <summary>Muhtasar beyannamesinin kalemleri (1 Ara 2026, kullanıcının verdiği liste; sıra önemlidir).</summary>
        public static readonly string[] MuhtasarKalemleri = { "Personel Gelir Vergisi", "Personel Damga Vergisi", "İşyeri Kira Stopajı", "Serbest Meslek Stopajı", "Huzur Hakkı Stopajı", "Kâr Dağıtımı Stopajı", "Diğer Stopaj Ödemeleri", "Beyanname Damga Vergisi" };
        static readonly string[] OrnekKisiler ={ "Nazlı Erdem", "Onur Bal", "Hülya Er", "Canan Su" };
        static readonly string[] OrnekBankalar = { "Ziraat Bankası", "Vakıfbank", "Halkbank", "İş Bankası", "Kasa" };
        static readonly string[] AyAdlari = { "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık" };

        /// <summary>Örnek kayıtlarda kullanılan vergi alt hesabı (kod + ad); gerçek alt hesaplar şirket hesap planından gelmelidir.</summary>
        static string VergiHesabi(string yuk) => yuk.StartsWith("KDV 1") ? "360.01.0001 Ödenecek KDV" : yuk.StartsWith("KDV 2") ? "360.02.0001 Sorumlu Sıfatıyla KDV" : yuk.StartsWith("Muhtasar") ? "360.04.0001 Gelir Vergisi Stopajı"
            : yuk.StartsWith("SGK") ? "361.01.0001 SGK Primleri" : yuk.StartsWith("Damga") ? "360.05.0001 Damga Vergisi" : yuk.StartsWith("Geçici") ? "371.01.0001 Geçici Kurumlar Vergisi" : yuk.StartsWith("Kurumlar") ? "370.01.0001 Kurumlar Vergisi"
            : yuk.StartsWith("Motorlu") ? "360.06.0001 Motorlu Taşıtlar Vergisi" : yuk.StartsWith("Geri") ? "360.03.0001 GEKAP" : "360.09.0001 Diğer Vergi ve Fonlar";

        static DateTime OrnekVade(int yil, int ay, int gun)
        {
            var t = gun == 0 ? new DateTime(yil, ay, DateTime.DaysInMonth(yil, ay)) : new DateTime(yil, ay, gun);
            while (t.DayOfWeek == DayOfWeek.Saturday || t.DayOfWeek == DayOfWeek.Sunday) t = t.AddDays(1);
            return t;
        }

        public static string OrnekSil(string kisi, bool gunlukYaz = true)
        {
            lock (Kilit)
            {
                var d = Yukle(); int n = d.Kayitlar.RemoveAll(x => x.Ornek); OrnekEkSil(d);
                if (gunlukYaz) { Gunluk(d, kisi, "Örnek Veri Silme", null, $"{n} örnek kayıt silindi; gerçek kayıtlara dokunulmadı."); Yaz(); }
            }
            return null;
        }

        public static string OrnekYukle(string kisi)
        {
            const int yil = 2026; var bugun = DateTime.Today;
            lock (Kilit)
            {
                OrnekSil(kisi, false);
                var d = Yukle(); var rnd = new Random(2026); int kimlik = d.Kayitlar.Count == 0 ? 0 : d.Kayitlar.Max(x => x.Id), odKimlik = d.Kayitlar.SelectMany(x => x.Odemeler).Select(x => x.Id).DefaultIfEmpty(0).Max(), eklenen = 0;
                decimal Aralik(decimal alt, decimal ust) => alt + (ust - alt) * (decimal)rnd.NextDouble();
                string Donem(int ay) => ay == 1 ? $"Aralık {yil - 1}" : $"{AyAdlari[ay - 2]} {yil}";
                Kayit Ekle(string sirket, int ay, string yuk, string kurum, string donem, decimal tah, HesapDetay hesap)
                {
                    if (d.Kayitlar.Any(x => !x.Ornek && x.Tip == "cari" && !x.Elle && x.Sirket == sirket && x.Yil == yil && x.Ay == ay && x.Yukumluluk == yuk)) return null;
                    string giren = OrnekKisiler[rnd.Next(OrnekKisiler.Length)];
                    var k = new Kayit { Id = ++kimlik, Ornek = true, Tip = "cari", Sirket = sirket, Yil = yil, Ay = ay, Yukumluluk = yuk, Kurum = kurum, Donem = donem, Tahakkuk = Math.Round(tah, 2), Hesap = hesap, FisNo = $"ÖRN-{yil % 100}{ay:00}-{kimlik:0000}", Aciklama = "Örnek Kayıt", Giren = giren, GirisZamani = new DateTime(yil, ay, 1).AddDays(rnd.Next(2, 18)).AddHours(9 + rnd.Next(8)).AddMinutes(rnd.Next(60)) };
                    if (hesap != null) { hesap.Hesaplayan = giren; hesap.Zaman = k.GirisZamani; }
                    d.Kayitlar.Add(k); eklenen++; return k;
                }
                void Ode(Kayit k, DateTime vade, int ay, string[] sirketler)
                {
                    if (k == null || (k.Tahakkuk ?? 0) <= 0) return;
                    double odemeOlasi = ay <= 9 ? 0.93 : ay == 10 ? 0.6 : ay == 11 ? 0.35 : 0;
                    if (rnd.NextDouble() > odemeOlasi) return;
                    bool gec = rnd.NextDouble() < 0.15; var tarih = gec ? vade.AddDays(rnd.Next(3, 25)) : vade.AddDays(-rnd.Next(0, 4)); if (tarih > bugun) tarih = bugun;
                    if (gec) k.Ceza = Math.Round(k.Tahakkuk.Value * Aralik(0.01m, 0.035m), 2);
                    decimal borc = k.Tahakkuk.Value + (k.Ceza ?? 0), tutar = ay >= 10 && rnd.NextDouble() < 0.3 ? Math.Round(borc * Aralik(0.4m, 0.7m), 2) : borc;
                    double z = rnd.NextDouble(); bool sgkMuh = k.Yukumluluk.StartsWith("SGK") || k.Yukumluluk.StartsWith("Muhtasar") || k.Yukumluluk.StartsWith("Geçici");
                    string tur = z < (sgkMuh ? 0.45 : 0.12) ? "Mahsup" : z < (sgkMuh ? 0.6 : 0.3) ? "Başka Şirket" : "Nakit";
                    string kanal = tur == "Mahsup" ? "KDV İade Mahsubu" : tur == "Başka Şirket" ? sirketler[rnd.Next(sirketler.Length)] + " Ödedi (Cari Üzerinden)" : OrnekBankalar[rnd.Next(OrnekBankalar.Length)];
                    if (tur == "Başka Şirket" && kanal.StartsWith(k.Sirket + " ")) { tur = "Nakit"; kanal = OrnekBankalar[0]; }
                    k.Odemeler.Add(new Odeme { Id = ++odKimlik, Tarih = tarih.ToString("yyyy-MM-dd"), Tutar = tutar, Tur = tur, Kanal = kanal, BelgeNo = (30000 + odKimlik).ToString(), KarsiKod = tur == "Mahsup" ? "190.01.0001" : tur == "Başka Şirket" ? $"320.01.{2000 + rnd.Next(1, 60):0000}" : kanal == "Kasa" ? "100.01.0001" : $"102.01.{rnd.Next(1, 9):0000}",
                        HesapKod = VergiHesabi(k.Yukumluluk), Aciklama = $"{k.Donem} {k.Yukumluluk} {(tur == "Mahsup" ? "Mahsup" : "Ödemesi")}", Giren = OrnekKisiler[rnd.Next(OrnekKisiler.Length)], Zaman = tarih.AddHours(10 + rnd.Next(7)).AddMinutes(rnd.Next(60)) });
                }
                // örnek kaynak belgeler: tahakkuk kalem kalem belgelere bölünür (son belge kuruş farkını alır); Muhtasar'da hesaplama dökümü de belgelerden kurulur
                int belgeKimlik = d.Kayitlar.SelectMany(x => x.Dayanaklar).Select(x => x.Id).DefaultIfEmpty(0).Max();
                string[] kiraci = { "Güneş Gayrimenkul Yatırım A.Ş.", "Marmara Depoculuk Ltd. Şti.", "Selim Aydın (Şahıs)", "Akçay İnşaat Emlak Ltd. Şti." }, smm = { "Yılmaz YMM Ltd. Şti.", "Av. Derya Koç", "Mert Danışmanlık (SMM)", "Dr. Okan Tuna (İşyeri Hekimi)", "Tez Mühendislik Müşavirlik" }, tevkifat = { "Atlas Lojistik A.Ş.", "Bera Güvenlik Hizmetleri Ltd.", "Temiz İş Tesis Yönetimi A.Ş.", "Kule İnşaat Taahhüt Ltd.", "Net Yemek Sanayi A.Ş.", "Delta İşgücü Temin Ltd." };
                Kayit Belgele(Kayit k)
                {
                    if (k == null || (k.Tahakkuk ?? 0) <= 0) return k;
                    decimal kalan = k.Tahakkuk.Value; var t0 = new DateTime(yil, k.Ay, 1).AddMonths(-1); string yuk = k.Yukumluluk;
                    void B(string tur, string cari, string acik, decimal oran, decimal pay, string hesap, bool son = false)
                    {
                        decimal tutar = son ? kalan : Math.Round(k.Tahakkuk.Value * pay, 2); if (tutar <= 0) return; kalan -= tutar;
                        k.Dayanaklar.Add(new Dayanak { Id = ++belgeKimlik, Tur = tur, BelgeNo = (tur.StartsWith("Ücret") || tur.StartsWith("SGK") ? "BRD-" : tur.StartsWith("Huzur") ? "HH-" : tur.Contains("Karar") ? "GK-" : tur.StartsWith("Serbest") ? "SMM-" : tur.StartsWith("Sözleşme") ? "SZL-" : "FTR-") + $"{yil % 100}{t0.Month:00}-{belgeKimlik:00000}", Tarih = t0.AddDays(rnd.Next(1, 27)).ToString("yyyy-MM-dd"), Cari = cari, Aciklama = acik, Matrah = Math.Round(tutar / oran * 100m, 2), Oran = oran, Tutar = tutar, Hesap = hesap, Giren = k.Giren, Zaman = k.GirisZamani });
                    }
                    if (yuk.StartsWith("Muhtasar"))
                    {
                        // 1 Ara 2026 (kullanıcının verdiği sekiz muhtasar kalemi): her belge bir kaleme bağlanır (Dayanak.Kalem); hesaplama dökümü kalem toplamlarından kurulur
                        int kn = rnd.Next(1, 3), sn = rnd.Next(2, 5), hn = rnd.Next(2, 4); decimal kiraPay = 0.16m / kn, smmPay = 0.12m / sn, ay0 = t0.Month;
                        void K(string kalem, int ilk) { foreach (var b in k.Dayanaklar.Skip(ilk)) b.Kalem = kalem; }
                        int n0 = k.Dayanaklar.Count; for (int i = 0; i < kn; i++) B("Kira Faturası / Makbuzu", kiraci[rnd.Next(kiraci.Length)], $"{AyAdlari[t0.Month - 1]} {t0.Year} işyeri / depo kirası · GVK 94/5", 20m, kiraPay * Aralik(0.8m, 1.2m), "360"); K(MuhtasarKalemleri[2], n0);
                        n0 = k.Dayanaklar.Count; for (int i = 0; i < sn; i++) B("Serbest Meslek Makbuzu", smm[rnd.Next(smm.Length)], "Danışmanlık / müşavirlik hizmeti · GVK 94/2", 20m, smmPay * Aralik(0.7m, 1.3m), "360"); K(MuhtasarKalemleri[3], n0);
                        n0 = k.Dayanaklar.Count; for (int i = 0; i < hn; i++) B("Huzur Hakkı Bordrosu", $"Yönetim Kurulu Üyesi ({i + 1})", $"{AyAdlari[t0.Month - 1]} {t0.Year} huzur hakkı · Yönetim Kurulu kararı {t0.Year}/{rnd.Next(1, 9):00}", 20m, 0.06m / hn * Aralik(0.8m, 1.2m), "360"); K(MuhtasarKalemleri[4], n0);
                        n0 = k.Dayanaklar.Count; if (t0.Month == 5 || t0.Month == 11) B("Kâr Dağıtım Kararı", "Ortaklar (Kâr Payı)", $"{t0.Year - (t0.Month == 5 ? 1 : 0)} yılı kâr payı dağıtımı · Genel Kurul kararı", 15m, Aralik(0.10m, 0.18m), "360"); K(MuhtasarKalemleri[5], n0);
                        n0 = k.Dayanaklar.Count; if (rnd.NextDouble() < 0.5) B("Yurt Dışı Hizmet Faturası", "Yurt Dışı Tedarikçi (Dar Mükellef)", "Yurt dışından alınan hizmet · KVK 30 stopajı", 20m, Aralik(0.01m, 0.04m), "360"); K(MuhtasarKalemleri[6], n0);
                        n0 = k.Dayanaklar.Count; B("Ücret Bordrosu", "Personel (Bordro)", $"{AyAdlari[t0.Month - 1]} {t0.Year} ücret ödemeleri damga vergisi", 0.759m, Aralik(0.025m, 0.04m), "360"); K(MuhtasarKalemleri[1], n0);
                        n0 = k.Dayanaklar.Count; decimal bd = Math.Min(kalan * 0.5m, Math.Round(700m + ay0 * 3m, 2));
                        k.Dayanaklar.Add(new Dayanak { Id = ++belgeKimlik, Kalem = MuhtasarKalemleri[7], Tur = "Beyanname", BelgeNo = $"MUHSGK-{yil % 100}{t0.Month:00}", Tarih = new DateTime(yil, k.Ay, 1).AddDays(20).ToString("yyyy-MM-dd"), Cari = "Vergi Dairesi", Aciklama = "Muhtasar ve Prim Hizmet Beyannamesi damga vergisi (maktu)", Tutar = bd, Hesap = "770.08.0002", Giren = k.Giren, Zaman = k.GirisZamani }); kalan -= bd;
                        n0 = k.Dayanaklar.Count; B("Ücret Bordrosu", "Personel (Bordro)", $"{AyAdlari[t0.Month - 1]} {t0.Year} ücret gelir vergisi stopajı", 15m, 0m, "360", true); K(MuhtasarKalemleri[0], n0);
                        var h = new HesapDetay { Sablon = "Muhtasar (Stopaj)", Not = "Örnek hesaplama · kaynak belgelerden", Hesaplayan = k.Giren, Zaman = k.GirisZamani };
                        foreach (string ad in MuhtasarKalemleri) { var bl = k.Dayanaklar.Where(x => x.Kalem == ad).ToList(); if (bl.Count > 0) h.Kalemler.Add(new Kalem { Ad = ad, Isaret = 1, Tutar = bl.Sum(x => x.Tutar), Hesap = ad.StartsWith("Beyanname") ? "770.08.0002" : "360" }); }
                        h.Sonuc = h.Kalemler.Sum(x => x.Tutar); k.Hesap = h;
                    }
                    else if (yuk.StartsWith("KDV 2"))
                    {
                        int n = rnd.Next(3, 6); decimal[] oranlar = { 10m, 14m, 18m, 4m };
                        for (int i = 0; i < n - 1; i++) B("Tevkifatlı Alış Faturası", tevkifat[rnd.Next(tevkifat.Length)], "Hizmet alımı · KDV tevkifatı (sorumlu sıfatıyla)", oranlar[rnd.Next(oranlar.Length)], Aralik(0.6m, 1.2m) / n, "360");
                        B("Tevkifatlı Alış Faturası", tevkifat[rnd.Next(tevkifat.Length)], "Hizmet alımı · KDV tevkifatı (sorumlu sıfatıyla)", 10m, 0m, "360", true);
                    }
                    else if (yuk.StartsWith("SGK")) { B("SGK Aylık Prim ve Hizmet Belgesi", "Personel (Bordro)", "İşçi + işveren payı (işsizlik dahil)", 37.5m, 0m, "361", true); }
                    else if (yuk.StartsWith("Damga")) { B("Sözleşme / Kâğıt", tevkifat[rnd.Next(tevkifat.Length)], "Hizmet sözleşmesi damga vergisi", 0.948m, Aralik(0.2m, 0.45m), "360"); B("Ücret Bordrosu", "Personel (Bordro)", "Ücret ödemeleri damga vergisi", 0.759m, 0m, "360", true); }
                    return k;
                }
                HesapDetay Kdv(decimal h391, decimal i191, decimal d190, string not)
                {
                    var h = new HesapDetay { Sablon = "KDV 1", Not = not, Kalemler = new List<Kalem> { new Kalem { Ad = "391 Hesaplanan KDV", Isaret = 1, Tutar = Math.Round(h391, 2), Hesap = "391" }, new Kalem { Ad = "191 İndirilecek KDV", Isaret = -1, Tutar = Math.Round(i191, 2), Hesap = "191" }, new Kalem { Ad = "190 Devreden KDV", Isaret = -1, Tutar = Math.Round(d190, 2), Hesap = "190" } } };
                    decimal s = h.Kalemler.Sum(x => x.Isaret * x.Tutar); h.Sonuc = Math.Round(s, 2); h.Devreden = s < 0 ? Math.Round(-s, 2) : 0m; return h;
                }
                var adlar = OrnekOlcek.Select(x => x.Sirket).Where(x => Sirketler.Contains(x)).ToArray();
                foreach (var (sirket, olcek) in OrnekOlcek.Where(x => Sirketler.Contains(x.Sirket)))
                {
                    decimal devreden = 0m;
                    for (int ay = 1; ay <= 11; ay++)
                    {
                        string donem = Donem(ay);
                        decimal h391 = olcek * Aralik(2.5m, 4.5m), i191 = h391 * Aralik(0.55m, 1.05m); var hk = Kdv(h391, i191, devreden, "Örnek hesaplama"); devreden = hk.Devreden;
                        Ode(Ekle(sirket, ay, "KDV 1", "GİB", donem, Math.Max(0m, hk.Sonuc), hk), OrnekVade(yil, ay, 28), ay, adlar);
                        Ode(Belgele(Ekle(sirket, ay, "KDV 2", "GİB", donem, olcek * Aralik(0.05m, 0.25m), null)), OrnekVade(yil, ay, 25), ay, adlar);
                        Ode(Belgele(Ekle(sirket, ay, "Muhtasar (Stopaj)", "GİB", donem, olcek * Aralik(0.15m, 0.35m), null)), OrnekVade(yil, ay, 26), ay, adlar);
                        Ode(Belgele(Ekle(sirket, ay, "SGK (İşsizlik Dahil)", "SGK", donem, olcek * Aralik(0.4m, 0.8m), null)), OrnekVade(yil, ay, 0), ay, adlar);
                        Ode(Belgele(Ekle(sirket, ay, "Damga Vergisi", "GİB", donem, olcek * Aralik(0.01m, 0.03m), null)), OrnekVade(yil, ay, 26), ay, adlar);
                        if (ay == 2 || ay == 5 || ay == 8 || ay == 11) Ode(Ekle(sirket, ay, "Geçici Kurumlar Vergisi", "GİB", ay == 2 ? $"{yil - 1} / IV. Dönem" : $"{yil} / {(ay == 5 ? "I" : ay == 8 ? "II" : "III")}. Dönem", olcek * Aralik(0.5m, 1.5m), null), OrnekVade(yil, ay, 17), ay, adlar);
                        if (ay == 4 && olcek >= 150000m) Ode(Ekle(sirket, ay, "Kurumlar Vergisi", "GİB", $"{yil - 1} Hesap Dönemi", olcek * Aralik(1m, 3m), null), OrnekVade(yil, ay, 0), ay, adlar);
                        if ((ay == 1 || ay == 7) && (sirket == "ALV Filo" || olcek >= 450000m)) Ode(Ekle(sirket, ay, "Motorlu Taşıtlar Vergisi", "GİB", $"{yil} / {(ay == 1 ? 1 : 2)}. Taksit", (sirket == "ALV Filo" ? 380000m : 45000m) * Aralik(0.8m, 1.2m), null), OrnekVade(yil, ay, 0), ay, adlar);
                        if ((ay == 1 || ay == 4 || ay == 7 || ay == 10) && olcek >= 450000m) Ode(Ekle(sirket, ay, "Geri Kazanım Katılım Payı (GEKAP)", "GİB", ay == 1 ? $"{yil - 1} / IV. Dönem" : $"{yil} / {(ay == 4 ? "I" : ay == 7 ? "II" : "III")}. Dönem", olcek * Aralik(0.03m, 0.09m), null), OrnekVade(yil, ay, 0), ay, adlar);
                    }
                }
                foreach (var p in KdvPanel.Where(x => Sirketler.Contains(x.Sirket)))
                {
                    var hk = Kdv(p.H391, p.I191, p.D190, "Kaynak: Grup Şirketleri KDV Raporu Paneli, 01.01.2026 – 01.12.2026 (kümülatif bakiye)");
                    Ekle(p.Sirket, 12, "KDV 1", "GİB", $"Kasım {yil}", Math.Max(0m, hk.Sonuc), hk);
                }
                foreach (var (sirket, donem, yuk, kurum, ana, ceza, odenen) in new[] { ("Selvi Kimya", "2024 / Kasım", "KDV 1", "GİB", 1850000m, 412000m, 600000m), ("Daf Kimya", "2025 / Mart", "SGK Primi", "SGK", 640000m, 96500m, 0m), ("Avrupa Paper", "2025 / II. Dönem", "Geçici Kurumlar Vergisi", "GİB", 925000m, 138750m, 925000m), ("Uras Holding", "2023", "Muhtasar (Stopaj)", "GİB", 310000m, 121000m, 150000m) })
                {
                    var k = new Kayit { Id = ++kimlik, Ornek = true, Tip = "gecmis", Sirket = sirket, Yukumluluk = yuk, Kurum = kurum, Donem = donem, Elle = true, Tahakkuk = ana, Ceza = ceza, FisNo = $"ÖRN-GD-{kimlik:0000}", Aciklama = "Örnek Kayıt", Giren = OrnekKisiler[rnd.Next(OrnekKisiler.Length)], GirisZamani = new DateTime(yil, 1, 5, 10, 30, 0) };
                    if (odenen > 0) k.Odemeler.Add(new Odeme { Id = ++odKimlik, Tarih = $"{yil}-0{rnd.Next(2, 9)}-15", Tutar = odenen, Tur = "Nakit", Kanal = OrnekBankalar[rnd.Next(4)], BelgeNo = $"DKT-{odKimlik:00000}", Aciklama = "Örnek Ödeme", Giren = k.Giren, Zaman = new DateTime(yil, 6, 15, 11, 0, 0) });
                    d.Kayitlar.Add(k); eklenen++;
                }
                // ödeme sayılmayan örnek hareketler (vergi hesabına işler ama ödeme değildir)
                var nedenler = new[] { "Tahakkuk Ters Kaydı", "368 Hesabına Virman (Vadesi Geçmiş Borca Aktarım)", "Teşvik Netleştirmesi (5510 / 6111)", "Bordro Netleştirmesi", "Tahakkuk Düzeltme Fişi" };
                foreach (var k in d.Kayitlar.Where(x => x.Ornek && x.Tip == "cari" && (x.Tahakkuk ?? 0) > 0 && (x.Yukumluluk.StartsWith("SGK") || x.Yukumluluk.StartsWith("Muhtasar"))).Where((x, i) => i % 9 == 4).Take(24))
                {
                    string neden = nedenler[rnd.Next(nedenler.Length)]; var t = OrnekVade(yil, k.Ay, 20);
                    k.Odemeler.Add(new Odeme { Id = ++odKimlik, Tarih = t.ToString("yyyy-MM-dd"), Tutar = Math.Round(k.Tahakkuk.Value * Aralik(0.05m, 0.4m), 2), Tur = "Sayılmaz", Kanal = neden, BelgeNo = (30000 + odKimlik).ToString(), KarsiKod = neden.StartsWith("368") ? "368.01.0001" : neden.StartsWith("Teşvik") ? "602.01.0001" : neden.StartsWith("Bordro") ? "335.01.0001" : "360.99.0001", HesapKod = VergiHesabi(k.Yukumluluk), Aciklama = $"{k.Donem} {neden}", Giren = OrnekKisiler[rnd.Next(OrnekKisiler.Length)], Zaman = t.AddHours(14) });
                }
                OrnekEk(d, rnd, yil);
                Gunluk(d, kisi, "Örnek Veri Yükleme", null, $"{eklenen} örnek kayıt üretildi ({yil}; Aralık KDV 1 satırları kullanıcının KDV Durum Raporu panelinden, öbürleri üretilmiş rakam). Gerçek kayıtlara dokunulmadı.");
                Yaz();
            }
            return null;
        }

        public static string YapKaydet(YapIstek g, string kisi)
        {
            if (g == null) return "Yapılandırma okunamadı.";
            string ad = Kirp(g.Ad, 80), dosya = Kirp(g.DosyaNo, 60), acik = Kirp(g.Aciklama, 400), kurum = Kirp(g.Kurum, 40);
            if (ad == "") return "Yapılandırma adı girilmeli.";
            if (!TarihMi(g.Tarih, out var tarih)) return "Yapılandırma tarihi geçersiz.";
            var hesaplar = (g.Hesaplar ?? new List<string>()).Select(q => Kirp(q, 30)).Where(q => q != "").Distinct().Take(30).ToList();
            lock (Kilit)
            {
                var d = Yukle();
                if (g.Id > 0)
                {
                    var p = d.Yapilandirmalar.FirstOrDefault(x => x.Id == g.Id); if (p == null) return "Yapılandırma bulunamadı.";
                    var fark = new List<string>();
                    if (p.Ad != ad) fark.Add($"Ad: {p.Ad} → {ad}"); if ((p.DosyaNo ?? "") != dosya) fark.Add($"Dosya No: {p.DosyaNo} → {dosya}"); if ((p.Tarih ?? "") != tarih) fark.Add($"Tarih: {TarihYaz(p.Tarih)} → {TarihYaz(tarih)}");
                    if ((p.Aciklama ?? "") != acik) fark.Add($"Açıklama: {p.Aciklama} → {acik}"); if (string.Join(",", p.Hesaplar ?? new List<string>()) != string.Join(",", hesaplar)) fark.Add($"Muhasebe hesapları: {string.Join(", ", hesaplar)}");
                    foreach (var k in d.Kayitlar.Where(x => x.Tip == "yap" && x.YapId == p.Id)) k.Yukumluluk = ad;
                    if (g.IhlalHakki != p.IhlalHakki && g.IhlalHakki >= 0 && g.IhlalHakki <= 12) { fark.Add($"Yıllık aksatma hakkı: {p.IhlalHakki} → {g.IhlalHakki}"); p.IhlalHakki = g.IhlalHakki; }
                    p.Ad = ad; p.DosyaNo = dosya; p.Tarih = tarih; p.Aciklama = acik; p.Hesaplar = hesaplar; p.Guncelleyen = kisi; p.GuncellemeZamani = DateTime.Now;
                    if (fark.Count > 0) { Gunluk(d, kisi, "Yapılandırma Düzeltme", null, string.Join(" · ", fark)); var o = d.Gunluk[d.Gunluk.Count - 1]; o.Sirket = p.Sirket; o.Yukumluluk = p.Ad; }
                    Yaz(); return null;
                }
                string sirket = Kirp(g.Sirket, 60);
                if (!Sirketler.Contains(sirket)) return "Şirket seçilmeli.";
                if (kurum == "") return "Kurum seçilmeli.";
                if (g.Toplam <= 0 || g.Toplam > 1_000_000_000_000m) return "Yapılandırılan toplam borç girilmeli.";
                var ozel = (g.Taksitler ?? new List<TaksitGiris>()).Where(x => x != null).ToList();
                if (ozel.Count > 0)
                {
                    if (ozel.Count > 240) return "En çok 240 taksit girilebilir.";
                    foreach (var x in ozel) { if (string.IsNullOrWhiteSpace(x.Vade) || !TarihMi(x.Vade, out var xv)) return "Taksit vadesi geçersiz."; x.Vade = xv; if (x.Tutar <= 0 || x.Faiz < 0) return "Taksit tutarı 0'dan büyük, faiz 0 ya da büyük olmalı."; }
                    if (Math.Abs(ozel.Sum(x => x.Tutar) - g.Toplam) > 0.005m) return $"Taksit tutarlarının toplamı ({Para(ozel.Sum(x => x.Tutar))}) yapılandırılan borca ({Para(g.Toplam)}) eşit değil.";
                    g.TaksitSayisi = ozel.Count; g.IlkTaksit = ozel[0].Vade; if (g.PeriyotAy < 1) g.PeriyotAy = 1;
                }
                if (g.TaksitSayisi < 1 || g.TaksitSayisi > 240) return "Taksit sayısı 1 ile 240 arasında olmalı.";
                if (g.PeriyotAy < 1 || g.PeriyotAy > 12) return "Taksit aralığı 1 ile 12 ay arasında olmalı.";
                if (string.IsNullOrWhiteSpace(g.IlkTaksit) || !TarihMi(g.IlkTaksit, out var ilk)) return "İlk taksit vadesi girilmeli.";
                var yeni = new Yapilandirma { Id = d.Yapilandirmalar.Count == 0 ? 1 : d.Yapilandirmalar.Max(x => x.Id) + 1, Sirket = sirket, Kurum = kurum, Ad = ad, DosyaNo = dosya, Tarih = tarih, Toplam = Math.Round(g.Toplam, 2), TaksitSayisi = g.TaksitSayisi, PeriyotAy = g.PeriyotAy, IlkTaksit = ilk, Aciklama = acik, Hesaplar = hesaplar, IhlalHakki = g.IhlalHakki >= 0 && g.IhlalHakki <= 12 ? g.IhlalHakki : 2, Giren = kisi, GirisZamani = DateTime.Now };
                d.Yapilandirmalar.Add(yeni);
                var ilkT = DateTime.ParseExact(ilk, "yyyy-MM-dd", CultureInfo.InvariantCulture); decimal taksit = Math.Floor(yeni.Toplam / yeni.TaksitSayisi * 100m) / 100m; int kimlik = d.Kayitlar.Count == 0 ? 0 : d.Kayitlar.Max(x => x.Id);
                for (int i = 0; i < yeni.TaksitSayisi; i++)
                {
                    var v = ozel.Count > 0 ? DateTime.ParseExact(ozel[i].Vade, "yyyy-MM-dd", CultureInfo.InvariantCulture) : ilkT.AddMonths(i * yeni.PeriyotAy);
                    decimal tutar = ozel.Count > 0 ? Math.Round(ozel[i].Tutar, 2) : i == yeni.TaksitSayisi - 1 ? yeni.Toplam - taksit * (yeni.TaksitSayisi - 1) : taksit;
                    decimal? faiz = ozel.Count > 0 && ozel[i].Faiz > 0 ? Math.Round(ozel[i].Faiz, 2) : (decimal?)null;
                    d.Kayitlar.Add(new Kayit { Id = ++kimlik, Tip = "yap", YapId = yeni.Id, TaksitNo = i + 1, Sirket = sirket, Yil = v.Year, Ay = v.Month, Yukumluluk = ad, Kurum = kurum, Donem = $"Taksit {i + 1} / {yeni.TaksitSayisi}", Elle = true, Vade = v.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture), Tahakkuk = tutar, Ceza = faiz, Giren = kisi, GirisZamani = DateTime.Now });
                }
                Gunluk(d, kisi, "Yapılandırma Girişi", null, $"{ad}{(dosya != "" ? " · Dosya " + dosya : "")} · Toplam {Para(yeni.Toplam)} · {yeni.TaksitSayisi} taksit" + (ozel.Count > 0 ? $" (belgedeki plan; tecil faizi toplamı {Para(ozel.Sum(x => x.Faiz))})" : $" × {Para(taksit)}") + $" · ilk vade {TarihYaz(ilk)} · {yeni.PeriyotAy} ayda bir");
                var ol = d.Gunluk[d.Gunluk.Count - 1]; ol.Sirket = sirket; ol.Yukumluluk = ad;
                Yaz();
            }
            return null;
        }

        // ---------- NAKİT AKIŞ PLANLAMA / PLANLI ÖDEMELER (1 Ara 2026, kullanıcı: "taksit planı kasa nakit akışa gönderilebilsin veya planlı ödemeler takibi olabilsin") ----------
        //   Kredi Raporu ile aynı yol (NakitAkisOrnek.KrediTaksitiYaz): açık her taksit Havale / EFT satırı olarak yazılır ve KURAL gereği doğrudan rapora geçmez —
        //   Nakit Akış Planlama › Yeni Ödeme Kaydı › Planlı Ödemeler'de onay bekler, onaylanınca rapora geçer. Anahtar "VRG-001|003" (yapılandırma | taksit); açılışta yeniden yazılır (AcilisSenkron),
        //   onaylar Nakit Akış kalıcı günlüğünden aynı anahtarla geri gelir. Tutar = taksit + tecil faizi − bu rapora girilmiş ödemeler. Aktarım kapatılınca ödenmemiş satırlar kaldırılır.
        public static string NakitAnahtar(int yapId, int taksitNo) => $"VRG-{yapId:000}|{taksitNo:000}";
        static (int Yazilan, int Kaldirilan, string Hata) NakitSenkron(Yapilandirma p, List<Kayit> taksitler, string kisi)
        {
            string sir = string.IsNullOrEmpty(p.NakitSirket) ? p.Sirket : p.NakitSirket, adina = sir == p.Sirket ? "" : $" ({p.Sirket} adına)";
            if (!CekAkibetOrnek.Sirketler.Any(s => s.Ad == sir)) return (0, 0, $"{sir} Nakit Akış Planlama'da tanımlı şirket değil; aktarılamadı.");
            string db = CekAkibetOrnek.DbName(sir); var anahtarlar = new HashSet<string>(); int yaz = 0, kal = 0;
            if (p.NakitAkisaAktar)
                foreach (var t in taksitler.Where(x => x.NakitAkis).OrderBy(x => x.TaksitNo))
                {
                    decimal kalan = (t.Tahakkuk ?? 0) + (t.Ceza ?? 0) - t.Odemeler.Where(o => o.Tur != "Sayılmaz").Sum(o => o.Tutar);
                    if (kalan <= 0 || !DateTime.TryParseExact(t.Vade, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var vade)) continue;
                    string anahtar = NakitAnahtar(p.Id, t.TaksitNo); anahtarlar.Add(anahtar);
                    var (m, _) = NakitAkisOrnek.KrediTaksitiYaz(db, anahtar, p.Kurum == "SGK" ? "SGK" : "Vergi Dairesi (GİB)", $"{(p.Kurum == "SGK" ? "SGK" : "Vergi")} Yapılandırma Taksidi {t.TaksitNo}/{taksitler.Count}", $"{(string.IsNullOrEmpty(p.DosyaNo) ? p.Ad : p.DosyaNo)} · {t.TaksitNo:00}/{taksitler.Count:00}", Math.Round(kalan, 2), vade, $"Vergi ve SGK Raporu{adina} · {p.Ad}", kisi);
                    if (m != null) { m.U_BagliBelgeTipi = "Yapılandırma Taksidi"; m.U_AliciHesapAdi = p.Ad; yaz++; }
                }
            foreach (var m in NakitAkisOrnek.KrediSatirlari($"VRG-{p.Id:000}|")) if (!anahtarlar.Contains(m.U_KrediTaksit) && m.U_Durum != "ÖDENDİ" && NakitAkisOrnek.KrediTaksitiKaldir(m.U_KrediTaksit, kisi) != null) kal++;
            return (yaz, kal, null);
        }
        public class AktarIstek { public int Id { get; set; } public bool Aktar { get; set; } public string Sirket { get; set; } public List<int> Taksitler { get; set; } }
        public static string NakitAktar(AktarIstek g, string kisi, out string mesaj)
        {
            mesaj = null; Yapilandirma p; List<Kayit> t;
            lock (Kilit)
            {
                var d = Yukle(); p = d.Yapilandirmalar.FirstOrDefault(x => x.Id == (g?.Id ?? 0)); if (p == null) return "Yapılandırma bulunamadı.";
                if (g.Aktar && !string.IsNullOrWhiteSpace(g.Sirket)) p.NakitSirket = g.Sirket.Trim();
                else if (g.Aktar && string.IsNullOrEmpty(p.NakitSirket) && !NakitteTanimli(p.Sirket) && OdeyenOf(d, p.Sirket) != null) p.NakitSirket = OdeyenOf(d, p.Sirket);   // Ayarlar › Şirketler'deki varsayılan ödeyen şirket
                t = d.Kayitlar.Where(x => x.Tip == "yap" && x.YapId == p.Id).ToList();
                var secili = g.Taksitler != null && g.Taksitler.Count > 0 ? t.Where(x => g.Taksitler.Contains(x.Id)).ToList() : t; foreach (var x in secili) x.NakitAkis = g.Aktar;
                p.NakitAkisaAktar = t.Any(x => x.NakitAkis); p.AktaranKisi = kisi; p.AktarimZamani = DateTime.Now;
            }
            var (yaz, kal, hata) = NakitSenkron(p, t, kisi);   // kilit dışında: Nakit Akış kendi kilidini alır
            lock (Kilit)
            {
                var d = Yukle(); if (hata != null) { p.NakitAkisaAktar = false; foreach (var x in t) x.NakitAkis = false; Yaz(); return hata; }
                Gunluk(d, kisi, g.Aktar ? "Nakit Akışa Gönderme" : "Nakit Akış Aktarımını Kapatma", null, g.Aktar ? $"{p.Ad}: {yaz} açık taksit Planlı Ödemeler'e yazıldı (onay bekliyor)." : $"{p.Ad}: {kal} ödenmemiş satır Nakit Akış'tan kaldırıldı.");
                var ol = d.Gunluk[d.Gunluk.Count - 1]; ol.Sirket = p.Sirket; ol.Yukumluluk = p.Ad; Yaz();
            }
            mesaj = g.Aktar ? $"{yaz} açık taksit Nakit Akış Planlama › Planlı Ödemeler'e gönderildi; orada onaylanınca rapora geçer." : $"Aktarım kapatıldı; {kal} ödenmemiş satır kaldırıldı.";
            return null;
        }
        /// <summary>Açılış ısınması: aktarımı açık yapılandırmaların taksit satırlarını yeniden yazar (Nakit Akış bellek içidir); Nakit Akış kalıcı günlüğünden ÖNCE çalışır.</summary>
        public static void AcilisSenkron()
        {
            List<(Yapilandirma, List<Kayit>)> l;
            lock (Kilit) { var d = Yukle(); l = d.Yapilandirmalar.Where(p => p.NakitAkisaAktar).Select(p => (p, d.Kayitlar.Where(x => x.Tip == "yap" && x.YapId == p.Id).ToList())).ToList(); }
            foreach (var (p, t) in l) NakitSenkron(p, t, p.AktaranKisi ?? "sistem");
        }
        /// <summary>Taksit satırlarının Nakit Akış'taki durumu: anahtar → Onay Bekliyor · Planlandı · ÖDENDİ … (ekrandaki "Nakit Akış" sütunu).</summary>
        public static Dictionary<string, string> NakitDurumlari()
        {
            List<int> idler; lock (Kilit) idler = Yukle().Yapilandirmalar.Where(p => p.NakitAkisaAktar).Select(p => p.Id).ToList();
            var s = new Dictionary<string, string>();
            foreach (int id in idler) foreach (var m in NakitAkisOrnek.KrediSatirlari($"VRG-{id:000}|")) s[m.U_KrediTaksit] = m.U_Durum == "ÖDENDİ" ? "Ödendi" : m.U_TalepDurumu == "Onay Bekliyor" ? "Onay Bekliyor" : (m.U_Durum ?? "Planlandı");
            return s;
        }

        // ---------- YAPILANDIRMA BELGELERİ (kullanıcı: "dosya no'ya tıkladığımda belge inceleme açılsın; kim yükledi, kim onay verdi, yapılandırma PDF") ----------
        public class Belge
        {
            public int Id { get; set; }
            public string Ad { get; set; }
            public string Dosya { get; set; }
            public string Tur { get; set; }
            public long Boyut { get; set; }
            public string Yukleyen { get; set; }
            public DateTime YuklemeZamani { get; set; }
            public string Onaylayan { get; set; }
            public DateTime? OnayZamani { get; set; }
        }
        public static string BelgeKlasor => string.IsNullOrEmpty(PersonelMaliyetKalici.Dizin) ? null : Path.Combine(PersonelMaliyetKalici.Dizin, "App_Data", "vergi-belgeler");
        public static string BelgeEkle(int yapId, string ad, string tur, byte[] icerik, string kisi)
        {
            if (icerik == null || icerik.Length == 0) return "Dosya seçilmedi."; if (icerik.Length > 25_000_000) return "Dosya 25 MB'tan büyük olamaz.";
            string uz = Path.GetExtension(ad ?? "").ToLowerInvariant(); if (uz != ".pdf" && uz != ".png" && uz != ".jpg" && uz != ".jpeg") return "Yalnız PDF ya da resim (PNG / JPG) yüklenebilir.";
            if (BelgeKlasor == null) return "Belge klasörü tanımlı değil.";
            lock (Kilit)
            {
                var d = Yukle(); var p = d.Yapilandirmalar.FirstOrDefault(x => x.Id == yapId); if (p == null) return "Yapılandırma bulunamadı.";
                int id = YeniBelgeId(d); string dosya = $"yap{yapId:000}-b{id:000}{uz}";
                Directory.CreateDirectory(BelgeKlasor); File.WriteAllBytes(Path.Combine(BelgeKlasor, dosya), icerik);
                p.Belgeler.Add(new Belge { Id = id, Ad = Kirp(Path.GetFileName(ad), 160), Dosya = dosya, Tur = Kirp(tur, 60) == "" ? "Yapılandırma Belgesi" : Kirp(tur, 60), Boyut = icerik.Length, Yukleyen = kisi, YuklemeZamani = DateTime.Now });
                Gunluk(d, kisi, "Belge Yükleme", null, $"{p.Ad}: {Path.GetFileName(ad)} ({icerik.Length / 1024} KB) yüklendi; onay bekliyor."); var ol = d.Gunluk[d.Gunluk.Count - 1]; ol.Sirket = p.Sirket; ol.Yukumluluk = p.Ad; Yaz();
            }
            return null;
        }
        public static (string Yol, string Ad) BelgeBul(int id)
        {
            lock (Kilit) { var b = Yukle().Yapilandirmalar.SelectMany(x => x.Belgeler).FirstOrDefault(x => x.Id == id); return b == null || BelgeKlasor == null ? (null, null) : (Path.Combine(BelgeKlasor, b.Dosya), b.Ad); }
        }
        /// <summary>islem: onay · onayKaldir · sil</summary>
        public static string BelgeIslem(int id, string islem, string kisi)
        {
            lock (Kilit)
            {
                var d = Yukle(); var p = d.Yapilandirmalar.FirstOrDefault(x => x.Belgeler.Any(b => b.Id == id)); if (p == null) return "Belge bulunamadı."; var b = p.Belgeler.First(x => x.Id == id);
                if (islem == "onay") { if (b.Onaylayan != null) return "Belge zaten onaylı."; b.Onaylayan = kisi; b.OnayZamani = DateTime.Now; }
                else if (islem == "onayKaldir") { b.Onaylayan = null; b.OnayZamani = null; }
                else if (islem == "sil") { p.Belgeler.Remove(b); try { File.Delete(Path.Combine(BelgeKlasor, b.Dosya)); } catch { /* dosya yoksa yoksay */ } }
                else return "İşlem tanınmadı.";
                Gunluk(d, kisi, islem == "onay" ? "Belge Onayı" : islem == "sil" ? "Belge Silme" : "Belge Onayını Kaldırma", null, $"{p.Ad}: {b.Ad} (yükleyen {b.Yukleyen}, {b.YuklemeZamani:dd.MM.yyyy HH:mm})"); var ol = d.Gunluk[d.Gunluk.Count - 1]; ol.Sirket = p.Sirket; ol.Yukumluluk = p.Ad; Yaz();
            }
            return null;
        }

        /// <summary>Yapılandırmayı taksitleri ve ödemeleriyle birlikte siler; silinen tutarlar günlükte kalır.</summary>
        public static string YapSil(SilIstek g, string kisi)
        {
            lock (Kilit)
            {
                var d = Yukle(); var p = d.Yapilandirmalar.FirstOrDefault(x => x.Id == (g?.Id ?? 0)); if (p == null) return "Yapılandırma bulunamadı.";
                var t = d.Kayitlar.Where(x => x.Tip == "yap" && x.YapId == p.Id).ToList();
                d.Kayitlar.RemoveAll(x => x.Tip == "yap" && x.YapId == p.Id); d.Yapilandirmalar.Remove(p);
                Gunluk(d, kisi, "Yapılandırma Silme", null, $"{p.Ad} · Toplam {Para(p.Toplam)} · {t.Count} taksit · {t.Sum(x => x.Odemeler.Count)} ödeme ({Para(t.Sum(x => x.Odemeler.Sum(o => o.Tutar)))}) silindi.");
                var ol = d.Gunluk[d.Gunluk.Count - 1]; ol.Sirket = p.Sirket; ol.Yukumluluk = p.Ad;
                Yaz();
            }
            return null;
        }

        /// <summary>Ayarlar: şirket × yükümlülük uygulanabilirliği (yalnız varsayılandan farklı olanlar gönderilir) ve resmi tatil listesi.</summary>
        public static string AyarKaydet(AyarIstek g, string kisi)
        {
            if (g == null) return "Ayar okunamadı.";
            var durumlar = new List<DurumAyar>(); var tatiller = new List<Tatil>();
            foreach (var x in g.Durumlar ?? new List<DurumAyar>())
            {
                string s = Kirp(x?.Sirket, 60), y = Kirp(x?.Yukumluluk, 80);
                if (s == "" || y == "" || !Durumlar.Contains(x.Durum)) return "Uygulanabilirlik ayarı tanınmadı.";
                durumlar.RemoveAll(z => z.Sirket == s && z.Yukumluluk == y); durumlar.Add(new DurumAyar { Sirket = s, Yukumluluk = y, Durum = x.Durum });
            }
            foreach (var x in g.Tatiller ?? new List<Tatil>())
            {
                if (string.IsNullOrWhiteSpace(x?.Tarih) || !TarihMi(x.Tarih, out var t)) return "Tatil tarihi geçersiz.";
                if (tatiller.All(z => z.Tarih != t)) tatiller.Add(new Tatil { Tarih = t, Ad = Kirp(x.Ad, 80) });
            }
            if (tatiller.Count > 400) return "Tatil listesi çok uzun.";
            lock (Kilit)
            {
                var d = Yukle();
                string Anahtar(DurumAyar z) => z.Sirket + "|" + z.Yukumluluk + "|" + z.Durum;
                var eskiD = d.Durumlar.Select(Anahtar).ToHashSet(); var yeniD = durumlar.Select(Anahtar).ToHashSet();
                var fark = new List<string>();
                foreach (var z in durumlar.Where(z => !eskiD.Contains(Anahtar(z)))) fark.Add($"{z.Sirket} · {z.Yukumluluk}: {z.Durum}");
                foreach (var z in d.Durumlar.Where(z => !yeniD.Contains(Anahtar(z)) && !durumlar.Any(q => q.Sirket == z.Sirket && q.Yukumluluk == z.Yukumluluk))) fark.Add($"{z.Sirket} · {z.Yukumluluk}: varsayılana döndü");
                var eskiT = d.Tatiller.Select(z => z.Tarih).ToHashSet(); var yeniT = tatiller.Select(z => z.Tarih).ToHashSet();
                foreach (var z in tatiller.Where(z => !eskiT.Contains(z.Tarih))) fark.Add($"Tatil eklendi: {TarihYaz(z.Tarih)} {z.Ad}");
                foreach (var z in d.Tatiller.Where(z => !yeniT.Contains(z.Tarih))) fark.Add($"Tatil kaldırıldı: {TarihYaz(z.Tarih)} {z.Ad}");
                d.Durumlar = durumlar; d.Tatiller = tatiller.OrderBy(z => z.Tarih).ToList();
                if (g.Hesaplar != null)
                {
                    var yeniH = g.Hesaplar.Where(z => z != null && !string.IsNullOrWhiteSpace(z.Yukumluluk)).Select(z => new HesapAyar { Yukumluluk = Kirp(z.Yukumluluk, 80), Kodlar = (z.Kodlar ?? new List<string>()).Select(q => Kirp(q, 30)).Where(q => q != "").Distinct().Take(30).ToList() }).ToList();
                    string Yaz2(IEnumerable<HesapAyar> l) => string.Join(" | ", l.OrderBy(z => z.Yukumluluk).Select(z => z.Yukumluluk + ": " + string.Join(", ", z.Kodlar)));
                    if (Yaz2(yeniH) != Yaz2(d.Hesaplar)) foreach (var z in yeniH.Where(z => Yaz2(new[] { z }) != Yaz2(d.Hesaplar.Where(q => q.Yukumluluk == z.Yukumluluk)))) fark.Add($"Muhasebe hesapları · {z.Yukumluluk}: {(z.Kodlar.Count > 0 ? string.Join(", ", z.Kodlar) : "—")}");
                    d.Hesaplar = yeniH;
                }
                if (g.OzelHesaplar != null)
                {
                    var yeniO = g.OzelHesaplar.Where(z => z != null && !string.IsNullOrWhiteSpace(z.Kod)).GroupBy(z => Kirp(z.Kod, 30)).Select(z => new Hesap { Kod = z.Key, Ad = Kirp(z.First().Ad, 120) }).Take(500).ToList();
                    foreach (var z in yeniO.Where(z => d.OzelHesaplar.All(q => q.Kod != z.Kod))) fark.Add($"Alt hesap eklendi: {z.Kod} {z.Ad}");
                    foreach (var z in d.OzelHesaplar.Where(z => yeniO.All(q => q.Kod != z.Kod))) fark.Add($"Alt hesap kaldırıldı: {z.Kod} {z.Ad}");
                    d.OzelHesaplar = yeniO;
                }
                if (fark.Count > 0) Gunluk(d, kisi, "Ayar Değişikliği", null, string.Join(" · ", fark));
                Yaz();
            }
            return null;
        }
    }
}
