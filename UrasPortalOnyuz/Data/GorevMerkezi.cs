// ============================================================
// GÖREV, BİLDİRİM VE TALEP YÖNETİM MERKEZİ — 8 Ara 2026
// Kullanıcı (Fiziksel Sayım · Kalan Bakiye Onayı ekran görüntüsüyle): "Fark Var ve Düzeltme Gönder işlemlerini merkezi bir Görev, Bildirim ve Talep Yönetim Merkezi ile entegre edelim.
//   Her kullanıcının kendisine atanan tüm görevleri, bildirimleri, düzeltme taleplerini ve rapor taleplerini tek ekran üzerinden dinamik olarak takip edebileceği bir yapı…
//   Görev durumları Bekliyor, İşleme Alındı, Devam Ediyor, Onay Bekliyor, Revize İstendi, Tamamlandı ve Gecikti şeklinde filtrelenebilir olmalı. Tüm modüllerden düzeltme, inceleme,
//   rapor hazırlama ve bilgi talep etme işlemleri bu merkeze entegre edilmeli. Kullanıcı göreve tıkladığında doğrudan ilgili rapora veya işlem kaydına ulaşabilmeli.
//   Yapılan düzeltmeler talebi oluşturan kişinin onayına sunulmalı. Gerekirse yeniden revize talep edilebilmeli ve tüm işlem geçmişi saklanmalı.
//   Ayrıca yönetim tarafında Personel Performans Analizi… Bu yapı yalnızca mizan raporuna özel olmamalı; merkezi, entegre, dinamik ve yetki bazlı bir görev yönetim mekanizması olmalı."
//
// YAPI
//   · Merkez kaydı (GmGorev): her modülden ve merkezin kendi "Yeni Talep" penceresinden açılır; kalıcıdır (App_Data/gorev-merkezi.json; PersonelMaliyetKalici.Dizin altında, PM_KALICI_DIZIN ile değişir).
//   · İş akışı: Bekliyor › İşleme Alındı › Devam Ediyor › Onay Bekliyor › Tamamlandı; onayı TALEBİ OLUŞTURAN verir, beğenmezse Revize İstendi (sayaç artar) ve atanan yeniden sunar.
//       "Gecikti" ayrı durum değildir: açık görevin termini geçmişse gecikmiştir (süzgeçte ve performansta ayrıca sayılır). Bildirim türünde onay yoktur (Okundu = Tamamlandı).
//   · Modül bağlantısı (Kaynak + KaynakId): modül kendi düzeltme kaydını açarken KaynakAc, düzeltilince KaynakSunuldu, yeniden açılınca KaynakRevize çağırır (iki yönlü: merkezden
//       "Onaya Sun" / "Revize İste" denince modülün kaydı da güncellenir — Baglar). Bağlı modüller: Konsolide Finansal Takip Paneli (fiziksel sayım farkı · muhasebe farkı · kalem notu) ve
//       Finansal Mizan Raporu › Ay Sonu Onayı (Düzeltme İste).
//   · Kendi görev motoru olan modüller (İhracat / Tahsilat cari düzeltme görevleri — IbkbOrnek; Vergi ve SGK görevleri — VergiRaporKayit) merkeze YANSITILIR: listede, süzgeçte ve
//       performansta yer alır, tıklanınca kendi ekranı açılır; işlemleri kendi ekranında yapılır (kayıt iki yerde tutulmaz).
//   · Yetki: yönetici (Yetki = A) bütün görevleri ve Personel Performans Analizi'ni görür; diğer kullanıcı yalnız oluşturduğu, kendisine ya da birimine atanan görevleri görür.
//       Atananın işlemleri (İşleme Al · Devam Ediyor · Onaya Sun) atanan kişi / birim üyesi, onay · revize · iptal talebi oluşturan (ya da yönetici) tarafından yapılır.
//
// BENİM VARSAYIMLARIM (kullanıcı onaylamadı): varsayılan termin önceliğe göre (Acil bugün · Yüksek +1 · Normal +3 · Düşük +7 gün); birim listesi ve kişi → birim eşlemesi
//   (portal yetki kodu + Konsolide İK Paneli bölümü); talebi oluşturan kendi kendine atadıysa onay adımı atlanır; İK / ödeme / satın alma TALEPLERİ (onay akışlı formlar) bu merkeze
//   alınmadı — onlar Onaylarım'da durur.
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
    public class GmOlay { public DateTime Zaman { get; set; } public string Kullanici { get; set; } = ""; public string Islem { get; set; } = ""; public string Aciklama { get; set; } = ""; }
    public class GmGorev
    {
        public int Id { get; set; } public string No { get; set; } = "";
        public string Tur { get; set; } = "Görev"; public string Sirket { get; set; } = ""; public string Modul { get; set; } = ""; public string Url { get; set; } = "";
        public string Baslik { get; set; } = ""; public string Aciklama { get; set; } = "";
        public string Olusturan { get; set; } = ""; public string Atanan { get; set; } = "";
        public DateTime Tarih { get; set; } public DateTime? Termin { get; set; } public string Oncelik { get; set; } = "Normal";
        public string Durum { get; set; } = "Bekliyor";                 // Bekliyor · İşleme Alındı · Devam Ediyor · Onay Bekliyor · Revize İstendi · Tamamlandı · İptal
        public DateTime? IslemeAlma { get; set; }                        // ilk yanıt (atanan işi üstlendi)
        public DateTime? IlkSunum { get; set; } public DateTime? Sunum { get; set; }   // ilk ve son onaya sunma (atananın işi bitirdiği an)
        public DateTime? Tamamlanma { get; set; }                        // talebi oluşturanın onayı
        public string Tamamlayan { get; set; } = ""; public string SonucNotu { get; set; } = ""; public string Onaylayan { get; set; } = ""; public string OnayNotu { get; set; } = ""; public int RevizeSayisi { get; set; }
        public string Kaynak { get; set; } = ""; public string KaynakId { get; set; } = "";   // modül bağlantısı ("" = merkezde açıldı)
        public List<GmOlay> Gecmis { get; set; } = new List<GmOlay>();
        // ---- 8 Ara 2026 kapsamlı yönetim merkezi (kullanıcı şartnamesi, 25 başlık) ----
        /// <summary>Belgeler: bağlantı (portal içi canlı belge — Muavin Detayı, Cari Ekstre…) ya da yüklenen dosya (sürümlü; eski sürüm Eski = true ile arşivde kalır).</summary>
        public List<GmBelge> Belgeler { get; set; } = new List<GmBelge>(); public int SonBelgeId { get; set; }
        /// <summary>Termin değiştiyse ilk termin (gerekçesi geçmişte).</summary>
        public DateTime? IlkTermin { get; set; }
        /// <summary>Onayı verecek kişi / birim; boşsa talebi oluşturan. Sabit görevde tanımdaki "Onaylayacak Personel".</summary>
        public string Onayci { get; set; } = "";
        /// <summary>Yapısal sonuç (seçilebilir · süzülebilir): Onaylandı · Reddedildi · Mutabık · Mutabık Değil · Fark Var; Fark = bildirilen fark tutarı.</summary>
        public string Sonuc { get; set; } = ""; public decimal? Fark { get; set; }
        /// <summary>Bilgi / Belge Bekleniyor: kimden beklendiği; BeklemeSaat = personelin sorumluluğu dışındaki bekleme (performansta ayrı tutulur).</summary>
        public string BekleNeden { get; set; } = ""; public DateTime? BeklemeBas { get; set; } public double BeklemeSaat { get; set; }
        /// <summary>Sabit / periyodik görev: tanım kimliği, dönem ("2026-11" · "2026-12-08" · "2026-W50" · "2026-Q3" · "2026"), yasal son tarih, görev türüne özgü dinamik alanlar ve ödeme kayıtları.</summary>
        public int SabitId { get; set; } public string Donem { get; set; } = ""; public DateTime? YasalSon { get; set; }
        public Dictionary<string, string> Form { get; set; } = new Dictionary<string, string>(); public List<GmOdeme> Odemeler { get; set; } = new List<GmOdeme>();
        public int ToplantiId { get; set; }
    }
    public class GmBelge
    {
        public int Id { get; set; } public string Ad { get; set; } = ""; public string Etiket { get; set; } = ""; public string Url { get; set; } = ""; public string Dosya { get; set; } = ""; public long Boyut { get; set; }
        public string Yukleyen { get; set; } = ""; public DateTime Zaman { get; set; } public int Surum { get; set; } = 1; public bool Eski { get; set; }
        /// <summary>"" | Onaylandı | Revize İstendi</summary>
        public string Onay { get; set; } = ""; public string Not { get; set; } = "";
    }
    public class GmOdeme { public string Tarih { get; set; } = ""; public decimal Tutar { get; set; } public string Banka { get; set; } = ""; public string Not { get; set; } = ""; }
    /// <summary>Islem: olustur · al · devam · bekle · sun · onayla · reddet · revize · ata · termin · not · iptal · form · belgeOnay · belgeSil · bagEkle.</summary>
    public class GmIstek
    {
        public string Id { get; set; } public string Islem { get; set; } public string Tur { get; set; } public string Sirket { get; set; } public string Modul { get; set; } public string Url { get; set; } public string Baslik { get; set; } public string Aciklama { get; set; } public string Atanan { get; set; } public string Termin { get; set; } public string Oncelik { get; set; } public string Not { get; set; }
        public string Sonuc { get; set; } public decimal? Fark { get; set; } public string Neden { get; set; } public int BelgeId { get; set; } public string Karar { get; set; } public string Onayci { get; set; } public string BelgeAd { get; set; }
        public Dictionary<string, string> Form { get; set; } public List<GmOdeme> Odemeler { get; set; } public int ToplantiId { get; set; }
    }

    public static partial class GorevMerkezi
    {
        static readonly object Kilit = new object();
        static readonly CultureInfo Tr = new CultureInfo("tr-TR");
        partial class Depo_ { public int SonId { get; set; } public List<GmGorev> Gorevler { get; set; } = new List<GmGorev>(); }
        static Depo_ _d;
        static readonly JsonSerializerOptions Secenek = new JsonSerializerOptions { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping, PropertyNameCaseInsensitive = true, WriteIndented = true };
        static string Dosya => string.IsNullOrEmpty(PersonelMaliyetKalici.Dizin) ? null : Path.Combine(PersonelMaliyetKalici.Dizin, "App_Data", "gorev-merkezi.json");
        static Depo_ Yukle()
        {
            if (_d != null) return _d; _d = new Depo_();
            try { var f = Dosya; if (f != null && File.Exists(f)) _d = JsonSerializer.Deserialize<Depo_>(File.ReadAllText(f), Secenek) ?? new Depo_(); }
            catch (Exception ex) { Console.WriteLine("[Görev Merkezi] kayıt okunamadı: " + ex.Message); }
            foreach (var g in _d.Gorevler) if (g.Sirket == "Selvi") g.Sirket = "Selvi Kimya";   // 8 Ara 2026 şirket unvanı standardı: eski kısa adla açılmış görevler okunurken standart ada çevrilir
            return _d;
        }
        static void Kaydet()
        {
            var f = Dosya; if (f == null) return;
            try { Directory.CreateDirectory(Path.GetDirectoryName(f)); File.WriteAllText(f, JsonSerializer.Serialize(_d, Secenek)); }
            catch (Exception ex) { Console.WriteLine("[Görev Merkezi] kayıt yazılamadı: " + ex.Message); }
        }

        // 8 Ara 2026 (kullanıcı): Mutabakat Talebi · Departman Onayı · Toplantı · Sabit Görev eklendi. Toplantı ve Sabit Görev kendi ekranından açılır (Yeni Talep'te seçilmez).
        public static readonly string[] Turler = { "Düzeltme", "İnceleme", "Rapor Hazırlama", "Bilgi Talebi", "Görev", "Bildirim", "Mutabakat Talebi", "Departman Onayı", "Toplantı", "Sabit Görev" };
        static readonly string[] ElleTurler = { "Düzeltme", "İnceleme", "Rapor Hazırlama", "Bilgi Talebi", "Görev", "Bildirim", "Mutabakat Talebi", "Departman Onayı" };
        public static readonly string[] Oncelikler = { "Düşük", "Normal", "Yüksek", "Acil" };
        // "Gecikti" ayrı durum değildir (termini geçmiş açık görev; asıl durumu korunur). Kayıtta "İptal" yazar, ekranda "İptal Edildi".
        public static readonly string[] Durumlar = { "Bekliyor", "İşleme Alındı", "Devam Ediyor", "Bilgi / Belge Bekleniyor", "Onay Bekliyor", "Revize İstendi", "Tamamlandı", "Reddedildi" };
        const string Bekleme = "Bilgi / Belge Bekleniyor";
        public static readonly string[] Sonuclar = { "Onaylandı", "Reddedildi", "Mutabık", "Mutabık Değil", "Fark Var" };
        static readonly string[] OlumsuzSonuc = { "Reddedildi", "Mutabık Değil", "Fark Var" };
        public static readonly string[] BekleNedenleri = { "Belge Bekleniyor", "Bilgi Bekleniyor", "Yönetici Onayı", "Müşteri / Tedarikçi Yanıtı", "Başka Departman", "Diğer" };
        public static readonly string[] BelgeUzantilari = { ".xlsx", ".xls", ".csv", ".pdf", ".doc", ".docx", ".png", ".jpg", ".jpeg", ".gif", ".webp", ".txt", ".msg", ".eml", ".zip" };
        const long BelgeEnCok = 20L * 1024 * 1024;
        public static readonly string[] Birimler = { "Muhasebe", "Finans", "Satış", "Pazarlama", "Tedarik Zinciri", "İnsan Kaynakları", "Üretim", "Bilgi Teknolojileri", "Yönetim" };
        static string Z(DateTime? t) => t.HasValue ? t.Value.ToString("yyyy-MM-dd HH:mm") : "";
        static string Kirp(string s, int n) { s = (s ?? "").Trim(); return s.Length > n ? s.Substring(0, n) : s; }
        static bool Esit(string a, string b) => string.Equals((a ?? "").Trim(), (b ?? "").Trim(), StringComparison.OrdinalIgnoreCase);
        static bool Acik(GmGorev g) => g.Durum != "Tamamlandı" && g.Durum != "İptal" && g.Durum != "Reddedildi";
        /// <summary>Onayı verecek olan: Onayci doluysa o (kişi ya da birim), değilse talebi oluşturan. "Sistem" = sabit görevde onaylayan tanımlanmamış (onay beklenmez).</summary>
        static string Onaylayici(GmGorev g) => string.IsNullOrEmpty(g.Onayci) ? g.Olusturan : g.Onayci;
        static bool OnayBende(GmGorev g, string ad, string birim) { string o = Onaylayici(g); return Esit(o, ad) || (BirimMi(o) && !string.IsNullOrEmpty(birim) && birim.IndexOf(o.Trim(), StringComparison.OrdinalIgnoreCase) >= 0); }
        static void BeklemeBitir(GmGorev g, DateTime t) { if (g.BeklemeBas.HasValue) { g.BeklemeSaat += Math.Max(0, (t - g.BeklemeBas.Value).TotalHours); g.BeklemeBas = null; } }
        static string DepartmanAd(string atanan) { if (BirimMi(atanan)) return Birimler.First(b => Esit(b, atanan)); string b2 = BirimBul(atanan); return Birimler.FirstOrDefault(x => b2.IndexOf(x, StringComparison.OrdinalIgnoreCase) >= 0) ?? b2; }
        static bool Gecikti(GmGorev g) => Acik(g) && g.Termin.HasValue && g.Termin.Value.Date < DateTime.Today;
        static void Olay(GmGorev g, DateTime t, string kullanici, string islem, string aciklama) => g.Gecmis.Add(new GmOlay { Zaman = t, Kullanici = kullanici ?? "", Islem = islem, Aciklama = (aciklama ?? "").Trim() });

        // ---------------- kişiler · birimler · yetki ----------------
        static string YetkiBirim(string y) => y == "MUH" ? "Muhasebe" : y == "FN" ? "Finans" : y == "ST" ? "Satış" : y == "A" ? "Yönetim" : y == "UR" ? "Üretim" : "";
        static List<(string Ad, string Kod, string Birim, string Eposta)> _kisiler; static DateTime _kisiZaman;
        /// <summary>Kişinin Konsolide İK Paneli'ndeki kimliği (sicil = personel kodu, unvan, görev, çatı departman); Kisiler() ile birlikte yenilenir. Birden çok kaydı olan kişide ilk kayıt.</summary>
        static Dictionary<string, (string Sicil, string Unvan, string Gorev, string Cati, string Fiili)> _kimlik = new Dictionary<string, (string Sicil, string Unvan, string Gorev, string Cati, string Fiili)>(StringComparer.OrdinalIgnoreCase);
        static (string Sicil, string Unvan, string Gorev, string Cati, string Fiili) Kimlik(string ad) { Kisiler(); return _kimlik.TryGetValue(ad ?? "", out var k) ? k : ("", "", "", "", ""); }
        /// <summary>Atanabilecek kişiler: portal kullanıcıları + Konsolide İK Paneli'ndeki aktif personel (bölüm ve e-posta oradan). On dakikada bir yenilenir.</summary>
        static List<(string Ad, string Kod, string Birim, string Eposta)> Kisiler()
        {
            var eski = _kisiler; if (eski != null && (DateTime.Now - _kisiZaman).TotalMinutes < 10) return eski;
            var l = new List<(string Ad, string Kod, string Birim, string Eposta)>(); var km = new Dictionary<string, (string Sicil, string Unvan, string Gorev, string Cati, string Fiili)>(StringComparer.OrdinalIgnoreCase);
            foreach (var k in OrnekVeri.Kullanicilar) l.Add((k.Ad, k.Kod, YetkiBirim(k.Yetki), ""));
            try
            {
                foreach (var p in IkPersonelMaster.Aktifler())
                {
                    if (string.IsNullOrWhiteSpace(p.AdSoyad)) continue; string ad = p.AdSoyad.Trim(), b = (p.Bolum ?? "").Trim();
                    string fy = (p.FiiliGorevYeri ?? "").Trim(); if (!km.TryGetValue(ad, out var ek)) km[ad] = ((p.SicilNo ?? "").Trim(), (p.Unvan ?? "").Trim(), (p.Gorev ?? "").Trim(), (p.CatiDepartman ?? "").Trim(), fy); else if (fy != "" && !ek.Fiili.Split('|').Contains(fy)) km[ad] = (ek.Sicil, ek.Unvan, ek.Gorev, ek.Cati, ek.Fiili == "" ? fy : ek.Fiili + "|" + fy);
                    int i = l.FindIndex(x => Esit(x.Ad, ad));
                    if (i >= 0) { var x = l[i]; l[i] = (x.Ad, x.Kod, b != "" ? b : x.Birim, p.Eposta ?? ""); } else l.Add((ad, "", b, p.Eposta ?? ""));
                }
            }
            catch (Exception ex) { Console.WriteLine("[Görev Merkezi] personel listesi alınamadı: " + ex.Message); }
            l = l.OrderBy(x => x.Ad, StringComparer.Create(Tr, false)).ToList(); _kimlik = km; _kisiler = l; _kisiZaman = DateTime.Now; return l;
        }
        static bool Yonetici(string kod) => OrnekVeri.Kullanicilar.Any(k => string.Equals(k.Kod, kod, StringComparison.OrdinalIgnoreCase) && k.Yetki == "A");
        static string BirimBul(string ad) => Kisiler().FirstOrDefault(x => Esit(x.Ad, ad)).Birim ?? "";
        static bool BirimMi(string atanan) => Birimler.Any(b => Esit(b, atanan));
        /// <summary>Görev bu kişide mi: kişiye atanmış ya da kişinin birimine atanmış (bölüm adı birim adını içeriyorsa üye sayılır).</summary>
        static bool Bende(GmGorev g, string ad, string birim) => Esit(g.Atanan, ad) || (BirimMi(g.Atanan) && !string.IsNullOrEmpty(birim) && birim.IndexOf(g.Atanan.Trim(), StringComparison.OrdinalIgnoreCase) >= 0);
        static string AtananCoz(string atanan)
        {
            string a = (atanan ?? "").Trim(); if (a == "") return null;
            var b = Birimler.FirstOrDefault(x => Esit(x, a)); if (b != null) return b;
            var k = Kisiler().FirstOrDefault(x => Esit(x.Ad, a)); return k.Ad;
        }
        static DateTime VarsayilanTermin(string oncelik, DateTime t) => t.Date.AddDays(oncelik == "Acil" ? 0 : oncelik == "Yüksek" ? 1 : oncelik == "Düşük" ? 7 : 3);

        // ---------------- modül bağlantıları ----------------
        /// <summary>ModulSart: işlem modülde gerçekleşmezse merkezde de yapılmaz (onay görevleri: onayı modül verir, görev kendiliğinden tamamlanır; revize istenmez).</summary>
        class Bag { public string Ad; public Func<string, string, string, (bool, string)> Sun, Revize, Onay, Red; public bool ModulSart; }
        /// <summary>Merkezdeki işlem modülün kendi kaydına da yansır. Sun / Revize: modül kendi kaydını günceller ve merkeze KaynakSunuldu / KaynakRevize ile geri bildirir; Onay: görev merkezde onaylandıktan sonra modül kaydı kapatılır.</summary>
        static readonly Dictionary<string, Bag> Baglar = new Dictionary<string, Bag>
        {
            ["GunSonu"] = new Bag
            {
                Ad = "Takip Paneli",
                Sun = (id, not, k) => { var r = GunSonuOrnek.BildirimCoz(int.Parse(id), not, k); return (r.ok, r.mesaj); },
                Revize = (id, not, k) => { var r = GunSonuOrnek.TalepYenidenAc(int.Parse(id), not, k); return (r.ok, r.mesaj); }
            },
            ["Mizan"] = new Bag { Ad = "Finansal Mizan", Onay = (id, not, k) => { var p = id.Split('|'); return p.Length == 3 ? MizanIslem.DuzeltmeKapat(p[0], p[1], p[2], not, k) : (false, ""); } },
            // 8 Ara 2026 (kullanıcı: "görevlere düşmüyor"): Mizan › Ay Sonu Onayı "Departmana Gönder" akışının sıradaki adımı (departman · kişi, en sonda Muhasebe) merkezde görevdir;
            // "Onaya Sun" = o adımın onayı (modülde verilir), adım onaylanınca görev tamamlanır ve sıradaki adımın görevi açılır.
            ["MizanOnay"] = new Bag { Ad = "Finansal Mizan", ModulSart = true, Sun = (id, not, k) => { var p = id.Split('|'); return p.Length == 3 ? MizanIslem.OnayMerkez(p[0], p[1], p[2], not, k) : (false, "Onay kaydı bulunamadı."); },
                // görevde "Reddet" (sonuç = Reddedildi) → adım iade edilir: düzeltme görevi gönderene düşer
                Red = (id, not, k) => { var p = id.Split('|'); return p.Length == 3 ? MizanIslem.OnayMerkez(p[0], p[1], p[2], not, k, "İade") : (false, "Onay kaydı bulunamadı."); } },
            ["Ibkb"] = new Bag { Ad = "İhracat · Tahsilat" },
            ["Toplanti"] = new Bag { Ad = "Toplantı Yönetimi" },
            ["Vergi"] = new Bag { Ad = "Vergi ve SGK" }
        };
        /// <summary>İşlem merkezden başlatıldı (modül geri bildirirken geçmişe "İlgili Ekranda" yazılmaz). İş parçacığına özgü: modül çağrısı aynı iş parçacığında eşzamanlı döner.</summary>
        [ThreadStatic] static bool _merkezden;
        static string KaynakAd(string k) => string.IsNullOrEmpty(k) ? "Görev Merkezi" : Baglar.TryGetValue(k, out var b) ? b.Ad : k;
        static bool Yansitilan(GmGorev g) => g.Kaynak == "Ibkb" || g.Kaynak == "Vergi" || g.Kaynak == "Toplanti";

        /// <summary>Modül kendi düzeltme / görev kaydını açtığında merkezde görev açar (aynı bağlantının açık görevi varsa yenisi açılmaz). Merkez hatası modülün işlemini durdurmaz.</summary>
        public static void KaynakAc(string kaynak, string kaynakId, string tur, string sirket, string modul, string url, string baslik, string aciklama, string olusturan, string atanan, string oncelik = "Normal", DateTime? termin = null, List<(string Ad, string Url)> belgeler = null)
        {
            try
            {
                lock (Kilit)
                {
                    var d = Yukle(); var t = DateTime.Now;
                    var m = d.Gorevler.LastOrDefault(x => x.Kaynak == kaynak && x.KaynakId == kaynakId && Acik(x));
                    if (m != null)   // yeniden gönderildi: görev aynı kalır, atanan / açıklama güncellenir
                    {
                        string eski = m.Atanan; m.Atanan = Kirp(atanan, 80); m.Aciklama = Kirp(aciklama, 2000); if (m.Durum == "Onay Bekliyor") m.Durum = "Revize İstendi";
                        if (belgeler != null) { m.Belgeler.RemoveAll(x => x.Dosya == ""); BagEkle(m, belgeler, olusturan, t); }
                        Olay(m, t, olusturan, "Yeniden Gönderildi", (Esit(eski, m.Atanan) ? "" : eski + " → " + m.Atanan + " · ") + m.Aciklama); Kaydet(); return;
                    }
                    if (!Oncelikler.Contains(oncelik)) oncelik = "Normal";
                    var g = new GmGorev
                    {
                        Id = ++d.SonId, Tur = Turler.Contains(tur) ? tur : "Düzeltme", Sirket = Kirp(sirket, 60), Modul = Kirp(modul, 120), Url = Kirp(url, 1500), Baslik = Kirp(baslik, 200), Aciklama = Kirp(aciklama, 2000),
                        Olusturan = Kirp(olusturan, 80), Atanan = Kirp(atanan, 80), Tarih = t, Oncelik = oncelik, Termin = termin ?? VarsayilanTermin(oncelik, t), Kaynak = kaynak, KaynakId = kaynakId
                    };
                    g.No = $"GRV-{t.Year}-{g.Id:0000}"; Olay(g, t, g.Olusturan, "Oluşturuldu", $"{g.Atanan} · {g.Modul}" + (g.Aciklama == "" ? "" : " · " + g.Aciklama));
                    if (belgeler != null) BagEkle(g, belgeler, g.Olusturan, t);
                    Vekil(g, t); d.Gorevler.Add(g); Kaydet();
                }
            }
            catch (Exception ex) { Console.WriteLine("[Görev Merkezi] modül görevi açılamadı: " + ex.Message); }
        }
        /// <summary>Göreve portal içi belge bağlantıları ekler (Muavin Detayı, Cari Ekstre… — canlı belge; tıklanınca ilgili ekranda açılır).</summary>
        static void BagEkle(GmGorev g, List<(string Ad, string Url)> belgeler, string kullanici, DateTime t)
        {
            foreach (var (ad, url) in belgeler) { if (string.IsNullOrWhiteSpace(ad) || string.IsNullOrWhiteSpace(url) || !url.StartsWith("/") || url.StartsWith("//")) continue; g.Belgeler.Add(new GmBelge { Id = ++g.SonBelgeId, Ad = Kirp(ad, 120), Etiket = "Bağlantı", Url = Kirp(url, 1500), Yukleyen = kullanici ?? "", Zaman = t }); }
        }
        static GmGorev KaynakBul(Depo_ d, string kaynak, string kaynakId, bool acik) => d.Gorevler.LastOrDefault(x => x.Kaynak == kaynak && x.KaynakId == kaynakId && x.Durum != "İptal" && (!acik || Acik(x)));
        /// <summary>Modül kaydı düzeltildi / kapatıldı: görev talebi oluşturanın onayına düşer; kapatan kişi talebi oluşturansa doğrudan tamamlanır.</summary>
        public static void KaynakSunuldu(string kaynak, string kaynakId, string not, string kullanici)
        {
            try
            {
                lock (Kilit)
                {
                    var d = Yukle(); var g = KaynakBul(d, kaynak, kaynakId, true); if (g == null || g.Durum == "Onay Bekliyor") return;
                    var t = DateTime.Now; Sun(g, t, kullanici, not, _merkezden ? "" : " · İlgili Ekranda"); Kaydet();
                }
            }
            catch (Exception ex) { Console.WriteLine("[Görev Merkezi] modül görevi güncellenemedi: " + ex.Message); }
        }
        /// <summary>Modül kaydı yeniden açıldı: görev Revize İstendi olur (tamamlanmış olsa da).</summary>
        public static void KaynakRevize(string kaynak, string kaynakId, string not, string kullanici)
        {
            try
            {
                lock (Kilit)
                {
                    var d = Yukle(); var g = KaynakBul(d, kaynak, kaynakId, false); if (g == null || (g.Durum != "Onay Bekliyor" && g.Durum != "Tamamlandı")) return;
                    Revize(g, DateTime.Now, kullanici, not, _merkezden ? "" : " · İlgili Ekranda"); Kaydet();
                }
            }
            catch (Exception ex) { Console.WriteLine("[Görev Merkezi] modül görevi güncellenemedi: " + ex.Message); }
        }
        /// <summary>Modül kaydı sonuçlandı ve ayrıca onay gerekmiyor (onay adımı verildi / iade edildi): görev doğrudan tamamlanır.</summary>
        public static void KaynakTamamla(string kaynak, string kaynakId, string not, string kullanici, string islem = "Onaylandı")
        {
            try
            {
                lock (Kilit)
                {
                    var d = Yukle(); var g = KaynakBul(d, kaynak, kaynakId, true); if (g == null) return; var t = DateTime.Now;
                    g.IslemeAlma = g.IslemeAlma ?? t; g.IlkSunum = g.IlkSunum ?? t; g.Sunum = t; g.Tamamlayan = kullanici ?? ""; g.SonucNotu = (not ?? "").Trim(); g.Durum = "Tamamlandı"; g.Tamamlanma = t; g.Onaylayan = kullanici ?? ""; g.OnayNotu = islem == "Onaylandı" ? "" : islem;   // "İade Edildi" gibi sonuç Onay Durumu sütununda görünür
                    Olay(g, t, kullanici, islem + (_merkezden ? "" : " · İlgili Ekranda"), not); Kaydet();
                }
            }
            catch (Exception ex) { Console.WriteLine("[Görev Merkezi] modül görevi tamamlanamadı: " + ex.Message); }
        }
        /// <summary>Modül kaydı geri çekildi: açık görev iptal edilir.</summary>
        public static void KaynakIptal(string kaynak, string kaynakId, string not, string kullanici)
        {
            try { lock (Kilit) { var d = Yukle(); var g = KaynakBul(d, kaynak, kaynakId, true); if (g == null) return; g.Durum = "İptal"; Olay(g, DateTime.Now, kullanici, "İptal Edildi · İlgili Ekranda", not); Kaydet(); } }
            catch (Exception ex) { Console.WriteLine("[Görev Merkezi] modül görevi iptal edilemedi: " + ex.Message); }
        }
        public static bool KaynakAcikMi(string kaynak, string kaynakId) { try { lock (Kilit) return KaynakBul(Yukle(), kaynak, kaynakId, true) != null; } catch { return true; } }
        public static void KaynakNot(string kaynak, string kaynakId, string not, string kullanici)
        {
            try { lock (Kilit) { var d = Yukle(); var g = KaynakBul(d, kaynak, kaynakId, false); if (g == null) return; Olay(g, DateTime.Now, kullanici, "Not", not); Kaydet(); } }
            catch (Exception ex) { Console.WriteLine("[Görev Merkezi] modül notu yazılamadı: " + ex.Message); }
        }
        public static void KaynakAta(string kaynak, string kaynakId, string atanan, string not, string kullanici)
        {
            try { lock (Kilit) { var d = Yukle(); var g = KaynakBul(d, kaynak, kaynakId, true); if (g == null) return; string eski = g.Atanan; g.Atanan = Kirp(atanan, 80); Olay(g, DateTime.Now, kullanici, "Yeniden Atandı", $"{eski} → {g.Atanan}" + (string.IsNullOrWhiteSpace(not) ? "" : " · " + not.Trim())); Kaydet(); } }
            catch (Exception ex) { Console.WriteLine("[Görev Merkezi] modül ataması yazılamadı: " + ex.Message); }
        }

        // ---------------- durum geçişleri (kilit içinde çağrılır) ----------------
        static void Sun(GmGorev g, DateTime t, string kullanici, string not, string ek = "")
        {
            BeklemeBitir(g, t); g.IslemeAlma = g.IslemeAlma ?? t; g.IlkSunum = g.IlkSunum ?? t; g.Sunum = t; g.Tamamlayan = kullanici ?? ""; g.SonucNotu = (not ?? "").Trim();
            string sonuc = string.IsNullOrEmpty(g.Sonuc) ? "" : " · " + g.Sonuc + (g.Fark.HasValue ? $" · Fark {g.Fark.Value.ToString("N2", Tr)} ₺" : "");
            if (g.Tur == "Bildirim") { g.Durum = "Tamamlandı"; g.Tamamlanma = t; Olay(g, t, kullanici, "Okundu", not); return; }
            string o = Onaylayici(g);   // talebi oluşturan / onaylayan kendisi kapattı ya da onaylayan tanımlı değil: ayrıca onay beklenmez
            if (Esit(kullanici, o) || o == "Sistem") { g.Durum = "Tamamlandı"; g.Tamamlanma = t; g.Onaylayan = kullanici ?? ""; g.OnayNotu = ""; Olay(g, t, kullanici, "Tamamlandı" + sonuc + ek, not); return; }
            g.Durum = "Onay Bekliyor"; Olay(g, t, kullanici, "Onaya Sunuldu" + sonuc + ek, not);
        }
        static void Revize(GmGorev g, DateTime t, string kullanici, string not, string ek = "")
        {
            g.Durum = "Revize İstendi"; g.RevizeSayisi++; g.Tamamlanma = null; g.Onaylayan = ""; g.OnayNotu = (not ?? "").Trim(); Olay(g, t, kullanici, "Revize İstendi" + ek, not);
        }

        // ---------------- işlemler ----------------
        public static (bool Ok, string Mesaj) Islem(GmIstek i, string kod)
        {
            if (i == null) return (false, "Geçersiz istek."); string ad = OrnekVeri.KullaniciAdi(kod ?? ""), islem = (i.Islem ?? "").Trim(), not = Kirp(i.Not, 1000);
            if (string.IsNullOrWhiteSpace(ad)) return (false, "Kullanıcı tanınmadı.");
            if (islem == "olustur") return Olustur(i, ad);
            string kimlik = (i.Id ?? "").Trim(); if (!kimlik.StartsWith("GM-") || !int.TryParse(kimlik.Substring(3), out int id)) return (false, "Bu görev kendi ekranında yönetilir; \"İlgili Kayda Git\" ile açın.");
            bool yon = Yonetici(kod); string birim = BirimBul(ad), no; Bag bag = null; string kaynakId = null; bool atanan, olusturan, red = false;
            string sonuc = (i.Sonuc ?? "").Trim(); if (sonuc != "" && !Sonuclar.Contains(sonuc)) return (false, "Sonuç seçimi geçersiz.");
            lock (Kilit)
            {
                var d = Yukle(); var g = d.Gorevler.FirstOrDefault(x => x.Id == id); if (g == null) return (false, "Görev bulunamadı."); no = g.No;
                atanan = Bende(g, ad, birim) || yon; olusturan = Esit(g.Olusturan, ad) || OnayBende(g, ad, birim) || yon; var t = DateTime.Now;
                if (!atanan && !olusturan && !(islem == "not" && Gorunur(g, ad, birim, yon))) return (false, "Bu görevde işlem yetkiniz yok.");
                // modülden açılan görevde atama ve iptal modülün kendi kaydında yapılır (iki kayıt ayrışmasın); yönetici, modül kaydı artık yoksa merkezden kapatabilir
                if ((islem == "ata" || islem == "iptal") && !string.IsNullOrEmpty(g.Kaynak) && !yon) return (false, $"Bu görev {KaynakAd(g.Kaynak)} ekranında açıldı; yeniden atama ve iptal orada yapılır (\"İlgili Kayda Git\").");
                switch (islem)
                {
                    case "not":
                        if (not == "") return (false, "Not yazın."); Olay(g, t, ad, "Not", not); Kaydet(); return (true, $"{g.No}: not eklendi.");
                    case "al":
                        if (!atanan) return (false, "Görevi yalnız atanan kişi / birim işleme alır."); if (g.Durum != "Bekliyor" && g.Durum != "Revize İstendi") return (false, "Görev zaten işlemde.");
                        g.Durum = "İşleme Alındı"; g.IslemeAlma = g.IslemeAlma ?? t; Olay(g, t, ad, "İşleme Alındı", not); Kaydet(); return (true, $"{g.No}: işleme alındı.");
                    case "devam":
                        if (!atanan) return (false, "Durumu yalnız atanan kişi / birim günceller."); if (!Acik(g) || g.Durum == "Onay Bekliyor") return (false, "Görev bu durumda güncellenemez.");
                        BeklemeBitir(g, t); g.Durum = "Devam Ediyor"; g.IslemeAlma = g.IslemeAlma ?? t; Olay(g, t, ad, "Devam Ediyor", not); Kaydet(); return (true, $"{g.No}: devam ediyor olarak işaretlendi.");
                    case "bekle":   // iş atananın elinde değil: bilgi / belge ya da başkasının işlemi bekleniyor (bu süre performansta personele yazılmaz)
                    {
                        if (!atanan) return (false, "Durumu yalnız atanan kişi / birim günceller."); if (!Acik(g) || g.Durum == "Onay Bekliyor" || g.Durum == Bekleme) return (false, "Görev bu durumda beklemeye alınamaz.");
                        string neden = BekleNedenleri.Contains((i.Neden ?? "").Trim()) ? i.Neden.Trim() : ""; if (neden == "") return (false, "Neyin beklendiğini seçin."); if (not == "") return (false, "Kimden, ne beklendiğini yazın.");
                        g.Durum = Bekleme; g.BekleNeden = neden; g.BeklemeBas = t; g.IslemeAlma = g.IslemeAlma ?? t; Olay(g, t, ad, Bekleme, $"{neden} · {not}"); Kaydet(); return (true, $"{g.No}: bilgi / belge bekleniyor olarak işaretlendi.");
                    }
                    case "termin":   // termin gerekçesiz değişmez; ilk termin saklanır
                    {
                        if (!olusturan) return (false, "Termini talebi oluşturan ya da yönetici değiştirir."); if (!Acik(g)) return (false, "Kapanmış görevin termini değişmez."); if (not == "") return (false, "Termin değişikliğinin gerekçesini yazın.");
                        if (!DateTime.TryParseExact((i.Termin ?? "").Trim(), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var yt)) return (false, "Yeni termin geçersiz."); if (yt.Date < t.Date) return (false, "Yeni termin bugünden önce olamaz.");
                        if (g.Termin.HasValue && g.Termin.Value.Date == yt.Date) return (false, "Termin zaten bu tarih."); var et = g.Termin; g.IlkTermin = g.IlkTermin ?? et; g.Termin = yt.Date;
                        Olay(g, t, ad, "Termin Değişti", $"{(et.HasValue ? et.Value.ToString("dd.MM.yyyy") : "Termin Yok")} → {yt:dd.MM.yyyy} · {not}"); Kaydet(); return (true, $"{g.No}: termin {yt:dd.MM.yyyy} olarak değişti.");
                    }
                    case "form":   // görev türüne özgü alanlar (beyanname durumu, tahakkuk, ödeme…) ve ödeme kayıtları
                    {
                        if (!Acik(g) && !yon) return (false, "Kapanmış görevin bilgileri değişmez."); var deg = new List<string>();
                        foreach (var kv in i.Form ?? new Dictionary<string, string>()) { string k = Kirp(kv.Key, 40), v = Kirp(kv.Value, 500); if (k == "") continue; g.Form.TryGetValue(k, out var ev); if ((ev ?? "") == v) continue; if (v == "") g.Form.Remove(k); else g.Form[k] = v; deg.Add(k); }
                        if (i.Odemeler != null) { var yo = i.Odemeler.Where(o => o != null && o.Tutar > 0).Select(o => new GmOdeme { Tarih = Kirp(o.Tarih, 10), Tutar = Math.Round(o.Tutar, 2), Banka = Kirp(o.Banka, 60), Not = Kirp(o.Not, 200) }).ToList(); if (JsonSerializer.Serialize(yo) != JsonSerializer.Serialize(g.Odemeler)) { g.Odemeler = yo; deg.Add($"Ödemeler ({yo.Count})"); } }
                        if (deg.Count == 0) return (true, $"{g.No}: değişiklik yok."); Olay(g, t, ad, "Bilgiler Güncellendi", string.Join(", ", deg) + (not == "" ? "" : " · " + not)); Kaydet(); return (true, $"{g.No}: bilgiler kaydedildi.");
                    }
                    case "bagEkle":
                    {
                        string bu = Kirp(i.Url, 1500), ba = Kirp(i.BelgeAd, 120); if (ba == "" || bu == "" || !bu.StartsWith("/") || bu.StartsWith("//")) return (false, "Belge adını ve portal içi bağlantısını yazın.");
                        BagEkle(g, new List<(string, string)> { (ba, bu) }, ad, t); Olay(g, t, ad, "Belge Bağlandı", ba); Kaydet(); return (true, $"{g.No}: {ba} bağlandı.");
                    }
                    case "belgeSil":
                    {
                        var bl = g.Belgeler.FirstOrDefault(x => x.Id == i.BelgeId); if (bl == null) return (false, "Belge bulunamadı."); if (!yon && !Esit(bl.Yukleyen, ad)) return (false, "Belgeyi yalnız yükleyen kişi ya da yönetici kaldırır.");
                        if (bl.Onay == "Onaylandı" && !yon) return (false, "Onaylanmış belge kaldırılamaz; yeni sürümünü yükleyin."); if (not == "") return (false, "Belgenin neden kaldırıldığını yazın.");
                        g.Belgeler.Remove(bl); BelgeDosyaSil(g, bl); Olay(g, t, ad, "Belge Kaldırıldı", $"{bl.Ad}{(bl.Surum > 1 ? " · Sürüm " + bl.Surum : "")} · {not}"); Kaydet(); return (true, $"{g.No}: {bl.Ad} kaldırıldı.");
                    }
                    case "belgeOnay":
                    {
                        if (!olusturan) return (false, "Belgeyi talebi oluşturan / onaylayan değerlendirir."); var bl = g.Belgeler.FirstOrDefault(x => x.Id == i.BelgeId && !x.Eski); if (bl == null) return (false, "Belge bulunamadı.");
                        string karar = (i.Karar ?? "").Trim(); if (karar != "Onaylandı" && karar != "Revize İstendi") return (false, "Belge kararı geçersiz."); if (karar == "Revize İstendi" && not == "") return (false, "Belgede neyin düzeltileceğini yazın.");
                        bl.Onay = karar; bl.Not = not; Olay(g, t, ad, karar == "Onaylandı" ? "Belge Onaylandı" : "Belge İçin Revize İstendi", $"{bl.Ad} · Sürüm {bl.Surum}" + (not == "" ? "" : " · " + not)); Kaydet(); return (true, $"{g.No}: {bl.Ad} · {karar.ToLower(Tr)}.");
                    }
                    case "reddet":   // onaya sunulan iş kabul edilmedi ve yeniden istenmiyor (yeniden isteniyorsa Revize İste)
                        if (!olusturan) return (false, "Reddi talebi oluşturan / onaylayan verir."); if (g.Durum != "Onay Bekliyor") return (false, "Görev onay beklemiyor."); if (not == "") return (false, "Ret gerekçesini yazın.");
                        if (Baglar.TryGetValue(g.Kaynak ?? "", out var rb) && (rb.Onay != null || rb.Sun != null)) return (false, $"Bu görev {rb.Ad} kaydına bağlı; reddetmek yerine revize isteyin ya da ilgili ekranda kapatın.");
                        g.Durum = "Reddedildi"; g.Tamamlanma = t; g.Onaylayan = ad; g.OnayNotu = not; Olay(g, t, ad, "Reddedildi", not); Kaydet(); return (true, $"{g.No}: reddedildi.");
                    case "ata":
                    {
                        string yeni = AtananCoz(i.Atanan); if (yeni == null) return (false, "Görevin atanacağı kişiyi ya da birimi seçin."); if (!Acik(g)) return (false, "Kapanmış görev yeniden atanamaz.");
                        if (Esit(yeni, g.Atanan)) return (false, $"Görev zaten {yeni} üzerinde."); string eski = g.Atanan; g.Atanan = yeni; BeklemeBitir(g, t); if (g.Durum == Bekleme) g.Durum = "Bekliyor";
                        Olay(g, t, ad, "Yönlendirildi", $"{eski} → {yeni}" + (not == "" ? "" : " · " + not)); Vekil(g, t); Kaydet(); return (true, $"{g.No}: {g.Atanan} adına yönlendirildi.");
                    }
                    case "iptal":
                        if (!olusturan) return (false, "Görevi yalnız talebi oluşturan iptal eder."); if (g.SabitId > 0 && !yon) return (false, "Sabit görevi yalnız yönetici iptal eder (yükümlülük yoksa şirketi kapsamdan çıkarın)."); if (!Acik(g)) return (false, "Görev zaten kapalı."); if (not == "") return (false, "İptal nedenini yazın.");
                        g.Durum = "İptal"; Olay(g, t, ad, "İptal Edildi", not); Kaydet(); return (true, $"{g.No}: iptal edildi.");
                    case "onayla":
                        if (!olusturan) return (false, "Onayı talebi oluşturan verir."); if (g.Durum != "Onay Bekliyor") return (false, "Görev onay beklemiyor.");
                        g.Durum = "Tamamlandı"; g.Tamamlanma = t; g.Onaylayan = ad; g.OnayNotu = not; Olay(g, t, ad, "Onaylandı", not); Kaydet();
                        if (Baglar.TryGetValue(g.Kaynak ?? "", out bag) && bag.Onay != null) kaynakId = g.KaynakId; else bag = null;
                        break;
                    case "sun":
                        if (!atanan) return (false, "Görevi yalnız atanan kişi / birim onaya sunar."); if (!Acik(g) || g.Durum == "Onay Bekliyor") return (false, "Görev bu durumda onaya sunulamaz.");
                        if (not == "" && g.Tur != "Bildirim" && (sonuc == "" || OlumsuzSonuc.Contains(sonuc))) return (false, sonuc == "" ? "Ne yapıldığını yazın (talebi oluşturan bu açıklamayla onaylar)." : $"{sonuc}: açıklama zorunlu.");
                        { var eksik = SabitEksik(d, g); if (eksik != "") return (false, eksik); }
                        g.Sonuc = sonuc; g.Fark = sonuc == "Fark Var" || sonuc == "Mutabık Değil" ? i.Fark : null; red = sonuc == "Reddedildi";
                        if (Baglar.TryGetValue(g.Kaynak ?? "", out bag) && (red ? bag.Red ?? bag.Sun : bag.Sun) != null) { kaynakId = g.KaynakId; break; }   // modül kaydı düzeltilir; modül merkeze geri bildirir (kilit dışında)
                        bag = null; Sun(g, t, ad, not); Kaydet(); return (true, g.Durum == "Tamamlandı" ? $"{g.No}: tamamlandı." : $"{g.No}: {Onaylayici(g)} onayına sunuldu.");
                    case "revize":
                        if (!olusturan) return (false, "Revizeyi talebi oluşturan ister."); if (g.Durum != "Onay Bekliyor" && g.Durum != "Tamamlandı") return (false, "Revize yalnız onaya sunulmuş ya da tamamlanmış görevde istenir.");
                        if (g.Tur == "Bildirim") return (false, "Bildirimde revize istenmez."); if (Baglar.TryGetValue(g.Kaynak ?? "", out var sartli) && sartli.ModulSart) return (false, $"Onay görevinde revize istenmez; akış {sartli.Ad} ekranında geri çekilir.");
                        if (not == "") return (false, "Neyin yeniden düzeltileceğini yazın.");
                        if (Baglar.TryGetValue(g.Kaynak ?? "", out bag) && bag.Revize != null) { kaynakId = g.KaynakId; break; }
                        bag = null; Revize(g, t, ad, not); Kaydet(); return (true, $"{g.No}: revize istendi; {g.Atanan} üzerinde.");
                    default: return (false, "Tanımsız işlem.");
                }
            }
            // ---- modül kaydına yansıtma (kilit dışında: modül kendi kilidini alır ve merkeze Kaynak… ile geri bildirir) ----
            if (islem == "onayla") { try { bag?.Onay(kaynakId, not == "" ? "Görev Merkezi'nde onaylandı" : not, ad); } catch (Exception ex) { Console.WriteLine("[Görev Merkezi] modül kaydı kapatılamadı: " + ex.Message); } return (true, $"{no}: onaylandı, görev tamamlandı."); }
            bool modulde = false; string modulMesaj = ""; _merkezden = true;
            try { var r = islem == "sun" ? (red && bag.Red != null ? bag.Red : bag.Sun)(kaynakId, not, ad) : bag.Revize(kaynakId, not, ad); modulde = r.Item1; modulMesaj = r.Item2 ?? ""; } catch (Exception ex) { Console.WriteLine("[Görev Merkezi] modül kaydı güncellenemedi: " + ex.Message); } finally { _merkezden = false; }
            if (!modulde && bag.ModulSart) { lock (Kilit) { var g0 = Yukle().Gorevler.First(x => x.Id == id); if (Acik(g0)) { g0.Sonuc = ""; g0.Fark = null; } } return (false, modulMesaj == "" ? $"İşlem {bag.Ad} ekranında tamamlanamadı; \"İlgili Kayda Git\" ile açın." : modulMesaj); }
            lock (Kilit)
            {
                var d = Yukle(); var g = d.Gorevler.First(x => x.Id == id); var t = DateTime.Now;
                if (islem == "sun") { if (Acik(g) && g.Durum != "Onay Bekliyor") { Sun(g, t, ad, not, modulde ? "" : " · Yalnız Merkezde"); } Kaydet(); return (true, g.Durum == "Tamamlandı" ? $"{g.No}: tamamlandı." : $"{g.No}: {Onaylayici(g)} onayına sunuldu."); }
                if (g.Durum != "Revize İstendi") { Revize(g, t, ad, not, modulde ? "" : " · Yalnız Merkezde"); Kaydet(); }
                return (true, $"{g.No}: revize istendi; {g.Atanan} üzerinde.");
            }
        }
        static (bool Ok, string Mesaj) Olustur(GmIstek i, string ad)
        {
            string tur = (i.Tur ?? "").Trim(), baslik = Kirp(i.Baslik, 200), oncelik = (i.Oncelik ?? "").Trim(), url = Kirp(i.Url, 1500);   // 1500: Muavin Detayı görünümü (işlem tipi, arama, seçili satırlar) bağlantıda taşınır
            if (!ElleTurler.Contains(tur)) return (false, tur == "Toplantı" ? "Toplantı, Toplantı Yönetimi sekmesinden açılır." : tur == "Sabit Görev" ? "Sabit görev, Sabit Ve Periyodik Görevler sekmesinde tanımlanır." : "Talep türünü seçin."); if (baslik == "") return (false, "Talebin konusunu yazın.");
            string atanan = AtananCoz(i.Atanan); if (atanan == null) return (false, "Görevin atanacağı kişiyi ya da birimi seçin.");
            string onayci = ""; if (!string.IsNullOrWhiteSpace(i.Onayci)) { onayci = AtananCoz(i.Onayci); if (onayci == null) return (false, "Onaylayacak kişi / birim bulunamadı."); if (Esit(onayci, ad)) onayci = ""; }
            if (!Oncelikler.Contains(oncelik)) oncelik = "Normal"; var t = DateTime.Now; DateTime termin;
            if (string.IsNullOrWhiteSpace(i.Termin)) termin = VarsayilanTermin(oncelik, t);
            else if (!DateTime.TryParseExact(i.Termin.Trim(), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out termin)) return (false, "Tamamlanması gereken tarih geçersiz.");
            else if (termin.Date < t.Date) return (false, "Tamamlanması gereken tarih bugünden önce olamaz.");
            if (url != "" && (!url.StartsWith("/") || url.StartsWith("//"))) url = "";   // yalnız portal içi bağlantı
            lock (Kilit)
            {
                var d = Yukle();
                var g = new GmGorev { Id = ++d.SonId, Tur = tur, Sirket = Kirp(i.Sirket, 60), Modul = Kirp(i.Modul, 120), Url = url, Baslik = baslik, Aciklama = Kirp(i.Aciklama, 2000), Olusturan = ad, Atanan = atanan, Tarih = t, Termin = termin, Oncelik = oncelik, Onayci = onayci };
                g.No = $"GRV-{t.Year}-{g.Id:0000}"; Olay(g, t, ad, "Oluşturuldu", $"{atanan}" + (onayci == "" ? "" : " · Onay " + onayci) + (g.Modul == "" ? "" : " · " + g.Modul)); Vekil(g, t); d.Gorevler.Add(g); Kaydet();
                return (true, $"{g.No}: {tur.ToLower(Tr)}{(tur == "Bildirim" || tur == "Görev" || tur.EndsWith("Talebi") || tur.EndsWith("Onayı") ? "" : " talebi")} {g.Atanan} adına açıldı.");
            }
        }

        // ---------------- yansıtılan modül görevleri (kendi motoru olanlar) ----------------
        static List<GmGorev> Yansit()
        {
            var l = new List<GmGorev>();
            try
            {
                foreach (var (g, ekran, link) in IbkbOrnek.GorevlerMerkez())
                    l.Add(new GmGorev
                    {
                        Id = g.Id, No = $"CRD-{g.Id:0000}", Tur = "Düzeltme", Sirket = g.Sirket ?? "", Modul = ekran, Url = link, Baslik = (string.IsNullOrEmpty(g.CariAd) ? "" : g.CariAd + " · ") + g.Konu,
                        Aciklama = string.Join(" · ", new[] { g.Aciklama, g.Neden, g.FarkOzet }.Where(s => !string.IsNullOrWhiteSpace(s))), Olusturan = g.Atayan ?? "", Atanan = g.Atanan ?? "", Tarih = g.Tarih, Termin = g.Termin,
                        Oncelik = Oncelikler.Contains(g.Oncelik) ? g.Oncelik : "Normal", Durum = g.Durum == "Atandı" ? "Bekliyor" : g.Durum == "Düzeltildi" ? "Onay Bekliyor" : g.Durum == "İade Edildi" ? "Revize İstendi" : g.Durum == "Onaylandı" ? "Tamamlandı" : "İptal",
                        IlkSunum = g.DuzeltmeTarihi, Sunum = g.DuzeltmeTarihi, Tamamlanma = g.Durum == "Onaylandı" ? g.OnayTarihi : null, Tamamlayan = g.Duzelten ?? "", SonucNotu = g.DuzeltmeNotu ?? "", Onaylayan = g.Onaylayan ?? "", OnayNotu = g.OnayNotu ?? "", RevizeSayisi = g.IadeSayisi,
                        Kaynak = "Ibkb", KaynakId = g.Id.ToString(), Gecmis = g.Gecmis.OrderBy(a => a.Tarih).Select(a => new GmOlay { Zaman = a.Tarih, Kullanici = a.Kullanici, Islem = a.Islem, Aciklama = a.Not }).ToList()
                    });
            }
            catch (Exception ex) { Console.WriteLine("[Görev Merkezi] cari düzeltme görevleri okunamadı: " + ex.Message); }
            try
            {
                foreach (var g in VergiRaporKayit.Gorevler())
                    l.Add(new GmGorev
                    {
                        Id = g.Id, No = $"VRG-{g.Id:0000}", Tur = "Görev", Sirket = g.Sirket ?? "", Modul = "Vergi ve SGK Raporu · Görevler", Url = "/VergiRaporu?sekme=kontrol", Baslik = g.Konu ?? "",
                        Aciklama = string.Join(" · ", new[] { g.Yukumluluk, g.Donem, g.Aciklama }.Where(s => !string.IsNullOrWhiteSpace(s))), Olusturan = g.Atayan ?? "", Atanan = g.Atanan ?? "", Tarih = g.Zaman,
                        Termin = DateTime.TryParseExact(g.Termin ?? "", "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var tr) ? tr : (DateTime?)null, Oncelik = "Normal",
                        Durum = g.Durum == "Açık" ? "Bekliyor" : g.Durum == "Tamamlandı" ? "Tamamlandı" : "İptal", IlkSunum = g.Durum == "Tamamlandı" ? g.Kapanis : null, Sunum = g.Durum == "Tamamlandı" ? g.Kapanis : null, Tamamlanma = g.Durum == "Tamamlandı" ? g.Kapanis : null,
                        Tamamlayan = g.Kapatan ?? "", Kaynak = "Vergi", KaynakId = g.Id.ToString(), Gecmis = g.Gecmis.OrderBy(a => a.Zaman).Select(a => new GmOlay { Zaman = a.Zaman, Kullanici = a.Kisi, Islem = a.Islem, Aciklama = a.Not }).ToList()
                    });
            }
            catch (Exception ex) { Console.WriteLine("[Görev Merkezi] vergi görevleri okunamadı: " + ex.Message); }
            return l;
        }
        /// <summary>Süreç başına bir kez: bağlantı eklenmeden önce modülde açılmış, hâlâ bekleyen kayıtların görevi merkezde yoksa açılır (Mizan › Ay Sonu Onayı akışları). Merkez kilidi dışında çağrılır.</summary>
        static bool _esitlendi;
        static void Esitle() { if (!_esitlendi) { _esitlendi = true; MizanIslem.GorevEsitle(); } GunlukIsler(); }
        static List<GmGorev> Hepsi() { Esitle(); List<GmGorev> l; lock (Kilit) { l = Yukle().Gorevler.ToList(); l.AddRange(ToplantiYansit(_d)); } l.AddRange(Yansit()); return l; }
        /// <summary>Görme yetkisi: yönetici hepsini; personel oluşturduğunu, kendisine / birimine atananı, onayını bekleyeni; departman yöneticisi (Personel Görev Tanımları › Yönetici) kendisine bağlı personelin görevlerini.</summary>
        static bool Gorunur(GmGorev g, string ad, string birim, bool yon) => yon || Esit(g.Olusturan, ad) || Bende(g, ad, birim) || OnayBende(g, ad, birim) || Bagli(ad, g.Atanan);
        static string OnayDurumu(GmGorev g) => g.Durum == "İptal" ? "—" : g.Durum == "Reddedildi" ? "Reddedildi" : g.Tur == "Bildirim" || g.Kaynak == "Vergi" || g.Kaynak == "Toplanti" || Onaylayici(g) == "Sistem" ? "Onay Gerekmez" : g.Durum == "Onay Bekliyor" ? "Onay Bekliyor" : g.Durum == "Revize İstendi" ? "Revize İstendi" : g.Durum == "Tamamlandı" ? (g.Kaynak == "MizanOnay" && g.OnayNotu == "İade Edildi" ? "İade Edildi" : "Onaylandı") : "Henüz Sunulmadı";
        static double? Saat(DateTime? a, DateTime? b) => a.HasValue && b.HasValue ? Math.Round(Math.Max(0, (b.Value - a.Value).TotalHours), 2) : (double?)null;

        static object Dto(GmGorev g, string ad, string birim, bool yon)
        {
            bool merkez = !Yansitilan(g), bende = Bende(g, ad, birim), benim = Esit(g.Olusturan, ad), onayBende = OnayBende(g, ad, birim), at = merkez && (bende || yon), ol = merkez && (benim || onayBende || yon), acik = Acik(g), serbest = string.IsNullOrEmpty(g.Kaynak) || yon;
            DateTime? bitis = g.Sunum ?? g.Tamamlanma; bool modulSart = Baglar.TryGetValue(g.Kaynak ?? "", out var bg) && bg.ModulSart, bagli = bg != null && (bg.Onay != null || bg.Sun != null);
            double bekleme = g.BeklemeSaat + (g.BeklemeBas.HasValue ? Math.Max(0, (DateTime.Now - g.BeklemeBas.Value).TotalHours) : 0);
            var son = g.Gecmis.Count > 1 ? g.Gecmis[g.Gecmis.Count - 1] : null;
            return new
            {
                departman = DepartmanAd(g.Atanan), sinif = g.SabitId > 0 ? "Sabit" : "Ek", sabitId = g.SabitId, donem = g.Donem, yasalSon = g.YasalSon?.ToString("yyyy-MM-dd") ?? "", ilkTermin = g.IlkTermin?.ToString("yyyy-MM-dd") ?? "", onayci = Onaylayici(g), onayBende,
                sonuc = g.Sonuc, fark = g.Fark, bekleNeden = g.Durum == Bekleme ? g.BekleNeden : "", beklemeSaat = Math.Round(bekleme, 2), toplantiId = g.ToplantiId, form = g.Form, odemeler = g.Odemeler,
                yasalGecikti = g.YasalSon.HasValue && (acik ? g.YasalSon.Value.Date < DateTime.Today : bitis.HasValue && bitis.Value.Date > g.YasalSon.Value.Date),
                belgeler = g.Belgeler.OrderBy(b => b.Eski).ThenByDescending(b => b.Zaman).Select(b => new { id = b.Id, ad = b.Ad, etiket = b.Etiket, url = b.Url, dosya = b.Dosya != "", uzanti = Path.GetExtension(b.Ad ?? "").ToLowerInvariant(), boyut = b.Boyut, yukleyen = b.Yukleyen, zaman = Z(b.Zaman), surum = b.Surum, eski = b.Eski, onay = b.Onay, not = b.Not }).ToList(),
                sonNot = son == null ? "" : son.Islem + (son.Aciklama == "" ? "" : ": " + son.Aciklama) + " · " + son.Kullanici,
                gecikmeSaat = !g.Termin.HasValue ? 0 : acik ? (Gecikti(g) ? Math.Round((DateTime.Now - g.Termin.Value.Date.AddDays(1)).TotalHours, 1) : 0) : bitis.HasValue && bitis.Value.Date > g.Termin.Value.Date ? Math.Round((bitis.Value - g.Termin.Value.Date.AddDays(1)).TotalHours, 1) : 0,
                id = (merkez ? "GM-" : g.Kaynak == "Ibkb" ? "IB-" : g.Kaynak == "Toplanti" ? "TK-" : "VR-") + g.Id, no = g.No, tur = g.Tur, sirket = g.Sirket, modul = g.Modul, url = g.Url, baslik = g.Baslik, aciklama = g.Aciklama,
                olusturan = g.Olusturan, atanan = g.Atanan, atananBirim = BirimMi(g.Atanan), tarih = Z(g.Tarih), termin = g.Termin?.ToString("yyyy-MM-dd") ?? "", oncelik = g.Oncelik, durum = g.Durum, acik,
                gecikti = Gecikti(g), gecikmeGun = Gecikti(g) ? (DateTime.Today - g.Termin.Value.Date).Days : 0, gecTamam = !acik && g.Termin.HasValue && bitis.HasValue && bitis.Value.Date > g.Termin.Value.Date,
                onayDurumu = OnayDurumu(g), islemeAlma = Z(g.IslemeAlma), ilkSunum = Z(g.IlkSunum), sunum = Z(g.Sunum), tamamlanma = Z(g.Tamamlanma), tamamlayan = g.Tamamlayan, sonucNotu = g.SonucNotu, onaylayan = g.Onaylayan, onayNotu = g.OnayNotu, revize = g.RevizeSayisi,
                // süreler (saat): yanıt = talep → işleme alma (işleme alınmadan sunulduysa ilk sunum); is = talep → son onaya sunma (atananın süresi); islem = talep → tamamlanma (açık görevde şu ana kadar)
                yanitSaat = Saat(g.Tarih, g.IslemeAlma ?? g.IlkSunum), isSaat = Saat(g.Tarih, g.Sunum), islemSaat = g.Durum == "İptal" ? null : Saat(g.Tarih, g.Tamamlanma ?? DateTime.Now),
                kaynak = KaynakAd(g.Kaynak), merkez, bagli = merkez && !string.IsNullOrEmpty(g.Kaynak), bende, benim,
                yetki = new
                {
                    al = at && (g.Durum == "Bekliyor" || g.Durum == "Revize İstendi"), devam = at && acik && g.Durum != "Onay Bekliyor" && g.Durum != "Devam Ediyor", sun = at && acik && g.Durum != "Onay Bekliyor",
                    bekle = at && acik && g.Durum != "Onay Bekliyor" && g.Durum != Bekleme && g.Tur != "Bildirim", reddet = ol && g.Durum == "Onay Bekliyor" && !bagli, termin = ol && acik && g.SabitId == 0,
                    form = merkez && (at || ol) && (acik || yon), belge = merkez && (at || ol) && (acik || yon), belgeOnay = ol,
                    // onaya sunarken seçilebilen yapısal sonuçlar: departman onayında Onaylandı / Reddedildi, mutabakat talebinde Mutabık / Mutabık Değil / Fark Var
                    sonuclar = g.Tur == "Departman Onayı" ? new[] { "Onaylandı", "Reddedildi" } : g.Tur == "Mutabakat Talebi" ? new[] { "Mutabık", "Mutabık Değil", "Fark Var" } : new string[0],
                    onayla = ol && g.Durum == "Onay Bekliyor", revize = ol && g.Tur != "Bildirim" && !modulSart && (g.Durum == "Onay Bekliyor" || g.Durum == "Tamamlandı"), ata = merkez && serbest && acik && (bende || benim || yon), iptal = ol && serbest && acik && (g.SabitId == 0 || yon), not = merkez
                },
                gecmis = g.Gecmis.OrderBy(o => o.Zaman).Select(o => new { zaman = Z(o.Zaman), kullanici = o.Kullanici, islem = o.Islem, aciklama = o.Aciklama }).ToList()
            };
        }

        public static object Veri(string kod)
        {
            string ad = OrnekVeri.KullaniciAdi(kod ?? ""), birim = BirimBul(ad); bool yon = Yonetici(kod); List<string> izinli; lock (Kilit) { izinli = (Yukle().KisiListesi ?? new List<string>()).ToList(); }   // boş = sınır yok
            var l = Hepsi().Where(g => Gorunur(g, ad, birim, yon)).OrderByDescending(g => g.Tarih).Select(g => Dto(g, ad, birim, yon)).ToList();
            var moduller = OrnekVeri.Menuler.Where(m => !string.IsNullOrWhiteSpace(m.MenuTitle) && !string.IsNullOrWhiteSpace(m.ControllerName) && m.ControllerName != "GorevMerkezi").GroupBy(m => m.MenuTitle.Trim()).Select(x => x.First())
                .Select(m => new { ad = m.MenuTitle.Trim(), url = "/" + m.ControllerName + (string.IsNullOrEmpty(m.ActionName) || m.ActionName == "Index" ? "" : "/" + m.ActionName) }).OrderBy(m => m.ad, StringComparer.Create(Tr, false)).ToList();
            return new
            {
                success = true, kullanici = ad, birim, yonetici = yon, gorevler = l, turler = Turler, elleTurler = ElleTurler, oncelikler = Oncelikler, durumlar = Durumlar, birimler = Birimler, sonuclar = Sonuclar, bekleNedenleri = BekleNedenleri, belgeUzantilari = BelgeUzantilari,
                ek = EkVeri(ad, birim, yon),
                kisiler = Kisiler().Where(k => izinli.Count == 0 || izinli.Any(a => Esit(a, k.Ad))).Select(k => { var km = Kimlik(k.Ad); return new { ad = k.Ad, birim = k.Birim, eposta = k.Eposta, portal = k.Kod != "", sicil = km.Sicil, unvan = km.Unvan, gorev = km.Gorev, cati = km.Cati, fiili = km.Fiili.Split('|', StringSplitOptions.RemoveEmptyEntries) }; }).ToList(),
                sirketler = OrnekVeri.Sirketler.Select(s => s.Display).ToList(), moduller, bugun = DateTime.Today.ToString("yyyy-MM-dd"),
                terminGun = new Dictionary<string, int> { ["Acil"] = 0, ["Yüksek"] = 1, ["Normal"] = 3, ["Düşük"] = 7 }
            };
        }
        /// <summary>Üst çubuk rozeti ve zil: bende bekleyen (işlem benden bekleniyor), onayımı bekleyen ve geciken açık görev sayıları.</summary>
        public static (int Bende, int Onay, int Geciken) Ozet(string kod)
        {
            string ad = OrnekVeri.KullaniciAdi(kod ?? ""), birim = BirimBul(ad); var l = Hepsi();
            var bende = l.Where(g => Acik(g) && g.Durum != "Onay Bekliyor" && Bende(g, ad, birim)).ToList();
            return (bende.Count, l.Count(g => g.Durum == "Onay Bekliyor" && OnayBende(g, ad, birim)), bende.Count(Gecikti));
        }
    }
}
