using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text.Encodings.Web;
using System.Text.Json;

namespace WebApplication3.Data
{
    /// <summary>
    /// STOK SAYIM RAPORU — 8 Ara 2026 (kullanıcının "Stok Sayım Raporu · Konsolide Stok Raporu Entegrasyonu" geliştirme talebi, 4 sayfa PDF).
    /// Sayım belgesi Konsolide Stok Raporu'nun stok satırlarından (şirket | depo | stok kodu | lot) kurulur; ürün içeriği elle girilmez.
    /// KÖR SAYIM: sistem miktarı, önceki sayım, maliyet ve fark yalnız yetkiliye (portal yöneticisi) gider — personel görünümü (PersonelGorunum) bu alanları HİÇ taşımaz.
    /// AMBALAJ BAZLI SAYIM: toplam net KG = Σ (dolu ambalaj adedi × tanımlı net KG) + kısmi ambalajların gerçek net KG'si (brüt girilirse tanımlı dara düşülür).
    ///   Net KG tanımı yoksa tahmin yapılmaz: sunucu kaydı reddeder, gerçek net KG istenir. Stok birimi kg değilse miktar stok birimiyle doğrudan girilir.
    /// AKIŞ: Başlat (yetkili) → Say (alan başına ayrı kayıt; aynı ürün-lot-alan-tur ikinci kez girilirse öncekinin yerine geçer) → Tamamla (sayılmamış satır varken olmaz)
    ///       → Tekrar Sayım (yetkili, kör) / Onayla (yetkili) → onaylanan miktar StokSayimKayit'e "Onaylandı" yazılır, Konsolide Stok Raporu fiili stoku ve Son Sayım tarihi güncellenir.
    /// SAP: bağlantı yok — onayda düzeltme / transfer önerileri KAYIT olarak tutulur (SapIslemleri), SAP'ye hareket gönderilmez.
    /// Kalıcı dosya: App_Data/stok-sayim-belge.json (PM_KALICI_DIZIN'e uyar).
    /// </summary>
    public static class StokSayimBelge
    {
        public const string BAcik = "Açık", BOnayda = "Onay Bekliyor", BOnayli = "Onaylandı", BIptal = "İptal";
        public const string SBekliyor = "Sayım Bekliyor", SSayildi = "Sayıldı", SYok = "Ürün Bulunamadı", STekrar = "Tekrar Sayım Bekliyor", SOnayda = "Onay Bekliyor", SOnayli = "Onaylandı";
        public const string AKayitli = "Kayıtlı Alanda", AFarkli = "Farklı Alanda", AYok = "Ürün Bulunamadı";
        public static readonly string[] AmbalajTipleri = { "IBC", "30'luk Bidon", "60'lık Bidon", "120'lik Bidon", "Varil", "Çuval", "Koli", "Big Bag", "Palet" };

        public class Iz { public DateTime Zaman { get; set; } public string Kisi { get; set; } public string Islem { get; set; } }
        public class AmbalajTanim { public string Kod { get; set; } public string Tip { get; set; } public decimal NetKg { get; set; } public decimal? DaraKg { get; set; } public string Giren { get; set; } public DateTime Zaman { get; set; } }
        public class AmbalajGiris { public string Tip { get; set; } public int Adet { get; set; } public decimal NetKg { get; set; } }
        public class Kismi { public string Tip { get; set; } public decimal? NetKg { get; set; } public decimal? BrutKg { get; set; } public decimal? DaraKg { get; set; } public decimal Net { get; set; } }
        public class AlanSayim
        {
            public int Id { get; set; } public int Tur { get; set; } public string AlanDurum { get; set; } public string DepoKod { get; set; } public string Depo { get; set; } public string Yer { get; set; }
            public List<AmbalajGiris> Ambalajlar { get; set; } = new List<AmbalajGiris>(); public List<Kismi> Kismiler { get; set; } = new List<Kismi>();
            public decimal? Miktar { get; set; } public decimal Toplam { get; set; } public string Lot { get; set; } public string Skt { get; set; } public string Not { get; set; } public string Sayan { get; set; } public DateTime Zaman { get; set; }
        }
        public class Satir
        {
            public int Id { get; set; } public string Anahtar { get; set; }
            public string Sirket { get; set; } public string DepoKod { get; set; } public string Depo { get; set; } public string Kod { get; set; } public string Ad { get; set; } public string Tip { get; set; } public string Birim { get; set; }
            public string Lot { get; set; } public string Skt { get; set; } public string Konum { get; set; } public string Mulkiyet { get; set; }
            public string AnaGrup { get; set; } public string Grup { get; set; } public string Sinif { get; set; } public string UrunGrubu { get; set; } public string Seri { get; set; }
            // ---- yetkili katmanı (personele gönderilmez)
            public decimal SistemMiktar { get; set; } public decimal OncekiSayim { get; set; } public string OncekiSayimTarihi { get; set; } public decimal FiiliKayit { get; set; } public decimal Maliyet { get; set; }
            // ---- sayım
            /// <summary>Otomatik listeye düşme nedeni (OtomatikEsitle): Son Sayımda Sayılmadı · Hiç Sayılmadı · Alış Faturası; NedenBilgi = dayanak (tarih, fatura no). Miktar içermez.</summary>
            public string Neden { get; set; } public string NedenBilgi { get; set; }
            public string Durum { get; set; } = SBekliyor; public int Tur { get; set; } = 1; public bool Eklendi { get; set; } public bool GeciciKart { get; set; } public string EkAciklama { get; set; }
            public List<AlanSayim> Sayimlar { get; set; } = new List<AlanSayim>(); public List<Iz> Gecmis { get; set; } = new List<Iz>();
        }
        // ---- ÜÇ AŞAMALI ONAY (9 Ara 2026, IT Geliştirme Talebi Rev. 02 § 04): Sevkiyat Yetkilisi → Muhasebe Yetkilisi → Üretim Direktörü (nihai). Üç onay tamamlanmadan belge kesinleşmez,
        //      Konsolide Stok Raporu'na işlenmez ve SAP düzeltme kaydı oluşmaz. Aynı kullanıcı bir belgede birden fazla aşamayı onaylayamaz. Onaylayanın adı, görevi, tarihi ve saati kayıtta durur.
        public const string RSevkiyat = "Sevkiyat", RMuhasebe = "Muhasebe", RDirektor = "Üretim Direktörü";
        public static readonly string[] OnayAsamalari = { RSevkiyat, RMuhasebe, RDirektor };
        static string GorevAd(string asama) => asama == RDirektor ? "Üretim Direktörü" : asama + " Yetkilisi";
        public class Onay { public string Asama { get; set; } public string Kisi { get; set; } public string Gorev { get; set; } public DateTime Zaman { get; set; } }
        public class RolIstek { public Dictionary<string, List<string>> Roller { get; set; } }
        public class SapIslem { public string Tur { get; set; } public string Anahtar { get; set; } public string Kod { get; set; } public string Ad { get; set; } public string Birim { get; set; } public decimal Miktar { get; set; } public decimal Tutar { get; set; } public string Kaynak { get; set; } public string Hedef { get; set; } public string Durum { get; set; } }
        public class Belge
        {
            public int Id { get; set; } public string No { get; set; } public string Donem { get; set; } public string Aciklama { get; set; }
            public List<string> Sirketler { get; set; } = new List<string>(); public List<string> Depolar { get; set; } = new List<string>(); public List<string> Tipler { get; set; } = new List<string>(); public List<string> Sorumlular { get; set; } = new List<string>();
            public string Durum { get; set; } = BAcik; public string Olusturan { get; set; } public DateTime Olusturma { get; set; } public string Onaylayan { get; set; } public DateTime? Kapanis { get; set; }
            /// <summary>Otomatik açılan sayım (OtomatikEsitle): OtoAnahtar = şirket | depo kodu.</summary>
            public bool Otomatik { get; set; } public string OtoAnahtar { get; set; }
            /// <summary>Onay aşamaları (sırayla) ve sayımın tamamlanıp onaya gönderildiği an.</summary>
            public List<Onay> Onaylar { get; set; } = new List<Onay>(); public DateTime? Tamamlanma { get; set; }
            public List<Satir> Satirlar { get; set; } = new List<Satir>(); public List<Iz> Gecmis { get; set; } = new List<Iz>(); public List<SapIslem> SapIslemleri { get; set; } = new List<SapIslem>();
        }
        /// <summary>El terminali: okutulan barkod → stok kodu eşlemesi (stok verisinde barkod alanı yok; ilk okutmada sayan eşler, sonraki okutmalarda ürün kendiliğinden açılır).</summary>
        public class BarkodTanim { public string Barkod { get; set; } public string Kod { get; set; } public string Giren { get; set; } public DateTime Zaman { get; set; } }
        public class BarkodIstek { public string Barkod { get; set; } public string Kod { get; set; } }
        class Depo_ { public List<Belge> Belgeler { get; set; } = new List<Belge>(); public List<AmbalajTanim> Ambalajlar { get; set; } = new List<AmbalajTanim>(); public List<BarkodTanim> Barkodlar { get; set; } = new List<BarkodTanim>(); public Dictionary<string, List<string>> OnayRolleri { get; set; } = new Dictionary<string, List<string>>(); }

        // ---- istekler
        public class BaslatIstek { public string Donem { get; set; } public string Aciklama { get; set; } public List<string> Sirketler { get; set; } public List<string> Depolar { get; set; } public List<string> Tipler { get; set; } public List<string> Sorumlular { get; set; } }
        public class SayIstek
        {
            public int BelgeId { get; set; } public int SatirId { get; set; } public string AlanDurum { get; set; } public string DepoKod { get; set; } public string Yer { get; set; }
            public List<AmbalajGiris> Ambalajlar { get; set; } public List<Kismi> Kismiler { get; set; } public decimal? Miktar { get; set; } public string Lot { get; set; } public string Skt { get; set; } public string Not { get; set; }
            // yeni ürün (SatirId = 0): mevcut stok kartı (Kod) ya da geçici kart (Ad + Birim)
            public string Sirket { get; set; } public string Kod { get; set; } public string Ad { get; set; } public string Birim { get; set; } public string EkAciklama { get; set; }
        }
        public class KararIstek { public int BelgeId { get; set; } public string Islem { get; set; } public List<int> Satirlar { get; set; } public int SayimId { get; set; } public string Gerekce { get; set; } }
        public class AmbalajIstek { public string Kod { get; set; } public List<AmbalajTanim> Tanimlar { get; set; } }

        static readonly object Kilit = new object();
        static Depo_ _d;
        static readonly JsonSerializerOptions Secenek = new JsonSerializerOptions { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping, PropertyNameCaseInsensitive = true, WriteIndented = true };
        static string Dosya => string.IsNullOrEmpty(PersonelMaliyetKalici.Dizin) ? null : Path.Combine(PersonelMaliyetKalici.Dizin, "App_Data", "stok-sayim-belge.json");
        static Depo_ Yukle()
        {
            if (_d != null) return _d;
            _d = new Depo_();
            try { var f = Dosya; if (f != null && File.Exists(f)) _d = JsonSerializer.Deserialize<Depo_>(File.ReadAllText(f), Secenek) ?? new Depo_(); }
            catch (Exception ex) { Console.WriteLine($"[Kalıcı] Stok sayım belgeleri okunamadı: {ex.Message}"); }
            _d.Belgeler ??= new List<Belge>(); _d.Ambalajlar ??= new List<AmbalajTanim>(); _d.Barkodlar ??= new List<BarkodTanim>(); _d.OnayRolleri ??= new Dictionary<string, List<string>>(); foreach (var b in _d.Belgeler) b.Onaylar ??= new List<Onay>();
            return _d;
        }
        static void Yaz()
        {
            var f = Dosya; if (f == null) return;
            try { Directory.CreateDirectory(Path.GetDirectoryName(f)); File.WriteAllText(f, JsonSerializer.Serialize(_d, Secenek)); }
            catch (Exception ex) { Console.WriteLine($"[Kalıcı] Stok sayım belgeleri yazılamadı: {ex.Message}"); }
        }

        static string Kirp(string s, int n) { s = (s ?? "").Trim(); return s.Length > n ? s.Substring(0, n) : s; }
        static string Gun(DateTime t) => t.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        public static bool Yetkili(string kod) => OrnekVeri.Kullanicilar.Any(k => string.Equals(k.Kod, kod, StringComparison.OrdinalIgnoreCase) && k.Yetki == "A");
        static bool KgMi(string birim) => string.Equals((birim ?? "").Trim(), "kg", StringComparison.OrdinalIgnoreCase);

        /// <summary>Konsolide Stok Raporu'nun stok satırları: örnek paket + kullanıcının eklediği ürünler; onaylı sayım varsa fiili odur (stok-raporu.js hazirla ile aynı kural).</summary>
        internal static List<Satir> StokSatirlari()
        {
            var l = new List<Satir>(); dynamic p = StokRaporOrnek.Paket();
            var onayli = StokSayimKayit.Liste().Where(x => x.Durum == StokSayimKayit.Onayli).GroupBy(x => x.Anahtar).ToDictionary(g => g.Key, g => g.OrderBy(x => x.OnayZamani).Last());
            foreach (dynamic s in p.satirlar)
            {
                string lot = (string)s.lot ?? "", an = $"{s.sirket}|{s.depoKod}|{s.kod}|{lot}";
                decimal sayilan = (decimal)s.sayilan, giris = (decimal)s.giris, cikis = (decimal)s.cikis; string st = (string)s.sayimTarihi;
                if (onayli.TryGetValue(an, out var o)) { sayilan = o.Sayilan; giris = 0; cikis = 0; st = o.Tarih; }
                l.Add(new Satir { Anahtar = an, Sirket = (string)s.sirket, DepoKod = (string)s.depoKod, Depo = (string)s.depo, Kod = (string)s.kod, Ad = (string)s.ad, Tip = (string)s.tip, Birim = (string)s.birim, Lot = lot, Skt = (bool)s.sktTakibi ? (string)s.skt : "",
                    Konum = (string)s.konum, Mulkiyet = (string)s.mulkiyet, AnaGrup = (string)s.anaGrup, Grup = (string)s.grup, Sinif = (string)s.sinif, UrunGrubu = (string)s.urunGrubu, Seri = (string)s.seri,
                    SistemMiktar = (decimal)s.rMiktar, OncekiSayim = sayilan, OncekiSayimTarihi = st, FiiliKayit = sayilan + giris - cikis, Maliyet = (decimal)s.fMaliyet });
            }
            foreach (var u in StokTanimKayit.Urunler())
            {
                string an = StokTanimKayit.Anahtar(u); decimal sayilan = u.Miktar; string st = "";
                if (onayli.TryGetValue(an, out var o)) { sayilan = o.Sayilan; st = o.Tarih; }
                l.Add(new Satir { Anahtar = an, Sirket = u.Sirket, DepoKod = u.DepoKod, Depo = u.Depo, Kod = u.Kod, Ad = u.Ad, Tip = u.Tip, Birim = u.Birim, Lot = u.Lot ?? "", Skt = "", Konum = "Depoda", Mulkiyet = "Gruba Ait",
                    AnaGrup = "", Grup = "", Sinif = "", UrunGrubu = "", Seri = "", SistemMiktar = u.MuhMiktar, OncekiSayim = sayilan, OncekiSayimTarihi = st, FiiliKayit = sayilan, Maliyet = u.Maliyet });
            }
            return l;
        }

        /// <summary>Planlama için kapsam seçenekleri ve kapsamdaki satır sayıları (miktar içermez).</summary>
        public static object Kapsam()
        {
            var l = StokSatirlari();
            return new
            {
                sirketler = l.Select(x => x.Sirket).Distinct().OrderBy(x => x).ToList(),
                depolar = l.Select(x => x.DepoKod + " · " + x.Depo).Distinct().OrderBy(x => x).ToList(),
                tipler = l.Select(x => x.Tip).Distinct().OrderBy(x => x).ToList(),
                satirlar = l.Select(x => new { sirket = x.Sirket, depo = x.DepoKod + " · " + x.Depo, tip = x.Tip }).ToList(),
                kartlar = l.GroupBy(x => x.Sirket + "|" + x.Kod).Select(g => new { sirket = g.First().Sirket, kod = g.First().Kod, ad = g.First().Ad, birim = g.First().Birim, tip = g.First().Tip }).ToList(),
                depoListe = l.GroupBy(x => x.Sirket + "|" + x.DepoKod).Select(g => new { sirket = g.First().Sirket, depoKod = g.First().DepoKod, depo = g.First().Depo }).OrderBy(x => x.sirket).ThenBy(x => x.depoKod).ToList()
            };
        }

        public static List<AmbalajTanim> Ambalajlar() { lock (Kilit) return Yukle().Ambalajlar.ToList(); }
        public static List<Belge> Belgeler() { lock (Kilit) return Yukle().Belgeler.ToList(); }
        public static List<BarkodTanim> Barkodlar() { lock (Kilit) return Yukle().Barkodlar.ToList(); }

        /// <summary>Onay rolleri: aşama → yetkili kullanıcı adları (Sayım Planlama › Onay Yetkilileri). Bir aşamada tanım yoksa o aşamayı portal yöneticisi onaylar.</summary>
        public static Dictionary<string, List<string>> OnayRolleri()
        { lock (Kilit) { var d = Yukle(); return OnayAsamalari.ToDictionary(a => a, a => d.OnayRolleri.TryGetValue(a, out var l) && l != null ? l.ToList() : new List<string>()); } }
        /// <summary>Kişinin onay rolleri (boş liste: onay yetkilisi değil).</summary>
        public static List<string> KisiRolleri(string kisi) => OnayRolleri().Where(x => x.Value.Contains(kisi)).Select(x => x.Key).ToList();
        public static string RolKaydet(RolIstek g, string kisi)
        {
            var adlar = new HashSet<string>(OrnekVeri.Kullanicilar.Select(k => k.Ad)); var yeni = new Dictionary<string, List<string>>(); var gorulen = new Dictionary<string, string>();
            foreach (var a in OnayAsamalari)
            {
                var l = (g?.Roller != null && g.Roller.TryGetValue(a, out var x) && x != null ? x : new List<string>()).Where(z => !string.IsNullOrWhiteSpace(z)).Select(z => z.Trim()).Distinct().ToList();
                foreach (var ad in l)
                {
                    if (!adlar.Contains(ad)) return $"{ad} portal kullanıcısı değil.";
                    if (gorulen.TryGetValue(ad, out var once)) return $"{ad} hem {once} hem {a} onay rolünde olamaz; üç rol ayrı kullanıcılara verilir.";
                    gorulen[ad] = a;
                }
                yeni[a] = l;
            }
            lock (Kilit) { var d = Yukle(); d.OnayRolleri = yeni; Yaz(); }
            return null;
        }

        /// <summary>
        /// SON SAYIMDAN SONRAKİ ALIŞ FATURALARI (Rev. 02 § 05, "Sonradan Eklenen Ürünler"): ilgili şirket / depoda ürünün son sayımından sonra işlenen faturalı girişler. Yeni stok kartı şart
        /// değildir; mevcut ürünün yeniden alınması da listelenir. Sayım referansı: satırın Son Sayım tarihi, yoksa deponun en son sayım tarihi. Ambalaj adedi yalnız ürünün tek bir net KG
        /// tanımı varsa hesaplanır (tahmin yapılmaz). MİKTAR İÇERİR — yalnız yetkiliye gönderilir.
        /// </summary>
        public static List<object> SonrakiAlislar()
        {
            var sonuc = new List<object>(); var stok = StokSatirlari();
            var depoSon = stok.Where(x => !string.IsNullOrEmpty(x.OncekiSayimTarihi)).GroupBy(x => x.Sirket + "|" + x.DepoKod).ToDictionary(g => g.Key, g => g.Max(x => x.OncekiSayimTarihi));
            var kartlar = stok.GroupBy(x => x.Sirket + "|" + x.DepoKod + "|" + x.Kod).ToDictionary(g => g.Key, g => g.ToList());
            var urunAmb = new Dictionary<string, List<(string Tip, decimal Net)>>(StringComparer.OrdinalIgnoreCase);
            void AmbEkle(string kod, string tip, decimal net) { if (net <= 0) return; if (!urunAmb.TryGetValue(kod, out var l)) urunAmb[kod] = l = new List<(string, decimal)>(); if (!l.Any(z => z.Tip == tip)) l.Add((tip, net)); }
            foreach (dynamic a in FiyatUrunTanim.SayimAmbalajlari()) AmbEkle((string)a.kod, (string)a.tip, (decimal)(a.netKg ?? 0m));
            Dictionary<string, (int Id, string No, string Durum)> acik; Dictionary<string, int> belgeNo;
            lock (Kilit)
            {
                var d = Yukle(); foreach (var a in d.Ambalajlar) AmbEkle(a.Kod, a.Tip, a.NetKg);
                acik = d.Belgeler.Where(b => b.Durum == BAcik || b.Durum == BOnayda).SelectMany(b => b.Satirlar.Select(s => (s.Anahtar, b.Id, b.No, Durum: b.Durum == BOnayda ? SOnayda : s.Durum))).GroupBy(x => x.Anahtar).ToDictionary(g => g.Key, g => (g.First().Id, g.First().No, g.First().Durum));
                belgeNo = d.Belgeler.GroupBy(b => b.No).ToDictionary(g => g.Key, g => g.First().Id);
            }
            var onayli = StokSayimKayit.Liste().Where(x => x.Durum == StokSayimKayit.Onayli).GroupBy(x => x.Anahtar).ToDictionary(g => g.Key, g => g.OrderBy(x => x.OnayZamani).Last().Belge ?? "");
            dynamic p = StokRaporOrnek.Paket(); var ornekBelge = new Dictionary<string, string>();
            foreach (dynamic s in p.satirlar) ornekBelge[$"{s.sirket}|{s.depoKod}|{s.kod}|{(string)s.lot ?? ""}"] = (string)s.sayimBelge ?? "";
            foreach (dynamic g in p.girisler)
            {
                string fn = (string)g.fatura ?? ""; if (fn == "") continue; string tr = (string)g.tarih ?? "", lot = (string)g.lot ?? "", dk = $"{g.sirket}|{g.depoKod}";
                kartlar.TryGetValue(dk + "|" + (string)g.kod, out var kl); var r = kl?.FirstOrDefault(x => x.Lot == lot) ?? kl?.FirstOrDefault(); if (r == null) continue;
                string st = r.OncekiSayimTarihi ?? ""; if (st == "") depoSon.TryGetValue(dk, out st); st ??= "";
                if (st != "" && string.CompareOrdinal(tr, st) < 0) continue;   // son sayımdan önceki fatura
                decimal fiili = (decimal)g.fiili, muh = (decimal)g.muhasebe; bool kg = KgMi(r.Birim);
                urunAmb.TryGetValue(r.Kod, out var al); var tek = kg && al != null && al.Count == 1 ? al[0] : default;
                string sb = onayli.TryGetValue(r.Anahtar, out var ob) && ob != "" ? ob : ornekBelge.TryGetValue(r.Anahtar, out var eb) ? eb : "";
                acik.TryGetValue(r.Anahtar, out var ac);
                sonuc.Add(new
                {
                    sirket = r.Sirket, depoKod = r.DepoKod, depo = r.Depo, konum = r.Konum, tip = r.Tip, tarih = tr, fatura = fn, belge = (string)g.belge ?? "", tedarikci = (string)g.tedarikci ?? "", tur = (string)g.tur ?? "",
                    girisDurum = fiili > 0 ? "Fiili Giriş Yapıldı" : "Fiziksel Giriş Bekliyor", kod = r.Kod, ad = r.Ad, birim = r.Birim, lot,
                    ambalaj = tek.Tip ?? (al != null && al.Count > 1 ? string.Join(" · ", al.Select(z => z.Tip)) : ""), ambalajAdet = tek.Tip != null && tek.Net > 0 ? Math.Round(muh / tek.Net, 2) : (decimal?)null, miktar = muh, fiili, fiyat = (decimal)g.fiyat,
                    sonSayim = st, sonSayimBelge = sb, sonSayimBelgeId = sb != "" && belgeNo.TryGetValue(sb, out var bid) ? bid : 0,
                    sayimDurum = ac.No != null ? ac.Durum : "Sayım Listesinde Değil", sayimBelge = ac.No ?? "", sayimBelgeId = ac.Id
                });
            }
            return sonuc;
        }

        /// <summary>
        /// Barkod eşlemesi (el terminali). Sayım yapabilen herkes okuttuğu barkodu bir stok koduna bağlayabilir; var olan eşlemeyi değiştirmek ya da silmek (Kod boş) yalnız yetkilinin işidir.
        /// Barkod bir stok koduyla aynı olamaz (stok kodu zaten doğrudan okunur).
        /// </summary>
        public static string BarkodKaydet(BarkodIstek g, string kisi, bool yetkili)
        {
            string bk = Kirp(g?.Barkod, 60), kod = Kirp(g?.Kod, 40); if (bk == "") return "Barkod boş.";
            var stok = StokSatirlari();
            if (stok.Any(x => string.Equals(x.Kod, bk, StringComparison.OrdinalIgnoreCase))) return "Bu değer bir stok kodu; eşleme gerekmez.";
            lock (Kilit)
            {
                var d = Yukle(); var eski = d.Barkodlar.FirstOrDefault(x => string.Equals(x.Barkod, bk, StringComparison.OrdinalIgnoreCase));
                if (kod == "") { if (!yetkili) return "Barkod eşlemesini yalnız yetkili silebilir."; if (eski != null) { d.Barkodlar.Remove(eski); Yaz(); } return null; }
                var kart = stok.FirstOrDefault(x => string.Equals(x.Kod, kod, StringComparison.OrdinalIgnoreCase)) ?? d.Belgeler.SelectMany(b => b.Satirlar).FirstOrDefault(x => string.Equals(x.Kod, kod, StringComparison.OrdinalIgnoreCase));
                if (kart == null) return "Stok kodu tanınmadı.";
                if (eski != null) { if (string.Equals(eski.Kod, kart.Kod, StringComparison.OrdinalIgnoreCase)) return null; if (!yetkili) return $"Bu barkod {eski.Kod} koduna bağlı; değiştirmek için yetkiliye başvurun."; d.Barkodlar.Remove(eski); }
                d.Barkodlar.Add(new BarkodTanim { Barkod = bk, Kod = kart.Kod, Giren = kisi, Zaman = DateTime.Now }); Yaz(); return null;
            }
        }

        /// <summary>Konsolide Stok Raporu'na geri bildirim: açık / onay bekleyen sayımdaki satırların sayım durumu (miktar içermez).</summary>
        public static object AcikSatirlar()
        {
            lock (Kilit) return Yukle().Belgeler.Where(b => b.Durum == BAcik || b.Durum == BOnayda)
                .SelectMany(b => b.Satirlar.Select(s => new { anahtar = s.Anahtar, belge = b.No, durum = b.Durum == BOnayda ? SOnayda : s.Durum })).ToList();
        }

        public const string OtoKisi = "Otomatik · Konsolide Stok Raporu";
        public const string NSon = "Son Sayımda Sayılmadı", NHic = "Hiç Sayılmadı", NFatura = "Alış Faturası";
        static string TrGun(string g) => string.IsNullOrEmpty(g) || g.Length < 10 ? "—" : g.Substring(8, 2) + "." + g.Substring(5, 2) + "." + g.Substring(0, 4);
        /// <summary>
        /// OTOMATİK SAYIM LİSTESİ — 9 Ara 2026. Kullanıcının kuralı: "Konsolide Stok Raporu'nda son girilen sayım ile sayılmamış kalemler buraya otomatik düşsün; o ay alış faturası işlenmiş ve
        /// sayım yapılmamış … yine otomatik sayım için düşsün ki sayımı yapılsın, atlanmasın." Yetkili "Sayımı Başlat" demeden iki nedenle satır düşer:
        ///   1) SON SAYIMDA SAYILMADI — satırın Son Sayım tarihi, aynı şirket + deponun en son sayım tarihinden eskiyse (o deponun son sayımında atlanmış) ya da satır hiç sayılmamışsa
        ///      (deponun son sayımı = otomatik belge dışındaki en yeni sayım; otomatik belgeyle yapılan tamamlama sayımı bu tarihi ilerletmez)
        ///      (bakiyesi sıfır olan satır alınmaz);
        ///   2) ALIŞ FATURASI — içinde bulunulan ay faturalı giriş (satınalma / grup içi alım) işlenmiş ve o faturadan sonra sayım girilmemişse.
        /// Satır, şirket + depo başına o ayın otomatik sayım belgesine eklenir (sorumlu: herkes). Açık / onay bekleyen bir sayımda olan satır yeniden alınmaz; bu ay onaylanmış ya da iptal edilmiş
        /// sayımdaki satır yalnız o tarihten SONRA yeni alış faturası gelirse yeniden düşer. Otomatik belgede henüz sayılmamış ve artık iki nedene de uymayan satır listeden çıkar (liste Konsolide
        /// Stok Raporu ile iki yönlü eşitlenir); sayım girilmiş satıra dokunulmaz. Dönen değer: listeye düşen yeni satır sayısı.
        /// </summary>
        public static int OtomatikEsitle()
        {
            var stok = StokSatirlari(); var simdi = DateTime.Now; string donem = simdi.ToString("yyyy-MM", CultureInfo.InvariantCulture);
            // satırın en son onaylı sayımının belgesi (bu modülden onaylananlar): otomatik belge mi diye bakılır
            var sonBelge = StokSayimKayit.Liste().Where(x => x.Durum == StokSayimKayit.Onayli).GroupBy(x => x.Anahtar).ToDictionary(g => g.Key, g => g.OrderBy(x => x.OnayZamani).Last().Belge ?? "");
            // bu ayın alış faturaları: şirket | depo | stok kodu → (tarih, fatura, lot)
            var fat = new Dictionary<string, List<(string Tarih, string Fatura, string Lot)>>();
            try
            {
                dynamic p = StokRaporOrnek.Paket();
                foreach (dynamic g in p.girisler)
                {
                    string fn = (string)g.fatura ?? "", tr = (string)g.tarih ?? ""; if (fn == "" || !tr.StartsWith(donem, StringComparison.Ordinal)) continue;
                    string a = $"{g.sirket}|{g.depoKod}|{g.kod}"; if (!fat.TryGetValue(a, out var l)) fat[a] = l = new List<(string, string, string)>(); l.Add((tr, fn, (string)g.lot ?? ""));
                }
            }
            catch (Exception ex) { Console.WriteLine($"[Stok Sayım] Giriş belgeleri okunamadı: {ex.Message}"); }
            lock (Kilit)
            {
                var d = Yukle(); bool degisti = false; int eklenen = 0;
                // şirket + deponun SON SAYIM tarihi. Otomatik belgeyle yapılan sayım bir TAMAMLAMA sayımıdır (önceki sayımda atlanan ya da yeni alınan kalem sayılır): deponun son sayım tarihini
                // ilerletmez. Yoksa tamamlama sayımı onaylanınca o depoda önceki sayımda sayılmış bütün kalemler "son sayımda sayılmadı" diye listeye geri düşerdi (9 Ara 2026 denemesinde görüldü).
                var otoNo = new HashSet<string>(d.Belgeler.Where(b => b.Otomatik).Select(b => b.No));
                var depoSon = stok.Where(x => !string.IsNullOrEmpty(x.OncekiSayimTarihi) && !(sonBelge.TryGetValue(x.Anahtar, out var sb) && otoNo.Contains(sb)))
                    .GroupBy(x => x.Sirket + "|" + x.DepoKod).ToDictionary(g => g.Key, g => g.Max(x => x.OncekiSayimTarihi));
                // bu ay kapanmış (onaylı / iptal) sayımdaki satırlar: en son işlem günü
                var islenen = new Dictionary<string, string>();
                foreach (var b in d.Belgeler.Where(b => b.Donem == donem && (b.Durum == BOnayli || b.Durum == BIptal)))
                    foreach (var s in b.Satirlar) { string g = Gun(b.Kapanis ?? b.Olusturma); if (!islenen.TryGetValue(s.Anahtar, out var o) || string.CompareOrdinal(g, o) > 0) islenen[s.Anahtar] = g; }
                // nedenler
                var neden = new Dictionary<string, (string Neden, string Bilgi)>();
                foreach (var x in stok)
                {
                    string st = x.OncekiSayimTarihi ?? "", dk = x.Sirket + "|" + x.DepoKod; islenen.TryGetValue(x.Anahtar, out var isl);
                    (string Tarih, string Fatura, string Lot) f = default;
                    if (fat.TryGetValue(dk + "|" + x.Kod, out var fl))
                        f = fl.Where(y => (y.Lot == "" || x.Lot == "" || y.Lot == x.Lot) && (st == "" || string.CompareOrdinal(y.Tarih, st) >= 0) && (isl == null || string.CompareOrdinal(y.Tarih, isl) > 0)).OrderBy(y => y.Tarih).LastOrDefault();
                    bool bakiye = x.SistemMiktar != 0 || x.FiiliKayit != 0; depoSon.TryGetValue(dk, out var ds);
                    string a = isl != null || !bakiye ? null : st == "" ? NHic : ds != null && string.CompareOrdinal(st, ds) < 0 ? NSon : null;
                    string aBilgi = a == NSon ? $"Son Sayım {TrGun(st)} · Depo Son Sayımı {TrGun(ds)}" : a == NHic ? "Sayım Kaydı Yok" : null;
                    if (f.Fatura != null) neden[x.Anahtar] = (NFatura, $"{f.Fatura} · {TrGun(f.Tarih)}" + (a != null ? " · " + a : st != "" ? $" · Son Sayım {TrGun(st)}" : ""));
                    else if (a != null) neden[x.Anahtar] = (a, aBilgi);
                }
                // otomatik açık belgelerde: sayılmamış ve artık nedeni kalmayan satır çıkar, kalanların nedeni güncellenir
                foreach (var b in d.Belgeler.Where(b => b.Otomatik && b.Durum == BAcik).ToList())
                {
                    int once = b.Satirlar.Count;
                    b.Satirlar.RemoveAll(s => !s.Eklendi && s.Tur == 1 && s.Sayimlar.Count == 0 && s.Durum == SBekliyor && !neden.ContainsKey(s.Anahtar));
                    foreach (var s in b.Satirlar) if (neden.TryGetValue(s.Anahtar, out var n) && (s.Neden != n.Neden || s.NedenBilgi != n.Bilgi)) { s.Neden = n.Neden; s.NedenBilgi = n.Bilgi; degisti = true; }
                    if (b.Satirlar.Count != once) { degisti = true; if (b.Satirlar.Count == 0) d.Belgeler.Remove(b); else b.Gecmis.Add(new Iz { Zaman = simdi, Kisi = OtoKisi, Islem = $"Nedeni kalmayan {once - b.Satirlar.Count} satır listeden çıktı" }); }
                }
                var kapsanan = new HashSet<string>(d.Belgeler.Where(b => b.Durum == BAcik || b.Durum == BOnayda).SelectMany(b => b.Satirlar.Select(s => s.Anahtar)));
                var yeni = stok.Where(x => neden.ContainsKey(x.Anahtar) && !kapsanan.Contains(x.Anahtar)).ToList();
                foreach (var g in yeni.GroupBy(x => x.Sirket + "|" + x.DepoKod).OrderBy(x => x.Key, StringComparer.Ordinal))
                {
                    var b = d.Belgeler.FirstOrDefault(x => x.Otomatik && x.Durum == BAcik && x.Donem == donem && x.OtoAnahtar == g.Key); var ilk = g.First(); bool acildi = b == null;
                    if (b == null)
                    {
                        int id = d.Belgeler.Count == 0 ? 1 : d.Belgeler.Max(x => x.Id) + 1;
                        b = new Belge { Id = id, No = $"SYM-{simdi:yyyy}-{id:0000}", Donem = donem, Aciklama = $"{ilk.Sirket} · {ilk.DepoKod} · {ilk.Depo}", Sirketler = new List<string> { ilk.Sirket }, Depolar = new List<string> { ilk.DepoKod + " · " + ilk.Depo }, Olusturan = OtoKisi, Olusturma = simdi, Otomatik = true, OtoAnahtar = g.Key };
                        d.Belgeler.Add(b);
                    }
                    int n = b.Satirlar.Count == 0 ? 0 : b.Satirlar.Max(x => x.Id);
                    foreach (var s in g) { s.Id = ++n; s.Neden = neden[s.Anahtar].Neden; s.NedenBilgi = neden[s.Anahtar].Bilgi; b.Satirlar.Add(s); }
                    b.Gecmis.Add(new Iz { Zaman = simdi, Kisi = OtoKisi, Islem = (acildi ? "Otomatik sayım açıldı" : "Listeye yeni kalem düştü") + $" · {g.Count()} satır ({string.Join(", ", g.GroupBy(s => s.Neden).Select(z => z.Key + " " + z.Count()))})" });
                    eklenen += g.Count(); degisti = true;
                }
                if (degisti) Yaz(); return eklenen;
            }
        }

        static decimal SatirToplam(Satir s) => s.Sayimlar.Where(a => a.Tur == s.Tur).Sum(a => a.Toplam);
        static bool Sayildi(Satir s) => s.Durum != SBekliyor && s.Durum != STekrar;

        /// <summary>KÖR görünüm: personele giden belge. Sistem miktarı, önceki sayım, kayıtlı fiili, maliyet, fark ve önceki turların sayımları YOKTUR.</summary>
        public static object PersonelGorunum(Belge b, string kisi) => new
        {
            id = b.Id, no = b.No, donem = b.Donem, aciklama = b.Aciklama, otomatik = b.Otomatik, durum = b.Durum, sorumlular = b.Sorumlular, olusturma = b.Olusturma,
            satirlar = b.Satirlar.Select(s => new
            {
                id = s.Id, sirket = s.Sirket, depoKod = s.DepoKod, depo = s.Depo, kod = s.Kod, ad = s.Ad, tip = s.Tip, birim = s.Birim, lot = s.Lot, skt = s.Skt, konum = s.Konum, mulkiyet = s.Mulkiyet,
                anaGrup = s.AnaGrup, grup = s.Grup, sinif = s.Sinif, urunGrubu = s.UrunGrubu, seri = s.Seri, durum = s.Durum, tur = s.Tur, eklendi = s.Eklendi, geciciKart = s.GeciciKart, neden = s.Neden ?? "", nedenBilgi = s.NedenBilgi ?? "",
                sayimlar = s.Sayimlar.Where(a => a.Tur == s.Tur).Select(a => new { id = a.Id, alanDurum = a.AlanDurum, depoKod = a.DepoKod, depo = a.Depo, yer = a.Yer, ambalajlar = a.Ambalajlar, kismiler = a.Kismiler, miktar = a.Miktar, toplam = a.Toplam, lot = a.Lot, skt = a.Skt, not = a.Not, sayan = a.Sayan, zaman = a.Zaman }).ToList()
            }).ToList()
        };

        /// <summary>Yetkili görünümü: bütün alanlar + fiziksel toplam, fark, fark değeri, alan uyuşmazlığı.</summary>
        public static object YetkiliGorunum(Belge b) => YetkiliGorunum(b, true);
        /// <summary>tam = false: Üretim Direktörü rolü olmayan onaycı (Sevkiyat · Muhasebe) — sistem miktarı, önceki sayım, maliyet ve fark gönderilmez.</summary>
        public static object YetkiliGorunum(Belge b, bool tam) => new
        {
            id = b.Id, no = b.No, donem = b.Donem, aciklama = b.Aciklama, otomatik = b.Otomatik, durum = b.Durum, sirketler = b.Sirketler, depolar = b.Depolar, tipler = b.Tipler, sorumlular = b.Sorumlular,
            olusturan = b.Olusturan, olusturma = b.Olusturma, onaylayan = b.Onaylayan, kapanis = b.Kapanis, gecmis = b.Gecmis, sap = tam ? b.SapIslemleri : new List<SapIslem>(),
            onaylar = b.Onaylar, tamamlanma = b.Tamamlanma ?? b.Gecmis.Where(g => g.Islem != null && g.Islem.StartsWith("Sayım tamamlandı")).Select(g => (DateTime?)g.Zaman).LastOrDefault(),
            satirlar = b.Satirlar.Select(s =>
            {
                bool sayildi = Sayildi(s); decimal top = SatirToplam(s); var son = s.Sayimlar.Where(a => a.Tur == s.Tur).OrderBy(a => a.Zaman).LastOrDefault();
                return new
                {
                    id = s.Id, anahtar = s.Anahtar, sirket = s.Sirket, depoKod = s.DepoKod, depo = s.Depo, kod = s.Kod, ad = s.Ad, tip = s.Tip, birim = s.Birim, lot = s.Lot, skt = s.Skt, konum = s.Konum, mulkiyet = s.Mulkiyet,
                    anaGrup = s.AnaGrup, grup = s.Grup, sinif = s.Sinif, urunGrubu = s.UrunGrubu, seri = s.Seri, durum = s.Durum, tur = s.Tur, eklendi = s.Eklendi, geciciKart = s.GeciciKart, ekAciklama = s.EkAciklama, neden = s.Neden ?? "", nedenBilgi = s.NedenBilgi ?? "",
                    sistem = tam ? s.SistemMiktar : (decimal?)null, onceki = tam ? s.OncekiSayim : (decimal?)null, oncekiTarih = tam ? s.OncekiSayimTarihi : null, fiiliKayit = tam ? s.FiiliKayit : (decimal?)null, maliyet = tam ? s.Maliyet : (decimal?)null,
                    sayildi, fiziksel = sayildi ? top : (decimal?)null, fark = tam && sayildi ? top - s.SistemMiktar : (decimal?)null, farkDeger = tam && sayildi ? (top - s.SistemMiktar) * s.Maliyet : (decimal?)null,
                    alanFarkli = s.Sayimlar.Any(a => a.Tur == s.Tur && a.AlanDurum == AFarkli), alanSayisi = s.Sayimlar.Count(a => a.Tur == s.Tur), sayan = son?.Sayan, zaman = son?.Zaman,
                    sayimlar = s.Sayimlar, gecmis = s.Gecmis
                };
            }).ToList()
        };

        public static bool Gorebilir(Belge b, string kisi, bool yetkili) => yetkili || (b.Durum == BAcik && (b.Sorumlular.Count == 0 || b.Sorumlular.Contains(kisi)));

        /// <summary>Sayımı başlatır: kapsamdaki stok satırları belgeye alınır, başlangıç sistem miktarı yetkili katmanda saklanır. Başka açık belgedeki satır yeniden alınmaz (mükerrer sayım engeli).</summary>
        public static (Belge Kayit, string Hata) Baslat(BaslatIstek g, string kisi)
        {
            if (g == null) return (null, "İstek boş.");
            string donem = Kirp(g.Donem, 7); if (!DateTime.TryParseExact(donem + "-01", "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out _)) return (null, "Sayım dönemi seçilmeli.");
            var sir = (g.Sirketler ?? new List<string>()).Where(x => !string.IsNullOrWhiteSpace(x)).ToList(); var dep = (g.Depolar ?? new List<string>()).Where(x => !string.IsNullOrWhiteSpace(x)).ToList(); var tip = (g.Tipler ?? new List<string>()).Where(x => !string.IsNullOrWhiteSpace(x)).ToList();
            var hepsi = StokSatirlari().Where(x => (sir.Count == 0 || sir.Contains(x.Sirket)) && (dep.Count == 0 || dep.Contains(x.DepoKod + " · " + x.Depo)) && (tip.Count == 0 || tip.Contains(x.Tip))).ToList();
            if (hepsi.Count == 0) return (null, "Seçilen kapsamda stok satırı yok.");
            lock (Kilit)
            {
                var d = Yukle(); var acik = new HashSet<string>(d.Belgeler.Where(b => b.Durum == BAcik || b.Durum == BOnayda).SelectMany(b => b.Satirlar.Select(s => s.Anahtar)));
                var alinacak = hepsi.Where(x => !acik.Contains(x.Anahtar)).ToList();
                if (alinacak.Count == 0) return (null, "Kapsamdaki bütün satırlar başka bir açık sayımda; aynı ürün-lot-depo iki sayıma alınmaz.");
                int id = d.Belgeler.Count == 0 ? 1 : d.Belgeler.Max(b => b.Id) + 1; var simdi = DateTime.Now;
                var b2 = new Belge { Id = id, No = $"SYM-{simdi:yyyy}-{id:0000}", Donem = donem, Aciklama = Kirp(g.Aciklama, 200), Sirketler = sir, Depolar = dep, Tipler = tip, Sorumlular = (g.Sorumlular ?? new List<string>()).Where(x => !string.IsNullOrWhiteSpace(x)).Distinct().ToList(), Olusturan = kisi, Olusturma = simdi };
                int n = 0; foreach (var s in alinacak) { s.Id = ++n; b2.Satirlar.Add(s); }
                b2.Gecmis.Add(new Iz { Zaman = simdi, Kisi = kisi, Islem = $"Sayım başlatıldı · {alinacak.Count} satır" + (alinacak.Count < hepsi.Count ? $" · {hepsi.Count - alinacak.Count} satır başka açık sayımda olduğu için alınmadı" : "") });
                d.Belgeler.Add(b2); Yaz(); return (b2, null);
            }
        }

        /// <summary>Fiziksel sayım kaydı (alan başına). Toplam net KG sunucuda, tanımlı net KG ile hesaplanır. SatirId = 0 → listede olmayan ürün eklenir.</summary>
        public static (Belge Kayit, string Hata) Say(SayIstek g, string kisi, bool yetkili)
        {
            if (g == null) return (null, "İstek boş.");
            lock (Kilit)
            {
                var d = Yukle(); var b = d.Belgeler.FirstOrDefault(x => x.Id == g.BelgeId); if (b == null) return (null, "Sayım belgesi bulunamadı.");
                if (!Gorebilir(b, kisi, yetkili)) return (null, "Bu sayımda yetkiniz yok."); if (b.Durum != BAcik) return (null, "Sayım açık değil; kayıt girilemez.");
                var simdi = DateTime.Now; Satir s;
                if (g.SatirId == 0)
                {
                    // ---- YENİ ÜRÜN: mevcut stok kartı seçilirse içerik otomatik gelir; kart yoksa geçici kayıt yönetici onayına düşer
                    string sirket = Kirp(g.Sirket, 80), kod = Kirp(g.Kod, 40), depoKod = Kirp(g.DepoKod, 10), lot = Kirp(g.Lot, 40);
                    if (sirket == "" || depoKod == "") return (null, "Şirket ve depo seçilmeli.");
                    var stok = StokSatirlari(); var depo = stok.FirstOrDefault(x => x.Sirket == sirket && x.DepoKod == depoKod); if (depo == null) return (null, "Depo tanınmadı.");
                    var kart = kod == "" ? null : stok.FirstOrDefault(x => x.Sirket == sirket && string.Equals(x.Kod, kod, StringComparison.OrdinalIgnoreCase)) ?? stok.FirstOrDefault(x => string.Equals(x.Kod, kod, StringComparison.OrdinalIgnoreCase));
                    if (kart == null && Kirp(g.Ad, 120) == "") return (null, "Stok kartı bulunamadı; geçici kayıt için ürün adı ve birim girilmeli.");
                    string an = $"{sirket}|{depoKod}|{(kart?.Kod ?? (kod == "" ? "GECICI-" + simdi.ToString("yyMMddHHmmss") : kod))}|{lot}";
                    if (b.Satirlar.Any(x => x.Anahtar == an)) return (null, "Bu ürün-lot-depo sayım listesinde zaten var; listedeki satırdan sayın.");
                    var ayni = stok.FirstOrDefault(x => x.Anahtar == an);
                    s = new Satir { Id = b.Satirlar.Count == 0 ? 1 : b.Satirlar.Max(x => x.Id) + 1, Anahtar = an, Sirket = sirket, DepoKod = depoKod, Depo = depo.Depo, Kod = an.Split('|')[2], Ad = kart?.Ad ?? Kirp(g.Ad, 120), Tip = kart?.Tip ?? "Tanımsız", Birim = kart?.Birim ?? (Kirp(g.Birim, 10) == "" ? "kg" : Kirp(g.Birim, 10)),
                        Lot = lot, Skt = "", Konum = "Depoda", Mulkiyet = "Gruba Ait", AnaGrup = kart?.AnaGrup ?? "", Grup = kart?.Grup ?? "", Sinif = kart?.Sinif ?? "", UrunGrubu = kart?.UrunGrubu ?? "", Seri = kart?.Seri ?? "",
                        SistemMiktar = ayni?.SistemMiktar ?? 0, OncekiSayim = ayni?.OncekiSayim ?? 0, OncekiSayimTarihi = ayni?.OncekiSayimTarihi ?? "", FiiliKayit = ayni?.FiiliKayit ?? 0, Maliyet = ayni?.Maliyet ?? kart?.Maliyet ?? 0,
                        Eklendi = true, GeciciKart = kart == null, EkAciklama = Kirp(g.EkAciklama, 300) };
                    s.Gecmis.Add(new Iz { Zaman = simdi, Kisi = kisi, Islem = kart == null ? "Geçici kayıt olarak eklendi (stok kartı yok)" : "Sayım sırasında listeye eklendi" });
                    b.Satirlar.Add(s);
                }
                else { s = b.Satirlar.FirstOrDefault(x => x.Id == g.SatirId); if (s == null) return (null, "Sayım satırı bulunamadı."); if (s.Durum == SOnayli) return (null, "Onaylanmış satır değiştirilemez."); }

                string ad = (g.AlanDurum ?? "").Trim(); if (ad != AKayitli && ad != AFarkli && ad != AYok) return (null, "Alan doğrulaması seçilmeli: Kayıtlı Alanda · Farklı Alanda · Ürün Bulunamadı.");
                var a = new AlanSayim { Tur = s.Tur, AlanDurum = ad, DepoKod = s.DepoKod, Depo = s.Depo, Yer = Kirp(g.Yer, 80), Lot = Kirp(g.Lot, 40), Not = Kirp(g.Not, 300), Sayan = kisi, Zaman = simdi };
                if (!string.IsNullOrWhiteSpace(g.Skt)) { if (!DateTime.TryParseExact(g.Skt.Trim(), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var sk)) return (null, "Son kullanma tarihi geçersiz."); a.Skt = Gun(sk); }
                if (ad == AFarkli)
                {
                    string dk = Kirp(g.DepoKod, 10); if (dk == "" && a.Yer == "") return (null, "Farklı alan için gerçek depo ya da bölüm / raf girilmeli.");
                    if (dk != "" && dk != s.DepoKod) { var dp = StokSatirlari().FirstOrDefault(x => x.Sirket == s.Sirket && x.DepoKod == dk); if (dp == null) return (null, "Gerçek depo tanınmadı."); a.DepoKod = dk; a.Depo = dp.Depo; }
                }
                if (ad != AYok)
                {
                    var tanimlar = d.Ambalajlar.Where(t => string.Equals(t.Kod, s.Kod, StringComparison.OrdinalIgnoreCase)).ToList(); decimal top = 0; bool giris = false;
                    foreach (var x in g.Ambalajlar ?? new List<AmbalajGiris>())
                    {
                        if (x == null || x.Adet == 0) continue; if (x.Adet < 0 || x.Adet > 1_000_000) return (null, "Ambalaj adedi 0 ya da daha büyük olmalı.");
                        if (!KgMi(s.Birim)) return (null, "Ambalaj bazlı sayım yalnız stok birimi kg olan ürünlerde yapılır; miktarı stok birimiyle girin.");
                        // 9 Ara 2026: tanımlı ambalajda net KG tanımdan gelir; tanımı olmayan ambalajda sayanın etiketten okuyup girdiği net KG kullanılır (tahmin yapılmaz: net KG girilmemişse kayıt reddedilir)
                        string tip = Kirp(x.Tip, 40); if (tip == "") return (null, "Ambalaj tipi seçilmeli.");
                        var t = tanimlar.FirstOrDefault(z => z.Tip == tip); decimal net = t?.NetKg ?? x.NetKg;
                        if (net <= 0) return (null, $"{s.Kod} için \"{tip}\" net KG tanımı yok; ambalajın net KG'sini girin.");
                        if (net > 100_000) return (null, "Ambalaj net KG çok büyük.");
                        a.Ambalajlar.Add(new AmbalajGiris { Tip = tip, Adet = x.Adet, NetKg = Math.Round(net, 3) }); top += x.Adet * Math.Round(net, 3); giris = true;
                    }
                    foreach (var x in g.Kismiler ?? new List<Kismi>())
                    {
                        if (x == null || (!x.NetKg.HasValue && !x.BrutKg.HasValue)) continue; decimal net;
                        if (x.NetKg.HasValue) { if (x.NetKg < 0) return (null, "Kısmi ambalaj net KG 0 ya da daha büyük olmalı."); net = x.NetKg.Value; a.Kismiler.Add(new Kismi { Tip = Kirp(x.Tip, 30), NetKg = net, Net = net }); }
                        else
                        {
                            var t = tanimlar.FirstOrDefault(z => z.Tip == x.Tip); if (t == null || !t.DaraKg.HasValue) return (null, "Brüt tartım için ambalajın dara tanımı gerekli; tanım yoksa net KG girin.");
                            net = x.BrutKg.Value - t.DaraKg.Value; if (net < 0) return (null, "Brüt KG daradan küçük olamaz."); a.Kismiler.Add(new Kismi { Tip = t.Tip, BrutKg = x.BrutKg, DaraKg = t.DaraKg, Net = net });
                        }
                        top += net; giris = true;
                    }
                    if (g.Miktar.HasValue) { if (g.Miktar < 0 || g.Miktar > 1_000_000_000m) return (null, "Miktar 0 ya da daha büyük olmalı."); a.Miktar = Math.Round(g.Miktar.Value, 3); top += a.Miktar.Value; giris = true; }
                    if (!giris) return (null, "Miktar girilmedi: boş bırakılan satır sayılmamış kalır. Ürün yoksa \"Ürün Bulunamadı\" seçin.");
                    a.Toplam = Math.Round(top, 3);
                    if (a.Toplam == 0) a.AlanDurum = AYok;   // açıkça girilen sıfır = bulunamadı
                }
                // aynı ürün-lot-alan-tur ikinci kez girilirse öncekinin yerine geçer (mükerrer sayım olmaz)
                string alanAn = a.DepoKod + "|" + a.Yer.ToLowerInvariant(); var eski = s.Sayimlar.FirstOrDefault(x => x.Tur == s.Tur && (x.DepoKod + "|" + (x.Yer ?? "").ToLowerInvariant()) == alanAn);
                if (a.AlanDurum == AYok) { s.Sayimlar.RemoveAll(x => x.Tur == s.Tur); eski = null; }
                else s.Sayimlar.RemoveAll(x => x.Tur == s.Tur && x.AlanDurum == AYok);
                if (eski != null) s.Sayimlar.Remove(eski);
                a.Id = s.Sayimlar.Count == 0 ? 1 : s.Sayimlar.Max(x => x.Id) + 1; s.Sayimlar.Add(a);
                s.Durum = s.Sayimlar.Where(x => x.Tur == s.Tur).All(x => x.AlanDurum == AYok) ? SYok : SSayildi;
                s.Gecmis.Add(new Iz { Zaman = simdi, Kisi = kisi, Islem = (eski != null ? "Sayım güncellendi" : "Sayıldı") + $" · {a.AlanDurum} · {a.DepoKod} {a.Yer}".TrimEnd() + $" · tur {s.Tur}" });
                Yaz(); return (b, null);
            }
        }

        /// <summary>Belge ve satır kararları. Personel: sayimSil (kendi kaydı) · tamamla. Yetkili: tekrar · onayla · iptal · geriAc.</summary>
        public static (Belge Kayit, string Hata) Karar(KararIstek g, string kisi, bool yetkili)
        {
            if (g == null) return (null, "İstek boş.");
            lock (Kilit)
            {
                var d = Yukle(); var b = d.Belgeler.FirstOrDefault(x => x.Id == g.BelgeId); if (b == null) return (null, "Sayım belgesi bulunamadı.");
                bool onayci = d.OnayRolleri.Values.Any(l => l != null && l.Contains(kisi)); string gerekce = Kirp(g.Gerekce, 300);
                if (!Gorebilir(b, kisi, yetkili) && !(onayci && (g.Islem == "onayla" || g.Islem == "geriAc" || g.Islem == "tekrar"))) return (null, "Bu sayımda yetkiniz yok."); var simdi = DateTime.Now;
                switch (g.Islem)
                {
                    case "sayimSil":
                        {
                            if (b.Durum != BAcik) return (null, "Sayım açık değil.");
                            var s = b.Satirlar.FirstOrDefault(x => (g.Satirlar ?? new List<int>()).Contains(x.Id)); var a = s?.Sayimlar.FirstOrDefault(x => x.Id == g.SayimId && x.Tur == s.Tur); if (a == null) return (null, "Sayım kaydı bulunamadı.");
                            if (!yetkili && a.Sayan != kisi) return (null, "Yalnız kendi sayım kaydınızı silebilirsiniz.");
                            s.Sayimlar.Remove(a); bool kaldi = s.Sayimlar.Any(x => x.Tur == s.Tur);
                            s.Durum = kaldi ? (s.Sayimlar.Where(x => x.Tur == s.Tur).All(x => x.AlanDurum == AYok) ? SYok : SSayildi) : (s.Tur > 1 ? STekrar : SBekliyor);
                            s.Gecmis.Add(new Iz { Zaman = simdi, Kisi = kisi, Islem = "Sayım kaydı silindi" });
                            if (!kaldi && s.Eklendi && s.Tur == 1) b.Satirlar.Remove(s);   // sonradan eklenen ürünün tek kaydı silinirse satır da kalkar
                            break;
                        }
                    case "tamamla":
                        {
                            if (b.Durum != BAcik) return (null, "Sayım açık değil.");
                            int eksik = b.Satirlar.Count(x => !Sayildi(x)); if (eksik > 0) return (null, $"{eksik} satır sayılmadı; sayılmamış satır varken sayım kapatılamaz.");
                            b.Durum = BOnayda; b.Tamamlanma = simdi; b.Onaylar.Clear(); foreach (var s in b.Satirlar) s.Gecmis.Add(new Iz { Zaman = simdi, Kisi = kisi, Islem = "Onaya gönderildi" });
                            b.Gecmis.Add(new Iz { Zaman = simdi, Kisi = kisi, Islem = "Sayım tamamlandı · onaya gönderildi" }); break;
                        }
                    case "tekrar":
                        {
                            if (!yetkili && !onayci) return (null, "Tekrar sayımı yalnız yetkili isteyebilir."); if (b.Durum == BOnayli || b.Durum == BIptal) return (null, "Kapalı sayımda tekrar sayım istenemez.");
                            if (gerekce == "") return (null, "Tekrar sayım gerekçesi yazılmalı.");
                            var l = b.Satirlar.Where(x => (g.Satirlar ?? new List<int>()).Contains(x.Id) && Sayildi(x)).ToList(); if (l.Count == 0) return (null, "Tekrar sayılacak satır seçilmedi.");
                            foreach (var s in l) { s.Tur++; s.Durum = STekrar; s.Gecmis.Add(new Iz { Zaman = simdi, Kisi = kisi, Islem = $"Tekrar sayım istendi · tur {s.Tur} · {gerekce}" }); }
                            int silinen = b.Onaylar.Count; b.Onaylar.Clear();   // düzeltme sonrası onaylar yeniden alınır
                            b.Durum = BAcik; b.Gecmis.Add(new Iz { Zaman = simdi, Kisi = kisi, Islem = $"Tekrar sayım istendi · {l.Count} satır · {gerekce}" + (silinen > 0 ? $" · {silinen} onay sıfırlandı" : "") }); break;
                        }
                    case "geriAc":
                        {
                            if (!yetkili && !onayci) return (null, "Yalnız yetkili geri açabilir."); if (b.Durum != BOnayda) return (null, "Yalnız onay bekleyen sayım geri açılır.");
                            if (gerekce == "") return (null, "Red gerekçesi yazılmalı.");
                            int silinen = b.Onaylar.Count; b.Onaylar.Clear();
                            b.Durum = BAcik; b.Gecmis.Add(new Iz { Zaman = simdi, Kisi = kisi, Islem = $"Reddedildi · sayım yeniden açıldı · {gerekce}" + (silinen > 0 ? $" · {silinen} onay sıfırlandı" : "") }); break;
                        }
                    case "iptal":
                        {
                            if (!yetkili) return (null, "Yalnız yetkili iptal edebilir."); if (b.Durum == BOnayli) return (null, "Onaylanmış sayım iptal edilemez.");
                            b.Durum = BIptal; b.Kapanis = simdi; b.Gecmis.Add(new Iz { Zaman = simdi, Kisi = kisi, Islem = "Sayım iptal edildi" + (gerekce != "" ? " · " + gerekce : "") }); break;
                        }
                    case "onayla":
                        {
                            if (b.Durum != BOnayda) return (null, "Yalnız onay bekleyen sayım onaylanır.");
                            // sıradaki aşama: Sevkiyat → Muhasebe → Üretim Direktörü. Aşamada yetkili tanımlıysa yalnız onlar; tanım yoksa portal yöneticisi onaylar.
                            string asama = OnayAsamalari.FirstOrDefault(a => !b.Onaylar.Any(o => o.Asama == a)) ?? RDirektor;
                            d.OnayRolleri.TryGetValue(asama, out var rl); bool tanimli = rl != null && rl.Count > 0;
                            if (tanimli ? !rl.Contains(kisi) : !yetkili) return (null, $"{asama} onayı için yetkiniz yok." + (tanimli ? $" Yetkili: {string.Join(", ", rl)}." : ""));
                            if (b.Onaylar.Any(o => o.Kisi == kisi)) return (null, $"Bu sayımda {b.Onaylar.First(o => o.Kisi == kisi).Asama} onayını siz verdiniz; aynı kullanıcı birden fazla onay aşamasını üstlenemez.");
                            b.Onaylar.Add(new Onay { Asama = asama, Kisi = kisi, Gorev = GorevAd(asama), Zaman = simdi });
                            b.Gecmis.Add(new Iz { Zaman = simdi, Kisi = kisi, Islem = $"{asama} onayı verildi ({GorevAd(asama)})" });
                            if (asama != RDirektor) break;   // nihai onay değil: belge onay bekler, Konsolide Stok Raporu'na ve SAP kayıtlarına dokunulmaz
                            var stokAnahtarlari = new HashSet<string>(StokSatirlari().Select(x => x.Anahtar)); string tarih = Gun(simdi.Date);
                            foreach (var s in b.Satirlar)
                            {
                                decimal top = SatirToplam(s); s.Durum = SOnayli; s.Gecmis.Add(new Iz { Zaman = simdi, Kisi = kisi, Islem = "Onaylandı" });
                                string sayan = string.Join(", ", s.Sayimlar.Where(x => x.Tur == s.Tur).Select(x => x.Sayan).Distinct());
                                // Konsolide Stok Raporu'na geri bildirim: yalnız stok listesinde karşılığı olan satır (geçici kart ve listede olmayan ürün-lot-depo için stok kartı açılması gerekir)
                                if (stokAnahtarlari.Contains(s.Anahtar)) StokSayimKayit.OnayliYaz(s.Anahtar, top, tarih, b.No, sayan, kisi, $"Stok Sayım Raporu · {b.No}");
                                decimal fark = top - s.SistemMiktar; string yer = s.DepoKod + " · " + s.Depo;
                                if (s.GeciciKart) b.SapIslemleri.Add(new SapIslem { Tur = "Stok Kartı Açılışı", Anahtar = s.Anahtar, Kod = s.Kod, Ad = s.Ad, Birim = s.Birim, Miktar = top, Tutar = 0, Kaynak = "", Hedef = yer, Durum = "Kart Tanımı Bekliyor" });
                                else if (fark != 0) b.SapIslemleri.Add(new SapIslem { Tur = fark > 0 ? "Stok Düzeltmesi · Giriş" : "Stok Düzeltmesi · Çıkış", Anahtar = s.Anahtar, Kod = s.Kod, Ad = s.Ad, Birim = s.Birim, Miktar = Math.Abs(fark), Tutar = Math.Abs(fark) * s.Maliyet, Kaynak = "", Hedef = yer, Durum = "SAP Bağlantısı Yok · Kayıt Bekliyor" });
                                foreach (var a in s.Sayimlar.Where(x => x.Tur == s.Tur && x.AlanDurum == AFarkli && x.DepoKod != s.DepoKod))
                                    b.SapIslemleri.Add(new SapIslem { Tur = "Depo Transferi", Anahtar = s.Anahtar, Kod = s.Kod, Ad = s.Ad, Birim = s.Birim, Miktar = a.Toplam, Tutar = a.Toplam * s.Maliyet, Kaynak = yer, Hedef = a.DepoKod + " · " + a.Depo, Durum = "SAP Bağlantısı Yok · Kayıt Bekliyor" });
                            }
                            b.Durum = BOnayli; b.Onaylayan = kisi; b.Kapanis = simdi; b.Gecmis.Add(new Iz { Zaman = simdi, Kisi = kisi, Islem = $"Üç onay tamamlandı · sayım kesinleşti · {b.Satirlar.Count} satır Konsolide Stok Raporu'na işlendi" }); break;
                        }
                    default: return (null, "İşlem tanınmadı.");
                }
                Yaz(); return (b, null);
            }
        }

        /// <summary>Bir stok kodunun ambalaj tanımlarını KÜME olarak kaydeder (tip · net KG · dara). Net KG tahmin edilmez; yetkili girer.</summary>
        public static string AmbalajKaydet(AmbalajIstek g, string kisi)
        {
            string kod = Kirp(g?.Kod, 40); if (kod == "") return "Stok kodu boş."; var l = new List<AmbalajTanim>(); var gorulen = new HashSet<string>();
            foreach (var t in g.Tanimlar ?? new List<AmbalajTanim>())
            {
                if (t == null) continue; string tip = Kirp(t.Tip, 30); if (tip == "") return "Ambalaj tipi boş."; if (!gorulen.Add(tip)) return $"{tip} iki kez girildi.";
                if (t.NetKg <= 0 || t.NetKg > 100_000) return $"{tip}: net KG 0'dan büyük olmalı."; if (t.DaraKg.HasValue && (t.DaraKg < 0 || t.DaraKg > 10_000)) return $"{tip}: dara 0 ya da daha büyük olmalı.";
                l.Add(new AmbalajTanim { Kod = kod, Tip = tip, NetKg = Math.Round(t.NetKg, 3), DaraKg = t.DaraKg.HasValue ? Math.Round(t.DaraKg.Value, 3) : (decimal?)null, Giren = kisi, Zaman = DateTime.Now });
            }
            lock (Kilit) { var d = Yukle(); d.Ambalajlar.RemoveAll(x => string.Equals(x.Kod, kod, StringComparison.OrdinalIgnoreCase)); d.Ambalajlar.AddRange(l); Yaz(); }
            return null;
        }
    }
}
