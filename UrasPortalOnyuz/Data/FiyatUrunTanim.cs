using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace WebApplication3.Data
{
    /// <summary>
    /// MÜŞTERİ FİYAT VE KÂR ORANLARI — ORTAK ÜRÜN TANIMI ve AMBALAJ MALİYETLERİ (8 Ara 2026).
    /// Kullanıcı: "Aynı ürün, farklı ambalajlarda satıldığı için farklı stok kodlarına sahip olabilmektedir … Mevcut SAP stok kodları korunmalıdır. Farklı ambalajlara ait stok
    ///   kartları ortak ürün tanımı altında ilişkilendirilmelidir. Bu ilişkilendirme yalnızca stok kodunun veya ürün adının metinsel benzerliğine dayanmamalıdır."
    /// ORTAK ÜRÜN TANIMI: stok kodu → ortak ürün (kimlik: ORT-0001 …) + ambalaj (ambalaj stok kartı kodu) + kap içi net kg. Bağ AÇIK KAYITTIR (yönetici girer); hiçbir yerde
    ///   kod / ad benzerliğinden otomatik bağ kurulmaz. Stok kodu değişmez; tanımı olmayan stok kartı kendi adıyla tek başına bir üründür, ambalajı "Tanımsız" görünür.
    /// AMBALAJ MALİYETLERİ: "ambalaj maliyetleri için bir sekme ekleyelim, hatta bu maliyetler net maliyetler olsun ambalaj faturalarından çekelim ambalaj stoğunun ortalama
    ///   maliyetini alırız tıkladığımızda detay görürüz" → Konsolide Stok Raporu'ndaki Ambalaj Malzemesi stok kartları ve bu kartların FATURALI giriş kayıtları (fatura no'lu
    ///   girişler; birim fiyat KDV hariç). Ortalama net maliyet = Σ (faturalı miktar × net birim fiyat) ÷ Σ faturalı miktar (ağırlıklı ortalama, grup şirketlerinin tümü).
    ///   Stok miktarı fiili stoktur (onaylı sayım varsa o). Kap kapasitesi adındaki litre değerinden (koli 25 kg); yoksa ₺ / kg hesaplanmaz.
    ///   Fiyatlamadaki Toplam Maliyet'e DOKUNULMAZ (orada ambalaj, kullanıcının 13 Kas 2026 isteğiyle son fatura fiyatı KDV dahil gelir) — bu paket yalnız bilgi verir.
    ///   Stok raporu mamul maliyetini FiyatOrnek.GercekMaliyet'ten aldığı için FiyatOrnek buradan değer OKUMAMALIDIR (Lazy döngüsü).
    /// Kalıcı dosya: App_Data/fiyat-urun-tanim.json (PM_KALICI_DIZIN'e uyar).
    /// </summary>
    public static class FiyatUrunTanim
    {
        public class OrtakUrun { public string Id { get; set; } public string Ad { get; set; } }
        public class Bag { public string StokKodu { get; set; } public string UrunId { get; set; } public string Ambalaj { get; set; } public decimal? NetKg { get; set; } public DateTime Zaman { get; set; } public string Kullanici { get; set; } }
        public class Depo_ { public int Sayac { get; set; } public List<OrtakUrun> Urunler { get; set; } public List<Bag> Baglar { get; set; } }
        public class Satir { public string StokKodu { get; set; } public string Urun { get; set; } public string Ambalaj { get; set; } public decimal? NetKg { get; set; } }
        public class Istek { public List<Satir> Satirlar { get; set; } }

        static readonly object Kilit = new object();
        static readonly CultureInfo Tr = CultureInfo.GetCultureInfo("tr-TR");
        static Depo_ _d;
        static readonly JsonSerializerOptions Secenek = new JsonSerializerOptions { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping, PropertyNameCaseInsensitive = true, WriteIndented = true };
        static string Dosya => string.IsNullOrEmpty(PersonelMaliyetKalici.Dizin) ? null : Path.Combine(PersonelMaliyetKalici.Dizin, "App_Data", "fiyat-urun-tanim.json");
        static Depo_ Yukle()
        {
            if (_d != null) return _d;
            _d = new Depo_();
            try { var f = Dosya; if (f != null && File.Exists(f)) _d = JsonSerializer.Deserialize<Depo_>(File.ReadAllText(f), Secenek) ?? new Depo_(); }
            catch (Exception ex) { Console.WriteLine($"[Kalıcı] Ortak ürün tanımları okunamadı: {ex.Message}"); }
            _d.Urunler ??= new List<OrtakUrun>(); _d.Baglar ??= new List<Bag>();
            return _d;
        }
        static void Yaz()
        {
            var f = Dosya; if (f == null) return;
            try { Directory.CreateDirectory(Path.GetDirectoryName(f)); File.WriteAllText(f, JsonSerializer.Serialize(_d, Secenek)); }
            catch (Exception ex) { Console.WriteLine($"[Kalıcı] Ortak ürün tanımları yazılamadı: {ex.Message}"); }
        }
        static string Kirp(string s, int n) { s = Regex.Replace((s ?? "").Trim(), @"\s+", " "); return s.Length > n ? s.Substring(0, n) : s; }
        static bool Ayni(string a, string b) => string.Compare(a ?? "", b ?? "", Tr, CompareOptions.IgnoreCase) == 0;

        /// <summary>Ekrana giden tanımlar: ortak ürünler ve stok kodu bağları.</summary>
        public static object Paket()
        {
            lock (Kilit)
            {
                var d = Yukle();
                return new
                {
                    urunler = d.Urunler.OrderBy(x => x.Ad, StringComparer.Create(Tr, true)).Select(x => new { id = x.Id, ad = x.Ad }).ToList(),
                    baglar = d.Baglar.Select(x => new { stokKodu = x.StokKodu, urunId = x.UrunId ?? "", ambalaj = x.Ambalaj ?? "", netKg = x.NetKg, zaman = x.Zaman.ToString("dd.MM.yyyy HH:mm"), kullanici = x.Kullanici ?? "" }).ToList()
                };
            }
        }

        /// <summary>
        /// Stok kodu tanımlarını kaydeder (yalnız Yönetici). Ürün adı yazılan satır o adlı ortak ürüne bağlanır (ad yoksa yeni ortak ürün açılır); ürün adı, ambalaj ve net kg
        /// boş bırakılan satırın tanımı silinir. Hiçbir stok kodu değişmez.
        /// </summary>
        public static string Kaydet(Istek g, string kullaniciKodu, out int degisen)
        {
            degisen = 0;
            if (!FiyatOrnek.Yonetici(kullaniciKodu)) return "Ürün tanımlarını yalnız Yönetici yetkisi değiştirebilir.";
            if (g?.Satirlar == null || g.Satirlar.Count == 0) return "Değişen tanım yok.";
            var ambalajlar = new HashSet<string>(AmbalajKartlari().Select(x => x.Kod), StringComparer.OrdinalIgnoreCase);
            var plan = new List<(string Kod, string Urun, string Ambalaj, decimal? NetKg)>();
            foreach (var s in g.Satirlar)
            {
                string kod = Kirp(s.StokKodu, 60), urun = Kirp(s.Urun, 120), amb = Kirp(s.Ambalaj, 60);
                if (kod == "") return "Stok kodu boş olamaz.";
                if (amb != "" && !ambalajlar.Contains(amb)) return $"{kod}: ambalaj stok kartı bulunamadı ({amb}).";
                if (s.NetKg.HasValue && (s.NetKg <= 0 || s.NetKg > 100000)) return $"{kod}: net kg 0'dan büyük olmalıdır.";
                if (plan.Any(x => string.Equals(x.Kod, kod, StringComparison.OrdinalIgnoreCase))) return $"{kod}: aynı stok kodu iki kez gönderildi.";
                plan.Add((kod, urun, amb, s.NetKg.HasValue ? Math.Round(s.NetKg.Value, 3) : (decimal?)null));
            }
            string kisi = OrnekVeri.KullaniciAdi(kullaniciKodu); var z = DateTime.Now; int n = 0;
            lock (Kilit)
            {
                var d = Yukle();
                foreach (var p in plan)
                {
                    var b = d.Baglar.FirstOrDefault(x => string.Equals(x.StokKodu, p.Kod, StringComparison.OrdinalIgnoreCase));
                    if (p.Urun == "" && p.Ambalaj == "" && !p.NetKg.HasValue) { if (b != null) { d.Baglar.Remove(b); n++; } continue; }
                    string urunId = "";
                    if (p.Urun != "")
                    {
                        var u = d.Urunler.FirstOrDefault(x => Ayni(x.Ad, p.Urun));
                        if (u == null) { u = new OrtakUrun { Id = $"ORT-{++d.Sayac:0000}", Ad = p.Urun }; d.Urunler.Add(u); }
                        urunId = u.Id;
                    }
                    if (b == null) { b = new Bag { StokKodu = p.Kod }; d.Baglar.Add(b); }
                    else if ((b.UrunId ?? "") == urunId && Ayni(b.Ambalaj, p.Ambalaj) && b.NetKg == p.NetKg) continue;
                    b.UrunId = urunId; b.Ambalaj = p.Ambalaj; b.NetKg = p.NetKg; b.Zaman = z; b.Kullanici = kisi; n++;
                }
                d.Urunler.RemoveAll(u => !d.Baglar.Any(b => b.UrunId == u.Id));   // hiçbir stok koduna bağlı kalmayan ortak ürün tutulmaz
                if (n > 0) Yaz();
            }
            degisen = n; return null;
        }

        // ---------- Ambalaj stok kartları ve faturalardan net ortalama maliyet ----------
        public class AmbalajKart { public string Kod; public string Ad; public string Birim; }
        /// <summary>Konsolide Stok Raporu'ndaki Ambalaj Malzemesi stok kartları (kod sırasıyla).</summary>
        public static List<AmbalajKart> AmbalajKartlari()
            => StokSayimBelge.StokSatirlari().Where(x => x.Tip == "Ambalaj Malzemesi").GroupBy(x => x.Kod, StringComparer.OrdinalIgnoreCase)
                .Select(g => new AmbalajKart { Kod = g.Key, Ad = g.First().Ad, Birim = g.First().Birim }).OrderBy(x => x.Kod, StringComparer.OrdinalIgnoreCase).ToList();

        /// <summary>9 Ara 2026 — Stok Sayım Raporu için: stok kodu → Ürün Tanımları'nda girilmiş ambalaj (stok kartı adı) ve net kg. Sayım kartında ambalaj satırı bununla hazır gelir; sayan yalnız adedi yazar.</summary>
        public static List<object> SayimAmbalajlari()
        {
            var ad = AmbalajKartlari().ToDictionary(x => x.Kod, x => x.Ad, StringComparer.OrdinalIgnoreCase);
            lock (Kilit) return Yukle().Baglar.Where(x => !string.IsNullOrEmpty(x.Ambalaj) && x.NetKg > 0).Select(x => (object)new { kod = x.StokKodu, tip = ad.TryGetValue(x.Ambalaj, out var a) ? a : x.Ambalaj, netKg = x.NetKg }).ToList();
        }

        /// <summary>Kap kapasitesi (kg): adındaki litre değeri; koli 25 kg; bulunamazsa null (₺ / kg hesaplanmaz).</summary>
        static decimal? Kapasite(string ad)
        {
            var m = Regex.Match(ad ?? "", @"(\d+(?:[.,]\d+)?)\s*L\b");
            if (m.Success) return decimal.Parse(m.Groups[1].Value.Replace(',', '.'), CultureInfo.InvariantCulture);
            return (ad ?? "").IndexOf("Koli", StringComparison.OrdinalIgnoreCase) >= 0 && (ad ?? "").IndexOf("Bant", StringComparison.OrdinalIgnoreCase) < 0 ? 25m : (decimal?)null;
        }

        /// <summary>Ambalaj Maliyetleri sekmesinin verisi: ambalaj stok kartı başına stok, faturalı girişler ve net ortalama maliyet.</summary>
        public static object AmbalajPaketi()
        {
            dynamic p = StokRaporOrnek.Paket();
            var satirlar = StokSayimBelge.StokSatirlari().Where(x => x.Tip == "Ambalaj Malzemesi").ToList();
            var depoAd = satirlar.GroupBy(x => x.Sirket + "|" + x.DepoKod).ToDictionary(g => g.Key, g => g.First().Depo);
            var tedarikci = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            foreach (dynamic s in p.satirlar) { if ((string)s.tip != "Ambalaj Malzemesi") continue; string k = (string)s.kod, t = (string)s.tedarikci ?? ""; if (t != "" && !tedarikci.ContainsKey(k)) tedarikci[k] = t; }
            var faturalar = new Dictionary<string, List<(string Tarih, string Fatura, string Belge, string Tedarikci, string Sirket, string Depo, decimal Miktar, decimal Fiyat)>>(StringComparer.OrdinalIgnoreCase);
            var kodlar = new HashSet<string>(satirlar.Select(x => x.Kod), StringComparer.OrdinalIgnoreCase);
            foreach (dynamic g in p.girisler)
            {
                string kod = (string)g.kod, fatura = (string)g.fatura ?? ""; decimal muh = (decimal)g.muhasebe;
                if (!kodlar.Contains(kod) || fatura == "" || muh <= 0) continue;   // yalnız faturalı girişler
                string sirket = (string)g.sirket, depoKod = (string)g.depoKod;
                if (!faturalar.TryGetValue(kod, out var l)) faturalar[kod] = l = new List<(string, string, string, string, string, string, decimal, decimal)>();
                l.Add(((string)g.tarih, fatura, (string)g.belge ?? "", (string)g.tedarikci ?? "", sirket, depoKod + " · " + (depoAd.TryGetValue(sirket + "|" + depoKod, out var da) ? da : ""), muh, (decimal)g.fiyat));
            }
            var kartlar = satirlar.GroupBy(x => x.Kod, StringComparer.OrdinalIgnoreCase).OrderBy(g => g.Key, StringComparer.OrdinalIgnoreCase).Select(g =>
            {
                var f = faturalar.TryGetValue(g.Key, out var l) ? l.OrderBy(x => x.Tarih).ThenBy(x => x.Fatura).ToList() : new List<(string Tarih, string Fatura, string Belge, string Tedarikci, string Sirket, string Depo, decimal Miktar, decimal Fiyat)>();
                decimal miktar = f.Sum(x => x.Miktar), tutar = f.Sum(x => Math.Round(x.Miktar * x.Fiyat, 2)); var son = f.LastOrDefault();
                return new
                {
                    kod = g.Key, ad = g.First().Ad, birim = g.First().Birim, tedarikci = tedarikci.TryGetValue(g.Key, out var t) ? t : "",
                    stok = g.Sum(x => x.FiiliKayit), stokR = g.Sum(x => x.SistemMiktar),
                    stoklar = g.GroupBy(x => x.Sirket + "|" + x.DepoKod).Select(q => new { sirket = q.First().Sirket, depo = q.First().DepoKod + " · " + q.First().Depo, fiili = q.Sum(x => x.FiiliKayit), muhasebe = q.Sum(x => x.SistemMiktar) }).ToList(),
                    faturaSayisi = f.Count, faturaMiktar = miktar, faturaTutar = tutar, ortNet = miktar > 0 ? Math.Round(tutar / miktar, 4) : (decimal?)null,
                    sonTarih = f.Count > 0 ? son.Tarih : "", sonFiyat = f.Count > 0 ? son.Fiyat : (decimal?)null, sonFatura = f.Count > 0 ? son.Fatura : "",
                    kapasiteKg = Kapasite(g.First().Ad),
                    faturalar = f.Select(x => new { tarih = x.Tarih, fatura = x.Fatura, belge = x.Belge, tedarikci = x.Tedarikci, sirket = x.Sirket, depo = x.Depo, miktar = x.Miktar, fiyat = x.Fiyat, tutar = Math.Round(x.Miktar * x.Fiyat, 2) }).ToList()
                };
            }).ToList();
            return new { kur = FiyatOrnek.Kur.UsdTl, ornek = true, kartlar };
        }
    }
}
