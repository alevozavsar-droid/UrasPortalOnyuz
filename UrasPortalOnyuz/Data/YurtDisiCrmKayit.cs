using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Encodings.Web;
using System.Text.Json;

namespace WebApplication3.Data
{
    // YURT DIŞI SATIŞ CRM — KALICI KAYITLAR (4 Ara 2026)
    // Ekrandan yapılan işlemler App_Data/yurtdisi-crm.json dosyasında saklanır (TahsilatTakipKayit ile aynı kalıp; dizin PersonelMaliyetKalici.Dizin → PM_KALICI_DIZIN ya da içerik kökü).
    //   · Terminler : temsili siparişlerde sevkiyat partisinin çıkış tarihini değiştirme (önceki / yeni tarih, gerekçe, kullanıcı, saat).
    //                 Portal siparişlerinde (İHR-…) termin siparişin kendi kaydına yazılır (SatisSiparisOrnek.TerminDegistir) — burada tutulmaz.
    //   · Islemler  : GÜNLÜK KAYIT GİRİŞLERİ — görev açma / kapama / yeniden açma, numune sonucu, teklif durumu, ziyaret ve görüşme notu.
    //                 Her işlem kullanıcı ve saatle saklanır; ekran (wwwroot/js/yurtdisi-crm.js › kur) bunları temsili + portal kayıtlarının ÜZERİNE sırayla uygular.
    //   · Yetkiler  : kullanıcı → rol (Yönetim · Satış Direktörü · Satış Temsilcisi · Operasyon · Finans · İzleyici) + temsilci eşlemesi + finans görünürlüğü.
    //                 HİÇ TANIM YOKSA HERKES YÖNETİM'dir (ilk sürümdeki davranış; kimse dışarıda kalmaz). Tanım varsa listede olmayan kullanıcı İzleyici'dir (portal yetkisi "A" olan Yönetim).
    //   · Gunluk    : yetki değişiklikleri (önceki → yeni, kullanıcı, saat).
    public static class YurtDisiCrmKayit
    {
        public class Termin
        {
            public int Id { get; set; }
            public string SiparisNo { get; set; }
            public int Parti { get; set; }
            public string Eski { get; set; }
            public string Yeni { get; set; }
            public string Gerekce { get; set; }
            public string Kullanici { get; set; }
            public string Zaman { get; set; }
        }
        public class Islem
        {
            public int Id { get; set; }
            public string Tur { get; set; }
            public string No { get; set; }
            public Dictionary<string, string> Veri { get; set; } = new Dictionary<string, string>();
            public string Kullanici { get; set; }
            public string KullaniciKod { get; set; }
            public string Zaman { get; set; }
        }
        public class Yetki
        {
            public string Kod { get; set; }
            public string Rol { get; set; }
            public string Temsilci { get; set; } = "";
            public bool Finans { get; set; }
        }
        public class GunlukSatir { public string Zaman { get; set; } public string Kullanici { get; set; } public string Islem { get; set; } public string Aciklama { get; set; } }
        /// <summary>Oturumdaki kullanıcının CRM yetkisi: rol, (Satış Temsilcisi ise) bağlı temsilci, finans görünürlüğü ve yapabildiği işlemler.</summary>
        public class YetkiBilgi
        {
            public string Rol { get; set; }
            public string Temsilci { get; set; }
            public bool Finans { get; set; }
            public bool Tanimli { get; set; }
            public bool Termin { get; set; }
            public bool Gorev { get; set; }
            public bool Satis { get; set; }
            public bool Numune { get; set; }
            public bool Yonet { get; set; }
        }
        class Depo_
        {
            public List<Termin> Terminler { get; set; } = new List<Termin>();
            public List<Islem> Islemler { get; set; } = new List<Islem>();
            public List<Yetki> Yetkiler { get; set; } = new List<Yetki>();
            public List<GunlukSatir> Gunluk { get; set; } = new List<GunlukSatir>();
            public Dictionary<string, int> Sayaclar { get; set; } = new Dictionary<string, int>();
        }

        static readonly object Kilit = new object();
        static Depo_ _d;
        static readonly JsonSerializerOptions Secenek = new JsonSerializerOptions { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping, PropertyNameCaseInsensitive = true, WriteIndented = true };
        static string Dosya => string.IsNullOrEmpty(PersonelMaliyetKalici.Dizin) ? null : Path.Combine(PersonelMaliyetKalici.Dizin, "App_Data", "yurtdisi-crm.json");

        static Depo_ Yukle()
        {
            if (_d != null) return _d;
            _d = new Depo_();
            try { var f = Dosya; if (f != null && File.Exists(f)) _d = JsonSerializer.Deserialize<Depo_>(File.ReadAllText(f), Secenek) ?? new Depo_(); }
            catch (Exception ex) { Console.WriteLine($"[Kalıcı] Yurt Dışı CRM kayıtları okunamadı: {ex.Message}"); }
            _d.Terminler ??= new List<Termin>(); _d.Islemler ??= new List<Islem>(); _d.Yetkiler ??= new List<Yetki>(); _d.Gunluk ??= new List<GunlukSatir>(); _d.Sayaclar ??= new Dictionary<string, int>();
            return _d;
        }
        static void Yaz()
        {
            var f = Dosya; if (f == null) return;
            try { Directory.CreateDirectory(Path.GetDirectoryName(f)); File.WriteAllText(f, JsonSerializer.Serialize(_d, Secenek)); }
            catch (Exception ex) { Console.WriteLine($"[Kalıcı] Yurt Dışı CRM kayıtları yazılamadı: {ex.Message}"); }
        }
        static string Simdi => DateTime.Now.ToString("yyyy-MM-dd HH:mm");
        static string Kirp(string s, int n) { s = (s ?? "").Trim(); return s.Length > n ? s.Substring(0, n) : s; }

        // ---------- termin (temsili siparişler) ----------
        public static List<Termin> Terminler() { lock (Kilit) { return Yukle().Terminler.ToList(); } }

        public static Termin TerminEkle(string siparisNo, int parti, string eski, string yeni, string gerekce, string kullanici)
        {
            lock (Kilit)
            {
                var d = Yukle();
                var t = new Termin { Id = d.Terminler.Count == 0 ? 1 : d.Terminler.Max(x => x.Id) + 1, SiparisNo = siparisNo, Parti = parti, Eski = eski ?? "", Yeni = yeni, Gerekce = gerekce, Kullanici = kullanici, Zaman = Simdi };
                d.Terminler.Add(t); Yaz();
                return t;
            }
        }

        // ---------- yetki ----------
        public static readonly string[] Roller = { "Yönetim", "Satış Direktörü", "Satış Temsilcisi", "Operasyon", "Finans", "İzleyici" };
        static YetkiBilgi Bilgi(string rol, string temsilci, bool finans, bool tanimli) => new YetkiBilgi
        {
            Rol = rol, Temsilci = rol == "Satış Temsilcisi" ? temsilci ?? "" : "", Tanimli = tanimli,
            Finans = finans || rol == "Yönetim" || rol == "Finans" || rol == "Satış Direktörü",
            Termin = rol == "Yönetim" || rol == "Operasyon",                                                        // çıkış tarihi: üretim · kalite · depo · lojistik
            Gorev = rol != "İzleyici",                                                                               // görev açma / kapama
            Satis = rol == "Yönetim" || rol == "Satış Direktörü" || rol == "Satış Temsilcisi",                       // görüşme, ziyaret, teklif durumu
            Numune = rol == "Yönetim" || rol == "Satış Direktörü" || rol == "Satış Temsilcisi" || rol == "Operasyon", // numune sonucu (AR-GE dâhil)
            Yonet = rol == "Yönetim"
        };
        static YetkiBilgi YetkiOf(Depo_ d, List<Yetki> liste, string kod)
        {
            if (liste.Count == 0) return Bilgi("Yönetim", "", true, false);
            var t = liste.FirstOrDefault(x => string.Equals(x.Kod, kod, StringComparison.OrdinalIgnoreCase));
            if (t != null) return Bilgi(t.Rol, t.Temsilci, t.Finans, true);
            bool portalYonetici = OrnekVeri.Kullanicilar.Any(k => string.Equals(k.Kod, kod, StringComparison.OrdinalIgnoreCase) && k.Yetki == "A");
            return Bilgi(portalYonetici ? "Yönetim" : "İzleyici", "", false, true);
        }
        public static YetkiBilgi YetkiOf(string kod) { lock (Kilit) { var d = Yukle(); return YetkiOf(d, d.Yetkiler, kod ?? ""); } }
        public static List<Yetki> Yetkiler() { lock (Kilit) { return Yukle().Yetkiler.ToList(); } }
        public static List<GunlukSatir> Gunluk() { lock (Kilit) { return Yukle().Gunluk.AsEnumerable().Reverse().Take(60).ToList(); } }

        /// <summary>Yetki listesini kaydeder. Boş liste = tanım yok (herkes Yönetim). Kaydeden kişi yeni listede Yönetim kalmalıdır.</summary>
        public static string YetkiKaydet(List<Yetki> gelen, string kod, string kullanici)
        {
            var yeni = (gelen ?? new List<Yetki>()).Where(x => x != null && !string.IsNullOrWhiteSpace(x.Kod) && Roller.Contains(x.Rol))
                .GroupBy(x => Kirp(x.Kod, 40).ToLowerInvariant()).Select(g => g.Last()).Select(x => new Yetki { Kod = Kirp(x.Kod, 40), Rol = x.Rol, Temsilci = x.Rol == "Satış Temsilcisi" ? Kirp(x.Temsilci, 80) : "", Finans = x.Finans }).ToList();
            var eksik = yeni.FirstOrDefault(x => x.Rol == "Satış Temsilcisi" && x.Temsilci == "");
            if (eksik != null) return $"{eksik.Kod}: Satış Temsilcisi rolü için bağlı temsilci seçilmeli.";
            lock (Kilit)
            {
                var d = Yukle();
                if (yeni.Count > 0 && !yeni.Any(x => x.Rol == "Yönetim")) return "En az bir Yönetim rolü tanımlanmalı; aksi halde yetkileri kimse değiştiremez.";
                if (!YetkiOf(d, yeni, kod ?? "").Yonet) return "Kendi Yönetim yetkinizi kaldıramazsınız; önce kendinizi Yönetim olarak ekleyin.";
                string Ozet(Yetki y) => y == null ? "—" : y.Rol + (y.Temsilci != "" ? " · " + y.Temsilci : "") + (y.Finans ? " · Finans" : "");
                var fark = new List<string>();
                foreach (var y in yeni) { var e = d.Yetkiler.FirstOrDefault(x => string.Equals(x.Kod, y.Kod, StringComparison.OrdinalIgnoreCase)); if (Ozet(e) != Ozet(y)) fark.Add($"{y.Kod}: {Ozet(e)} → {Ozet(y)}"); }
                foreach (var e in d.Yetkiler.Where(e => !yeni.Any(x => string.Equals(x.Kod, e.Kod, StringComparison.OrdinalIgnoreCase)))) fark.Add($"{e.Kod}: {Ozet(e)} → Kaldırıldı");
                if (fark.Count == 0) return null;
                d.Yetkiler = yeni; d.Gunluk.Add(new GunlukSatir { Zaman = Simdi, Kullanici = kullanici ?? "", Islem = "Yetki Değişikliği", Aciklama = string.Join(" · ", fark) + (yeni.Count == 0 ? " (Tanım Kalmadı: Herkes Yönetim)" : "") });
                Yaz();
            }
            return null;
        }

        // ---------- günlük kayıt girişleri ----------
        // tür → (gereken yetki, yeni kayıt numarası ön eki, zorunlu alanlar, saklanan alanlar)
        static readonly Dictionary<string, (string Eylem, string On, string[] Zorunlu, string[] Alanlar)> Turler = new Dictionary<string, (string, string, string[], string[])>
        {
            ["gorev-yeni"] = ("gorev", "G-K", new[] { "baslik", "sorumlu", "sonTarih" }, new[] { "baslik", "musteri", "bagli", "sorumlu", "birim", "oncelik", "sonTarih", "aciklama" }),
            ["gorev-kapat"] = ("gorev", null, new[] { "sonuc" }, new[] { "sonuc", "sonraki" }),
            ["gorev-ac"] = ("gorev", null, new string[0], new[] { "not" }),
            ["numune-sonuc"] = ("numune", null, new[] { "durum" }, new[] { "durum", "sonucTarih", "geriBildirim", "takip", "neden" }),
            ["teklif-durum"] = ("satis", null, new[] { "durum" }, new[] { "durum", "takip", "kayipNeden", "not" }),
            ["ziyaret-yeni"] = ("satis", "Z-K", new[] { "musteri", "tur", "tarih" }, new[] { "musteri", "tur", "tarih", "durum", "sonuc", "sonraki", "temsilci" }),
            ["iletisim-yeni"] = ("satis", "I-K", new[] { "musteri", "kanal", "konu", "tarih" }, new[] { "musteri", "tarih", "kanal", "muhatap", "konu", "sonuc", "sonraki", "takip", "temsilci" })
        };
        static readonly string[] TarihAlan = { "sonTarih", "tarih", "takip", "sonucTarih" };
        static readonly Dictionary<string, string[]> Secenekler = new Dictionary<string, string[]>
        {
            ["numune-sonuc|durum"] = new[] { "Sonuç Bekleniyor", "Test Başladı", "Onaylandı", "Revizyon İstendi", "Reddedildi" },
            ["teklif-durum|durum"] = new[] { "Açık", "Müzakerede", "Reddedildi", "Süresi Doldu" },
            ["gorev-yeni|oncelik"] = new[] { "Yüksek", "Orta", "Düşük" },
            ["ziyaret-yeni|durum"] = new[] { "Planlandı", "Tamamlandı", "İptal" }
        };
        static bool Yapabilir(YetkiBilgi y, string eylem) => eylem == "gorev" ? y.Gorev : eylem == "satis" ? y.Satis : eylem == "numune" ? y.Numune : eylem == "termin" ? y.Termin : y.Yonet;
        public static string YetkiHata(YetkiBilgi y, string eylem) => Yapabilir(y, eylem) ? null : $"Bu işlem için yetkiniz yok (rolünüz: {y.Rol}).";

        public static List<Islem> Islemler() { lock (Kilit) { return Yukle().Islemler.ToList(); } }

        /// <summary>Günlük kayıt girişi: türü ve alanları doğrular, yeni kayıtlara numara verir (G-K001 · Z-K001 · I-K001), kullanıcı ve saatle saklar.</summary>
        public static (bool ok, string mesaj, Islem kayit) IslemEkle(string tur, string no, Dictionary<string, string> veri, string kullanici, string kod)
        {
            if (string.IsNullOrEmpty(tur) || !Turler.TryGetValue(tur, out var t)) return (false, "Bilinmeyen işlem türü.", null);
            var hata = YetkiHata(YetkiOf(kod), t.Eylem); if (hata != null) return (false, hata, null);
            var v = new Dictionary<string, string>();
            foreach (var a in t.Alanlar) { string x = veri != null && veri.TryGetValue(a, out var deger) ? Kirp(deger, a == "baslik" || a == "konu" ? 160 : 600) : ""; if (x != "") v[a] = x; }
            foreach (var z in t.Zorunlu) if (!v.ContainsKey(z)) return (false, "Zorunlu alan eksik: " + z + ".", null);
            foreach (var a in TarihAlan) if (v.TryGetValue(a, out var tx)) { if (!DateTime.TryParseExact(tx, "yyyy-MM-dd", null, System.Globalization.DateTimeStyles.None, out _)) return (false, "Tarih biçimi geçersiz: " + a + ".", null); }
            foreach (var s in Secenekler.Where(s => s.Key.StartsWith(tur + "|"))) { string a = s.Key.Substring(tur.Length + 1); if (v.TryGetValue(a, out var sx) && !s.Value.Contains(sx)) return (false, "Geçersiz seçim: " + sx + ".", null); }
            if (t.On == null && string.IsNullOrWhiteSpace(no)) return (false, "Kayıt numarası gerekli.", null);
            lock (Kilit)
            {
                var d = Yukle();
                if (t.On != null) { d.Sayaclar.TryGetValue(t.On, out var n); d.Sayaclar[t.On] = ++n; no = $"{t.On}{n:000}"; }
                var k = new Islem { Id = d.Islemler.Count == 0 ? 1 : d.Islemler.Max(x => x.Id) + 1, Tur = tur, No = Kirp(no, 40), Veri = v, Kullanici = kullanici ?? "", KullaniciKod = kod ?? "", Zaman = Simdi };
                d.Islemler.Add(k); Yaz();
                return (true, "Kaydedildi.", k);
            }
        }

        /// <summary>Girilen kaydı geri alır: yalnız kaydı giren kişi ya da Yönetim.</summary>
        public static (bool ok, string mesaj) IslemSil(int id, string kod)
        {
            var y = YetkiOf(kod);
            lock (Kilit)
            {
                var d = Yukle(); var k = d.Islemler.FirstOrDefault(x => x.Id == id); if (k == null) return (false, "Kayıt bulunamadı.");
                if (!y.Yonet && !string.Equals(k.KullaniciKod, kod, StringComparison.OrdinalIgnoreCase)) return (false, "Yalnız kaydı giren kişi ya da Yönetim geri alabilir.");
                d.Islemler.Remove(k);
                // yeni açılan kayıt geri alınırsa ona bağlı kapama / yeniden açma işlemleri de kalkar
                if (Turler[k.Tur].On != null) d.Islemler.RemoveAll(x => x.No == k.No && Turler.TryGetValue(x.Tur, out var tt) && tt.On == null);
                Yaz();
            }
            return (true, "Kayıt geri alındı.");
        }
    }
}
