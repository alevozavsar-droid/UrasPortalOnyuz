// ============================================================
// OTOMATİK FATURA GİRİŞİ (7 Ara 2026) — kullanıcı: "fatura girişi yaparken bir standart olmalı: marka, model, kırılım, ölçü birimi …
// bana bir ekran oluştur, otomatik fatura girim ekranı. LİPTON EARLY GREY ÇAY 1000 GR bunu örnek olarak girelim."
//
// STANDART: her fatura kalemi şu alanlara ayrılır ve ürün adı bu alanlardan ÜRETİLİR (elle yazılmaz):
//   Marka · Model / Çeşit · Ürün · Ölçü + Ölçü Birimi · Kırılım (Ana Grup › Alt Grup)
//   Standart Ürün Adı  = Marka + Model / Çeşit + Ürün + Ölçü + Ölçü Birimi   (her kelime büyük harfle başlar)   → "Lipton Earl Grey Çay 1000 Gr"
//   Standart Ürün Kodu = aynı parçaların harf / rakam özeti, ölçü temel birime çevrilir (1 Kg = 1000 Gr)        → "LIPTON-EARLGREY-CAY-1000GR"
// Fatura kalem metni ekranda (wwwroot/js/fatura-giris.js, coz()) sözlükle ayrıştırılır; sunucu alanları yeniden denetler, adı ve kodu KENDİSİ kurar.
// Aynı kod = aynı Standart Ürün Kartı: "LIPTON EARL GREY 1 KG ÇAY" da aynı karta düşer (yinelenen kart açılmaz).
// Sözlük = koddaki başlangıç listesi (Tohum…) + kullanıcının eklediği kayıtlar; faturada ilk kez geçen marka / ürün / çeşit sözlüğe kendiliğinden eklenir.
// Saklama: App_Data/fatura-giris.json (PersonelMaliyetKalici.Dizin altında; PM_KALICI_DIZIN ile değiştirilebilir). Başka ekrana (stok, muhasebe, cari) kayıt YAZMAZ.
// ============================================================
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;

namespace WebApplication3.Data
{
    public static partial class FaturaGirisKayit
    {
        static readonly CultureInfo Tr = new CultureInfo("tr-TR");

        public class Sozcuk
        {
            /// <summary>marka | urun | cesit</summary>
            public string Tur { get; set; }
            public string Ad { get; set; }
            /// <summary>Faturalarda geçen öbür yazımlar (ör. "EARLY GREY"); hepsi Ad'a çevrilir.</summary>
            public List<string> Esler { get; set; } = new List<string>();
            /// <summary>Yalnız ürün: kırılım.</summary>
            public string AnaGrup { get; set; }
            public string AltGrup { get; set; }
            public bool Kullanici { get; set; }
            public string Giren { get; set; }
            public DateTime? Zaman { get; set; }
        }

        public class Birim
        {
            public string Ad { get; set; }
            public string[] Esler { get; set; }
            /// <summary>agirlik | hacim | uzunluk | "" (çevrilmez)</summary>
            public string Boyut { get; set; }
            public string Temel { get; set; }
            public decimal Carpan { get; set; }
            /// <summary>true: ürünün içeriğini ölçer (Gr, Lt …); false: sayım birimi (Adet, Koli …).</summary>
            public bool Olcu { get; set; }
        }

        public class Kart
        {
            public string Kod { get; set; }
            public string Ad { get; set; }
            public string Marka { get; set; }
            public string Model { get; set; }
            public string Urun { get; set; }
            public decimal? Olcu { get; set; }
            public string OlcuBirim { get; set; }
            public string AnaGrup { get; set; }
            public string AltGrup { get; set; }
            public string Giren { get; set; }
            public DateTime Zaman { get; set; }
        }

        public class Satir
        {
            public string HamMetin { get; set; }
            public string KartKod { get; set; }
            public string StandartAd { get; set; }
            public string Marka { get; set; }
            public string Model { get; set; }
            public string Urun { get; set; }
            public decimal? Olcu { get; set; }
            public string OlcuBirim { get; set; }
            public string AnaGrup { get; set; }
            public string AltGrup { get; set; }
            public decimal Miktar { get; set; }
            public string Birim { get; set; }
            public decimal BirimFiyat { get; set; }
            public decimal Kdv { get; set; }
            public decimal Tutar { get; set; }
            public decimal KdvTutar { get; set; }
            // ---- sirketler arasi faturalandirma (Data/FaturaGirisSirketlerArasi.cs)
            public bool SaFatura { get; set; }
            public string SaSirket { get; set; }
            public string SaTur { get; set; }
            public decimal? SaMiktar { get; set; }
            public decimal? SaMarj { get; set; }
            public bool SaMarjElle { get; set; }
            public string SaMarjKaynak { get; set; }
            public decimal? SaKdv { get; set; }
            public string SaTarih { get; set; }
            public string SaTeslim { get; set; }
            public decimal SaSatisFiyat { get; set; }
            public decimal SaTutar { get; set; }
        }

        public class Fatura
        {
            public int Id { get; set; }
            public string Sirket { get; set; }
            public string Tedarikci { get; set; }
            public string FaturaNo { get; set; }
            public string Tarih { get; set; }
            public string ParaBirimi { get; set; }
            public List<Satir> Satirlar { get; set; } = new List<Satir>();
            public decimal AraToplam { get; set; }
            public decimal KdvToplam { get; set; }
            public decimal GenelToplam { get; set; }
            public string Giren { get; set; }
            public DateTime Zaman { get; set; }
        }

        public class SilIstek { public int Id { get; set; } public string Kod { get; set; } public string Tur { get; set; } public string Ad { get; set; } }

        class Depo_
        {
            public List<Sozcuk> Sozluk { get; set; } = new List<Sozcuk>();
            public List<Kart> Kartlar { get; set; } = new List<Kart>();
            public List<Fatura> Faturalar { get; set; } = new List<Fatura>();
            public List<Marj> Marjlar { get; set; } = new List<Marj>();
            public SaAyar Ayar { get; set; } = new SaAyar();
            public List<SaIslem> Islemler { get; set; } = new List<SaIslem>();
            public int SaSayac { get; set; }
        }

        // ---------- sabit listeler ----------
        public static readonly string[] ParaBirimleri = { "₺", "$", "€" };
        public static readonly decimal[] KdvOranlari = { 0m, 1m, 10m, 20m };
        public const string Markasiz = "Markasız";

        static Birim B(string ad, string boyut, string temel, decimal carpan, bool olcu, params string[] esler) => new Birim { Ad = ad, Boyut = boyut, Temel = temel, Carpan = carpan, Olcu = olcu, Esler = esler };
        public static readonly Birim[] Birimler =
        {
            B("Gr", "agirlik", "Gr", 1m, true, "GR", "G", "GRAM", "GRM"),
            B("Kg", "agirlik", "Gr", 1000m, true, "KG", "KILO", "KILOGRAM", "KGR"),
            B("Ton", "agirlik", "Gr", 1_000_000m, true, "TON"),
            B("Ml", "hacim", "Ml", 1m, true, "ML", "MILILITRE"),
            B("Cl", "hacim", "Ml", 10m, true, "CL"),
            B("Lt", "hacim", "Ml", 1000m, true, "LT", "L", "LITRE", "LTR"),
            B("Mm", "uzunluk", "Mm", 1m, true, "MM"),
            B("Cm", "uzunluk", "Mm", 10m, true, "CM"),
            B("Mt", "uzunluk", "Mm", 1000m, true, "MT", "M", "METRE", "MTR"),
            B("M2", "", "M2", 1m, true, "M2", "METREKARE"),
            B("M3", "", "M3", 1m, true, "M3", "METREKUP"),
            B("Adet", "", "Adet", 1m, false, "ADET", "AD", "ADT"),
            B("Paket", "", "Paket", 1m, false, "PAKET", "PK", "PKT"),
            B("Kutu", "", "Kutu", 1m, false, "KUTU", "KT"),
            B("Koli", "", "Koli", 1m, false, "KOLI", "KL"),
            B("Rulo", "", "Rulo", 1m, false, "RULO"),
            B("Şişe", "", "Şişe", 1m, false, "SISE"),
            B("Top", "", "Top", 1m, false, "TOP"),
            B("Çift", "", "Çift", 1m, false, "CIFT"),
            B("Takım", "", "Takım", 1m, false, "TAKIM", "TK"),
        };

        static Sozcuk S(string tur, string ad, string anaGrup, string altGrup, params string[] esler) => new Sozcuk { Tur = tur, Ad = ad, AnaGrup = anaGrup, AltGrup = altGrup, Esler = esler.ToList() };
        /// <summary>Başlangıç sözlüğü — ekranın ilk günden çalışması için seçilmiş küçük liste; kullanıcı Standart Sözlük sekmesinden genişletir.</summary>
        static readonly Sozcuk[] Tohum =
        {
            S("marka", "Lipton", null, null), S("marka", "Çaykur", null, null), S("marka", "Doğuş", null, null), S("marka", "Nescafe", null, null, "NESCAFÉ"), S("marka", "Jacobs", null, null),
            S("marka", "Erikli", null, null), S("marka", "Selpak", null, null), S("marka", "Solo", null, null),
            S("urun", "Çay", "Mutfak Ve İkram", "Sıcak İçecek"), S("urun", "Kahve", "Mutfak Ve İkram", "Sıcak İçecek"), S("urun", "Şeker", "Mutfak Ve İkram", "Gıda"),
            S("urun", "Su", "Mutfak Ve İkram", "Soğuk İçecek", "ICME SUYU"), S("urun", "Süt", "Mutfak Ve İkram", "Gıda"),
            S("urun", "Peçete", "Temizlik Ve Hijyen", "Kağıt Ürünleri"), S("urun", "Kağıt Havlu", "Temizlik Ve Hijyen", "Kağıt Ürünleri", "KAGIT HAVLU", "HAVLU KAGIT"),
            S("urun", "Tuvalet Kağıdı", "Temizlik Ve Hijyen", "Kağıt Ürünleri", "TUVALET KAGIDI"), S("urun", "Sıvı Sabun", "Temizlik Ve Hijyen", "Temizlik Malzemesi"),
            S("urun", "Bulaşık Deterjanı", "Temizlik Ve Hijyen", "Temizlik Malzemesi"), S("urun", "Çamaşır Suyu", "Temizlik Ve Hijyen", "Temizlik Malzemesi"),
            S("urun", "A4 Kağıt", "Kırtasiye Ve Ofis", "Kağıt", "A4 FOTOKOPI KAGIDI", "FOTOKOPI KAGIDI"), S("urun", "Toner", "Kırtasiye Ve Ofis", "Sarf Malzeme"), S("urun", "Kalem", "Kırtasiye Ve Ofis", "Yazı Gereçleri"),
            S("cesit", "Earl Grey", null, null, "EARLY GREY", "EARLGREY", "EARL GRAY", "EARLY GRAY"), S("cesit", "Tomurcuk", null, null), S("cesit", "Filtre", null, null),
            S("cesit", "Demlik Poşet", null, null, "DEMLIK POSET"), S("cesit", "Bardak Poşet", null, null, "BARDAK POSET"),
        };

        static readonly object Kilit = new object();
        static Depo_ _d;
        static readonly JsonSerializerOptions Secenek = new JsonSerializerOptions { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping, PropertyNameCaseInsensitive = true, WriteIndented = true };
        static string Dosya => string.IsNullOrEmpty(PersonelMaliyetKalici.Dizin) ? null : Path.Combine(PersonelMaliyetKalici.Dizin, "App_Data", "fatura-giris.json");

        static Depo_ Yukle()
        {
            if (_d != null) return _d;
            _d = new Depo_();
            try { var f = Dosya; if (f != null && File.Exists(f)) _d = JsonSerializer.Deserialize<Depo_>(File.ReadAllText(f), Secenek) ?? new Depo_(); }
            catch (Exception ex) { Console.WriteLine($"[Kalıcı] Fatura giriş kayıtları okunamadı: {ex.Message}"); }
            _d.Sozluk ??= new List<Sozcuk>(); _d.Kartlar ??= new List<Kart>(); _d.Faturalar ??= new List<Fatura>(); _d.Marjlar ??= new List<Marj>(); _d.Ayar ??= new SaAyar(); _d.Islemler ??= new List<SaIslem>();
            return _d;
        }

        static void Yaz()
        {
            var f = Dosya; if (f == null) return;
            try { Directory.CreateDirectory(Path.GetDirectoryName(f)); File.WriteAllText(f, JsonSerializer.Serialize(_d, Secenek)); }
            catch (Exception ex) { Console.WriteLine($"[Kalıcı] Fatura giriş kayıtları yazılamadı: {ex.Message}"); }
        }

        // ---------- metin yardımcıları ----------
        static string Kirp(string s, int uzunluk) { s = string.Join(" ", (s ?? "").Split((char[])null, StringSplitOptions.RemoveEmptyEntries)); return s.Length > uzunluk ? s.Substring(0, uzunluk) : s; }

        /// <summary>Karşılaştırma anahtarı: büyük harf, Türkçe harfler sadeleşir (İ I ı i → I, Ş → S …), yalnız harf / rakam / tek boşluk. "LİPTON" = "LIPTON" = "lipton".</summary>
        public static string Sade(string s)
        {
            var sb = new StringBuilder();
            foreach (char c0 in s ?? "")
            {
                char c = c0;
                switch (c) { case 'İ': case 'ı': case 'i': case 'I': c = 'I'; break; case 'ş': case 'Ş': c = 'S'; break; case 'ç': case 'Ç': c = 'C'; break; case 'ğ': case 'Ğ': c = 'G'; break; case 'ü': case 'Ü': c = 'U'; break; case 'ö': case 'Ö': c = 'O'; break; case 'é': case 'É': c = 'E'; break; case 'â': case 'Â': c = 'A'; break; default: c = char.ToUpperInvariant(c); break; }
                if (char.IsLetterOrDigit(c)) sb.Append(c); else if (sb.Length > 0 && sb[sb.Length - 1] != ' ') sb.Append(' ');
            }
            return sb.ToString().Trim();
        }

        /// <summary>Her kelime büyük harfle başlar (Türkçe kurallarıyla): "EARL GREY" → "Earl Grey".</summary>
        public static string Baslik(string s)
        {
            var p = (s ?? "").Split(' ', StringSplitOptions.RemoveEmptyEntries).Select(k => k.Length == 0 ? k : k.Substring(0, 1).ToUpper(Tr) + k.Substring(1).ToLower(Tr));
            return string.Join(" ", p);
        }

        static string Sayi(decimal d) => d.ToString("0.###", Tr);

        static List<Sozcuk> TumSozluk(Depo_ d)
        {
            var l = Tohum.ToList();
            foreach (var k in d.Sozluk) { l.RemoveAll(x => x.Tur == k.Tur && Sade(x.Ad) == Sade(k.Ad)); l.Add(k); }   // kullanıcı kaydı aynı addaki başlangıç kaydının yerine geçer
            return l;
        }

        /// <summary>Sözlükte adı ya da eş yazımı tutan kayıt varsa onun standart adı; yoksa yazılanın başlık biçimi.</summary>
        static string Standart(List<Sozcuk> sozluk, string tur, string yazilan, out Sozcuk kayit)
        {
            string k = Sade(yazilan);
            kayit = sozluk.FirstOrDefault(x => x.Tur == tur && (Sade(x.Ad) == k || (x.Esler ?? new List<string>()).Any(e => Sade(e) == k)));
            return kayit != null ? kayit.Ad : Baslik(yazilan);
        }

        public static Birim BirimBul(string ad) { string k = Sade(ad); return k == "" ? null : Birimler.FirstOrDefault(b => Sade(b.Ad) == k || b.Esler.Contains(k)); }

        /// <summary>Standart ürün adı ve kodu (alanlar standartlaştırılmış olmalı).</summary>
        public static (string Ad, string Kod) AdKod(string marka, string model, string urun, decimal? olcu, Birim birim)
        {
            var ad = new List<string>(); var kod = new List<string>();
            if (!string.IsNullOrEmpty(marka) && marka != Markasiz) ad.Add(marka);
            kod.Add(string.IsNullOrEmpty(marka) ? "" : Sade(marka).Replace(" ", ""));
            if (!string.IsNullOrEmpty(model)) { ad.Add(model); kod.Add(Sade(model).Replace(" ", "")); }
            ad.Add(urun); kod.Add(Sade(urun).Replace(" ", ""));
            if (olcu.HasValue && birim != null)
            {
                ad.Add(Sayi(olcu.Value) + " " + birim.Ad);
                kod.Add((olcu.Value * birim.Carpan).ToString("0.###", CultureInfo.InvariantCulture).Replace(".", "_") + Sade(birim.Temel).Replace(" ", ""));
            }
            return (string.Join(" ", ad), string.Join("-", kod.Where(x => x != "")));
        }

        // ---------- okuma ----------
        public static object Paket(string kullanici)
        {
            lock (Kilit)
            {
                var d = Yukle(); var sozluk = TumSozluk(d);
                SaBekleyenleriCalistir(d);
                var kalemler = d.Faturalar.SelectMany(f => f.Satirlar.Select(s => new { f, s })).ToList();
                return new
                {
                    kullanici,
                    sirketler = CekAkibetOrnek.GrupSirketleri,
                    tedarikciler = TedarikciAdlari(),
                    paraBirimleri = ParaBirimleri,
                    kdvOranlari = KdvOranlari,
                    markasiz = Markasiz,
                    birimler = Birimler,
                    sozluk = sozluk.OrderBy(x => x.Tur).ThenBy(x => x.Ad, StringComparer.Create(Tr, false)),
                    kartlar = d.Kartlar.OrderBy(k => k.Ad, StringComparer.Create(Tr, false)).Select(k =>
                    {
                        var son = kalemler.Where(x => x.s.KartKod == k.Kod).OrderByDescending(x => x.f.Tarih).ThenByDescending(x => x.f.Id).ToList();
                        return new { k.Kod, k.Ad, k.Marka, k.Model, k.Urun, k.Olcu, k.OlcuBirim, k.AnaGrup, k.AltGrup, k.Giren, k.Zaman, faturaAdet = son.Select(x => x.f.Id).Distinct().Count(),
                            sonFiyat = son.Count > 0 ? son[0].s.BirimFiyat : (decimal?)null, sonPara = son.Count > 0 ? son[0].f.ParaBirimi : null, sonBirim = son.Count > 0 ? son[0].s.Birim : null,
                            sonKdv = son.Count > 0 ? son[0].s.Kdv : (decimal?)null, sonTarih = son.Count > 0 ? son[0].f.Tarih : null, sonTedarikci = son.Count > 0 ? son[0].f.Tedarikci : null };
                    }),
                    faturalar = d.Faturalar.OrderByDescending(f => f.Tarih).ThenByDescending(f => f.Id),
                    saTurleri = SaTurleri, saTeslimler = SaTeslimler, saDurumlar = SaDurumlar, marjDuzeyleri = MarjDuzeyleri,
                    hesapAlanlari = HesapAlanlari.Select(x => new { alan = char.ToLowerInvariant(x.Alan[0]) + x.Alan.Substring(1), ad = x.Ad }),
                    marjlar = d.Marjlar.OrderBy(m => Array.IndexOf(MarjDuzeyleri, m.Duzey)).ThenBy(m => m.Anahtar, StringComparer.Create(Tr, false)),
                    ayar = d.Ayar,
                    islemler = d.Islemler.OrderByDescending(i => i.Id)
                };
            }
        }

        static string[] TedarikciAdlari()
        {
            try { return CariKartOrnek.Kartlar.Where(k => k.KartTipi == "Tedarikçi").Select(k => string.IsNullOrWhiteSpace(k.KisaltmaliUnvan) ? k.KisaAd : k.KisaltmaliUnvan).Where(a => !string.IsNullOrWhiteSpace(a)).Distinct().OrderBy(a => a, StringComparer.Create(Tr, false)).ToArray(); }
            catch { return new string[0]; }
        }

        // ---------- fatura ----------
        /// <summary>Faturayı standart denetiminden geçirip kaydeder; yeni marka / ürün / çeşit sözlüğe, yeni ürün Standart Ürün Kartları'na eklenir.</summary>
        public static string FaturaKaydet(Fatura g, string kisi, out string mesaj)
        {
            mesaj = null;
            if (g == null) return "Fatura okunamadı.";
            string sirket = Kirp(g.Sirket, 80), tedarikci = Kirp(g.Tedarikci, 120), no = Kirp(g.FaturaNo, 40).ToUpper(Tr), para = Kirp(g.ParaBirimi, 3);
            if (!CekAkibetOrnek.GrupSirketleri.Contains(sirket)) return "Şirket seçilmeli.";
            if (tedarikci == "") return "Tedarikçi girilmeli.";
            if (no == "") return "Fatura no girilmeli.";
            if (!DateTime.TryParseExact((g.Tarih ?? "").Trim(), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var tarih)) return "Fatura tarihi geçersiz.";
            if (tarih > DateTime.Today.AddDays(1)) return "Fatura tarihi ileri bir gün olamaz.";
            if (!ParaBirimleri.Contains(para)) return "Para birimi seçilmeli.";
            var gelen = (g.Satirlar ?? new List<Satir>()).Where(s => s != null).ToList();
            if (gelen.Count == 0) return "En az bir fatura kalemi girilmeli.";
            if (gelen.Count > 300) return "Bir faturada en çok 300 kalem girilebilir.";

            lock (Kilit)
            {
                var d = Yukle(); var sozluk = TumSozluk(d);
                if (g.Id > 0) { string ah = SaAktifIslemHata(d, g.Id); if (ah != null) return ah; }
                if (d.Faturalar.Any(f => f.Id != g.Id && f.Sirket == sirket && Sade(f.Tedarikci) == Sade(tedarikci) && f.FaturaNo == no)) return $"{no} numaralı fatura bu şirket ve tedarikçi için zaten girilmiş.";
                var satirlar = new List<Satir>(); var yeniSozcuk = new List<Sozcuk>(); var yeniKart = new List<Kart>();
                for (int i = 0; i < gelen.Count; i++)
                {
                    var s = gelen[i]; string yer = $"{i + 1}. kalem: ";
                    string urunYazi = Kirp(s.Urun, 60), markaYazi = Kirp(s.Marka, 60), modelYazi = Kirp(s.Model, 60), anaGrup = Baslik(Kirp(s.AnaGrup, 50)), altGrup = Baslik(Kirp(s.AltGrup, 50));
                    if (markaYazi == "") return yer + "marka girilmeli (markası olmayan ürün için \"" + Markasiz + "\" seçilir).";
                    if (urunYazi == "") return yer + "ürün girilmeli.";
                    if (anaGrup == "" || altGrup == "") return yer + "kırılım (ana grup ve alt grup) seçilmeli.";
                    Birim olcuBirim = null;
                    if (s.Olcu.HasValue || !string.IsNullOrWhiteSpace(s.OlcuBirim))
                    {
                        if (!s.Olcu.HasValue || s.Olcu <= 0 || s.Olcu > 1_000_000_000m) return yer + "ölçü 0'dan büyük bir sayı olmalı.";
                        olcuBirim = BirimBul(s.OlcuBirim); if (olcuBirim == null) return yer + "ölçü birimi tanınmadı.";
                    }
                    var birim = BirimBul(s.Birim); if (birim == null) return yer + "fatura birimi seçilmeli.";
                    if (s.Miktar <= 0 || s.Miktar > 1_000_000_000m) return yer + "miktar 0'dan büyük olmalı.";
                    if (s.BirimFiyat < 0 || s.BirimFiyat > 100_000_000_000m) return yer + "birim fiyat 0 ya da daha büyük olmalı.";
                    if (!KdvOranlari.Contains(s.Kdv)) return yer + "KDV oranı tanınmadı.";

                    // kırılım da standartlaşır: yazım farkı ("Mutfak Ve Ikram") sözlükteki / kartlardaki ada çevrilir
                    var grupAdlari = sozluk.Where(x => x.Tur == "urun").SelectMany(x => new[] { x.AnaGrup, x.AltGrup }).Concat(d.Kartlar.Concat(yeniKart).SelectMany(k => new[] { k.AnaGrup, k.AltGrup })).Where(x => !string.IsNullOrEmpty(x)).ToList();
                    anaGrup = grupAdlari.FirstOrDefault(x => Sade(x) == Sade(anaGrup)) ?? anaGrup; altGrup = grupAdlari.FirstOrDefault(x => Sade(x) == Sade(altGrup)) ?? altGrup;
                    string marka = Sade(markaYazi) == Sade(Markasiz) ? Markasiz : Standart(sozluk, "marka", markaYazi, out var mk);
                    string urun = Standart(sozluk, "urun", urunYazi, out var uk);
                    string model = modelYazi == "" ? "" : Standart(sozluk, "cesit", modelYazi, out var ck);
                    if (marka != Markasiz && !sozluk.Any(x => x.Tur == "marka" && x.Ad == marka)) { var y = new Sozcuk { Tur = "marka", Ad = marka, Kullanici = true, Giren = kisi, Zaman = DateTime.Now }; sozluk.Add(y); yeniSozcuk.Add(y); }
                    if (!sozluk.Any(x => x.Tur == "urun" && x.Ad == urun)) { var y = new Sozcuk { Tur = "urun", Ad = urun, AnaGrup = anaGrup, AltGrup = altGrup, Kullanici = true, Giren = kisi, Zaman = DateTime.Now }; sozluk.Add(y); yeniSozcuk.Add(y); }
                    if (model != "" && !sozluk.Any(x => x.Tur == "cesit" && x.Ad == model)) { var y = new Sozcuk { Tur = "cesit", Ad = model, Kullanici = true, Giren = kisi, Zaman = DateTime.Now }; sozluk.Add(y); yeniSozcuk.Add(y); }

                    decimal? olcu = s.Olcu.HasValue ? Math.Round(s.Olcu.Value, 3) : (decimal?)null;
                    var (ad, kod) = AdKod(marka, model, urun, olcu, olcuBirim);
                    var kart = d.Kartlar.Concat(yeniKart).FirstOrDefault(k => k.Kod == kod);
                    if (kart == null) yeniKart.Add(kart = new Kart { Kod = kod, Ad = ad, Marka = marka, Model = model, Urun = urun, Olcu = olcu, OlcuBirim = olcuBirim?.Ad, AnaGrup = anaGrup, AltGrup = altGrup, Giren = kisi, Zaman = DateTime.Now });
                    decimal tutar = Math.Round(s.Miktar * s.BirimFiyat, 2, MidpointRounding.AwayFromZero);
                    satirlar.Add(new Satir
                    {
                        HamMetin = Kirp(s.HamMetin, 200), KartKod = kart.Kod, StandartAd = kart.Ad, Marka = kart.Marka, Model = kart.Model, Urun = kart.Urun, Olcu = kart.Olcu, OlcuBirim = kart.OlcuBirim, AnaGrup = kart.AnaGrup, AltGrup = kart.AltGrup,
                        Miktar = Math.Round(s.Miktar, 3), Birim = birim.Ad, BirimFiyat = Math.Round(s.BirimFiyat, 4), Kdv = s.Kdv, Tutar = tutar, KdvTutar = Math.Round(tutar * s.Kdv / 100m, 2, MidpointRounding.AwayFromZero)
                    });
                    string sh = SaSatirHazirla(d, satirlar[satirlar.Count - 1], s, sirket, tedarikci, tarih, kisi, yer); if (sh != null) return sh;
                }

                Fatura f;
                if (g.Id > 0) { f = d.Faturalar.FirstOrDefault(x => x.Id == g.Id); if (f == null) return "Fatura bulunamadı."; }
                else { f = new Fatura { Id = d.Faturalar.Count == 0 ? 1 : d.Faturalar.Max(x => x.Id) + 1 }; d.Faturalar.Add(f); }
                f.Sirket = sirket; f.Tedarikci = tedarikci; f.FaturaNo = no; f.Tarih = tarih.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture); f.ParaBirimi = para; f.Satirlar = satirlar;
                f.AraToplam = satirlar.Sum(x => x.Tutar); f.KdvToplam = satirlar.Sum(x => x.KdvTutar); f.GenelToplam = f.AraToplam + f.KdvToplam; f.Giren = kisi; f.Zaman = DateTime.Now;
                d.Sozluk.AddRange(yeniSozcuk); d.Kartlar.AddRange(yeniKart);
                int saAdet = SaFaturaKaydedildi(d, f, kisi);
                Yaz();
                mesaj = $"{no} kaydedildi: {satirlar.Count} kalem" + (yeniKart.Count > 0 ? $", {yeniKart.Count} yeni standart ürün kartı" : "") + (yeniSozcuk.Count > 0 ? $", sözlüğe {yeniSozcuk.Count} yeni kayıt" : "") + "." + (saAdet > 0 ? $" {saAdet} şirketler arası işlem açıldı ({(d.Ayar.OnayGerekli ? DOnay : "onaysız çalıştı")})." : "");
                return null;
            }
        }

        public static string FaturaSil(SilIstek g)
        {
            lock (Kilit)
            {
                var d = Yukle(); var f = d.Faturalar.FirstOrDefault(x => x.Id == (g?.Id ?? 0)); if (f == null) return "Fatura bulunamadı.";
                string ah = SaAktifIslemHata(d, f.Id); if (ah != null) return ah;
                AlisTersle(d, f.Id, "Sistem", "Fatura silindi");
                d.Faturalar.Remove(f); Yaz(); return null;
            }
        }

        /// <summary>Hiçbir faturada geçmeyen standart ürün kartını siler.</summary>
        public static string KartSil(SilIstek g)
        {
            lock (Kilit)
            {
                var d = Yukle(); var k = d.Kartlar.FirstOrDefault(x => x.Kod == g?.Kod); if (k == null) return "Kart bulunamadı.";
                if (d.Faturalar.Any(f => f.Satirlar.Any(s => s.KartKod == k.Kod))) return "Bu kart girilmiş bir faturada kullanılıyor; önce fatura silinmeli.";
                d.Kartlar.Remove(k); Yaz(); return null;
            }
        }

        // ---------- sözlük ----------
        public static string SozlukKaydet(Sozcuk g, string kisi)
        {
            if (g == null) return "Kayıt okunamadı.";
            string tur = g.Tur; if (tur != "marka" && tur != "urun" && tur != "cesit") return "Sözlük türü tanınmadı.";
            string ad = Baslik(Kirp(g.Ad, 60)); if (ad == "") return "Ad girilmeli.";
            if (tur == "marka" && Sade(ad) == Sade(Markasiz)) return "\"" + Markasiz + "\" hazır seçenektir, sözlüğe eklenmez.";
            string anaGrup = Baslik(Kirp(g.AnaGrup, 50)), altGrup = Baslik(Kirp(g.AltGrup, 50));
            if (tur == "urun" && (anaGrup == "" || altGrup == "")) return "Ürün için ana grup ve alt grup girilmeli.";
            var esler = (g.Esler ?? new List<string>()).Select(e => Sade(Kirp(e, 60))).Where(e => e != "" && e != Sade(ad)).Distinct().Take(30).ToList();
            lock (Kilit)
            {
                var d = Yukle(); var sozluk = TumSozluk(d);
                foreach (var e in esler.Prepend(Sade(ad)))
                {
                    var cakisan = sozluk.FirstOrDefault(x => x.Tur == tur && Sade(x.Ad) != Sade(ad) && (Sade(x.Ad) == e || (x.Esler ?? new List<string>()).Any(y => Sade(y) == e)));
                    if (cakisan != null) return $"\"{e}\" yazımı sözlükte \"{cakisan.Ad}\" kaydına bağlı.";
                }
                d.Sozluk.RemoveAll(x => x.Tur == tur && Sade(x.Ad) == Sade(ad));
                d.Sozluk.Add(new Sozcuk { Tur = tur, Ad = ad, Esler = esler, AnaGrup = tur == "urun" ? anaGrup : null, AltGrup = tur == "urun" ? altGrup : null, Kullanici = true, Giren = kisi, Zaman = DateTime.Now });
                Yaz(); return null;
            }
        }

        /// <summary>Kullanıcının eklediği / değiştirdiği sözlük kaydını siler (başlangıç kaydı varsa ona döner).</summary>
        public static string SozlukSil(SilIstek g)
        {
            lock (Kilit)
            {
                var d = Yukle(); int n = d.Sozluk.RemoveAll(x => x.Tur == g?.Tur && Sade(x.Ad) == Sade(g?.Ad));
                if (n == 0) return "Başlangıç sözlüğündeki kayıt silinemez.";
                Yaz(); return null;
            }
        }
    }
}
