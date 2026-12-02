using System.Linq;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using WebApplication3.Data;

namespace WebApplication3.Controllers
{
    /// <summary>
    /// Eylem yetkisi (1 Ara 2026): gir · onay · sil · yonet — Ayarlar › Yetkiler (Data/VergiRaporYonetim.cs). Yetki yoksa işlem yapılmaz; veri paketi hata mesajıyla döner.
    /// Yetki tanımı hiç yokken herkes tam yetkilidir (portal yetkisi "B · Bakış" olanlar hariç: salt okunur).
    /// </summary>
    [System.AttributeUsage(System.AttributeTargets.Method)]
    public class VergiYetkiAttribute : ActionFilterAttribute
    {
        readonly string _eylem;
        public VergiYetkiAttribute(string eylem) { _eylem = eylem; }
        public override void OnActionExecuting(ActionExecutingContext c)
        {
            if (c.Controller is VergiRaporuController k) { string hata = VergiRaporKayit.YetkiHata(k.KullaniciAd, _eylem); if (hata != null) c.Result = k.Red(hata); }
        }
    }

    /// <summary>
    /// VERGİ VE SGK RAPORU (1 Ara 2026) — Mali İşler › Muhasebe › Vergi ve KDV.
    /// Kullanıcının Excel şablonunun (Şirket Vergi SGK Raporu 2026) portal karşılığı; grup şirketlerinin vergi ve SGK yükümlülükleri tek ekranda (tahakkuk · ödeme · kalan borç · vade · gecikmiş · nakit projeksiyonu).
    /// Takvim ve durum hesabı tarayıcıda (wwwroot/js/vergi-raporu*.js); kayıtlar Data/VergiRaporKayit*.cs → App_Data/vergi-rapor.json.
    /// Veri paketi büyük olduğu için (bir yıllık kayıt ≈ 1,7 MB) gzip ile gönderilir (Sonuc): portalda genel yanıt sıkıştırması yok.
    /// </summary>
    [Authorize]
    [Route("VergiRaporu")]
    public class VergiRaporuController : Controller
    {
        string Kullanici => OrnekVeri.KullaniciAdi(User?.Identity?.Name ?? "");
        public string KullaniciAd => Kullanici;
        public IActionResult Red(string hata) => Sonuc(PaketIc(hata, null));

        [HttpGet(""), HttpGet("Index")]
        public IActionResult Index(string sekme)
        {
            ViewData["Title"] = "Vergi ve SGK Raporu";
            ViewBag.Sekme = sekme ?? "ozet";
            return View();
        }

        /// <summary>MVC'nin Json() çıktısıyla aynı serileştirme (aynı ayarlar), 20 KB'tan büyükse gzip.</summary>
        IActionResult Sonuc(object o)
        {
            var ayar = HttpContext.RequestServices.GetService(typeof(Microsoft.Extensions.Options.IOptions<JsonOptions>)) as Microsoft.Extensions.Options.IOptions<JsonOptions>;
            byte[] ham = System.Text.Json.JsonSerializer.SerializeToUtf8Bytes(o, ayar?.Value.JsonSerializerOptions);
            if (ham.Length < 20_000 || !(Request.Headers["Accept-Encoding"].ToString() ?? "").Contains("gzip")) return File(ham, "application/json; charset=utf-8");
            using var ms = new System.IO.MemoryStream();
            using (var gz = new System.IO.Compression.GZipStream(ms, System.IO.Compression.CompressionLevel.Fastest, true)) gz.Write(ham, 0, ham.Length);
            Response.Headers["Content-Encoding"] = "gzip"; Response.Headers["Vary"] = "Accept-Encoding";
            return File(ms.ToArray(), "application/json; charset=utf-8");
        }

        object Paket(string hata, string mesaj)
        {
            if (hata == null && Microsoft.AspNetCore.Http.HttpMethods.IsPost(Request.Method)) VergiRaporKayit.NakitOtomatikCalis(Kullanici);   // Ayarlar'da açıksa: açık gerçek borçlar Planlı Ödemeler'e önerilir
            if (hata == null && Microsoft.AspNetCore.Http.HttpMethods.IsPost(Request.Method)) VergiRaporKayit.NakitEsitle(Kullanici);   // gönderilmiş satırlar kaynakla eşitlenir (tutar / vade değişikliği Nakit Akış'a yansır; tahakkuku girilen tahmin kalkar)
            VergiRaporKayit.NakitGeriYaz(); return PaketIc(hata, mesaj);
        }
        object PaketIc(string hata, string mesaj) => new
        {
            ok = hata == null, mesaj = hata ?? mesaj, veri = VergiRaporKayit.Paket(), ek = VergiRaporKayit.PaketEk(), yonetim = VergiRaporKayit.PaketYonetim(Kullanici), gorevler = VergiRaporKayit.Gorevler(), analiz = VergiRaporKayit.PaketAnaliz(),
            nakit = VergiRaporKayit.NakitDurumlari2(), nakitSirketler = CekAkibetOrnek.GrupSirketleri, sirketler = VergiRaporKayit.GorunenSirketler(), kullanici = Kullanici
        };

        [HttpGet("Veri")]
        public IActionResult Veri() => Sonuc(Paket(null, null));

        [HttpPost("Kaydet"), VergiYetki("gir")]
        public IActionResult Kaydet([FromBody] VergiRaporKayit.KayitIstek g) => Sonuc(Paket(VergiRaporKayit.Kaydet(g, Kullanici), "Kayıt işlendi."));

        [HttpPost("OdemeEkle"), VergiYetki("gir")]
        public IActionResult OdemeEkle([FromBody] VergiRaporKayit.OdemeIstek g) => Sonuc(Paket(VergiRaporKayit.OdemeEkle(g, Kullanici), "Ödeme kaydedildi."));

        [HttpPost("OdemeSil"), VergiYetki("gir")]
        public IActionResult OdemeSil([FromBody] VergiRaporKayit.SilIstek g) => Sonuc(Paket(VergiRaporKayit.OdemeSil(g, Kullanici), "Ödeme silindi."));

        [HttpPost("Sil"), VergiYetki("sil")]
        public IActionResult Sil([FromBody] VergiRaporKayit.SilIstek g) => Sonuc(Paket(VergiRaporKayit.Sil(g, Kullanici), "Kayıt silindi."));

        [HttpPost("YapKaydet"), VergiYetki("gir")]
        public IActionResult YapKaydet([FromBody] VergiRaporKayit.YapIstek g) => Sonuc(Paket(VergiRaporKayit.YapKaydet(g, Kullanici), "Yapılandırma kaydedildi."));

        [HttpPost("YapSil"), VergiYetki("sil")]
        public IActionResult YapSil([FromBody] VergiRaporKayit.SilIstek g) => Sonuc(Paket(VergiRaporKayit.YapSil(g, Kullanici), "Yapılandırma silindi."));

        [HttpPost("DayanakEkle"), VergiYetki("gir")]
        public IActionResult DayanakEkle([FromBody] VergiRaporKayit.DayanakIstek g) => Sonuc(Paket(VergiRaporKayit.DayanakEkle(g, Kullanici), "Kaynak belge eklendi."));

        [HttpPost("DayanakSil"), VergiYetki("gir")]
        public IActionResult DayanakSil([FromBody] VergiRaporKayit.SilIstek g) => Sonuc(Paket(VergiRaporKayit.DayanakSil(g, Kullanici), "Kaynak belge silindi."));

        [HttpPost("NakitAktar"), VergiYetki("gir")]
        public IActionResult NakitAktar([FromBody] VergiRaporKayit.AktarIstek g) { string hata = VergiRaporKayit.NakitAktar(g, Kullanici, out var mesaj); return Sonuc(Paket(hata, mesaj)); }

        [HttpPost("BelgeYukle"), VergiYetki("gir"), IgnoreAntiforgeryToken, RequestSizeLimit(30_000_000)]
        public IActionResult BelgeYukle(int yapId, string tur, Microsoft.AspNetCore.Http.IFormFile dosya)
        {
            if (dosya == null) return Sonuc(Paket("Dosya okunamadı.", null));
            using var ms = new System.IO.MemoryStream(); dosya.CopyTo(ms);
            return Sonuc(Paket(VergiRaporKayit.BelgeEkle(yapId, dosya.FileName, tur, ms.ToArray(), Kullanici), "Belge yüklendi; onay bekliyor."));
        }

        [HttpGet("Belge")]
        public IActionResult Belge(int id)
        {
            var (yol, ad) = VergiRaporKayit.BelgeBul2(id); if (yol == null || !System.IO.File.Exists(yol)) return NotFound();
            string uz = System.IO.Path.GetExtension(yol).ToLowerInvariant(); Response.Headers["Content-Disposition"] = "inline; filename=\"" + System.Uri.EscapeDataString(ad ?? "belge") + "\"";
            return PhysicalFile(yol, uz == ".pdf" ? "application/pdf" : uz == ".png" ? "image/png" : "image/jpeg");
        }

        public class BelgeIstek { public int Id { get; set; } public string Islem { get; set; } }
        [HttpPost("BelgeIslem")]
        public IActionResult BelgeIslem([FromBody] BelgeIstek g)
        {
            string y = VergiRaporKayit.YetkiHata(Kullanici, (g?.Islem ?? "").StartsWith("onay") ? "onay" : "gir"); if (y != null) return Red(y);   // onay / onayKaldir → onay yetkisi; sil → giriş yetkisi
            return Sonuc(Paket(VergiRaporKayit.BelgeIslem2(g?.Id ?? 0, g?.Islem, Kullanici), "Belge işlendi."));
        }

        [HttpPost("KayitIslem")]
        public IActionResult KayitIslem([FromBody] VergiRaporKayit.KayitIslemIstek g)
        {
            string y = VergiRaporKayit.YetkiHata(Kullanici, (g?.Islem ?? "").StartsWith("onay") ? "onay" : "gir"); if (y != null) return Red(y);   // beyan işareti → giriş; kayıt onayı → onay yetkisi
            return Sonuc(Paket(VergiRaporKayit.KayitIslem(g, Kullanici), "Kayıt işlendi."));
        }

        [HttpPost("KayitBelgeYukle"), VergiYetki("gir"), IgnoreAntiforgeryToken, RequestSizeLimit(30_000_000)]
        public IActionResult KayitBelgeYukle(int id, string tip, string sirket, int yil, int ay, string yukumluluk, string kurum, string donem, bool elle, string tur, Microsoft.AspNetCore.Http.IFormFile dosya)
        {
            if (dosya == null) return Sonuc(Paket("Dosya seçilmedi.", null));
            using var ms = new System.IO.MemoryStream(); dosya.CopyTo(ms);
            var slot = new VergiRaporKayit.KayitIstek { Id = id, Tip = tip, Sirket = sirket, Yil = yil, Ay = ay, Yukumluluk = yukumluluk, Kurum = kurum, Donem = donem, Elle = elle };
            return Sonuc(Paket(VergiRaporKayit.KayitBelgeEkle(slot, dosya.FileName, tur, ms.ToArray(), Kullanici), "Belge yüklendi."));
        }

        [HttpPost("NakitAktarKayit"), VergiYetki("gir")]
        public IActionResult NakitAktarKayit([FromBody] VergiRaporKayit.KayitAktarIstek g) { string hata = VergiRaporKayit.NakitAktarKayit(g, Kullanici, out var mesaj); return Sonuc(Paket(hata, mesaj)); }

        [HttpPost("TanimKaydet"), VergiYetki("yonet")]
        public IActionResult TanimKaydet([FromBody] VergiRaporKayit.TanimIstek g) => Sonuc(Paket(VergiRaporKayit.TanimKaydet(g, Kullanici), "Tanımlar kaydedildi."));

        [HttpPost("ButceKaydet"), VergiYetki("gir")]
        public IActionResult ButceKaydet([FromBody] VergiRaporKayit.ButceIstek g) => Sonuc(Paket(VergiRaporKayit.ButceKaydet(g, Kullanici), "Bütçe kaydedildi."));

        [HttpPost("MutabakatKaydet"), VergiYetki("gir")]
        public IActionResult MutabakatKaydet([FromBody] VergiRaporKayit.Mutabakat g) => Sonuc(Paket(VergiRaporKayit.MutabakatKaydet(g, Kullanici), "Mutabakat bakiyesi kaydedildi."));

        [HttpPost("MutabakatSil"), VergiYetki("gir")]
        public IActionResult MutabakatSil([FromBody] VergiRaporKayit.SilIstek g) => Sonuc(Paket(VergiRaporKayit.MutabakatSil(g, Kullanici), "Mutabakat kaydı silindi."));

        [HttpPost("BordroGetir"), VergiYetki("gir")]
        public IActionResult BordroGetir([FromBody] VergiRaporKayit.BordroIstek g) { string hata = VergiRaporKayit.BordroGetir(g, Kullanici, out var mesaj); return Sonuc(Paket(hata, mesaj)); }

        [HttpGet("Tesvik")]
        public IActionResult Tesvik() => Json(VergiRaporKayit.TesvikOzet());

        [HttpPost("OrnekYukle"), VergiYetki("yonet")]
        public IActionResult OrnekYukle() => Sonuc(Paket(VergiRaporKayit.OrnekYukle(Kullanici), "Örnek veriler yüklendi."));

        [HttpPost("OrnekSil"), VergiYetki("yonet")]
        public IActionResult OrnekSil() => Sonuc(Paket(VergiRaporKayit.OrnekSil(Kullanici), "Örnek veriler silindi."));

        [HttpPost("AyarKaydet"), VergiYetki("yonet")]
        public IActionResult AyarKaydet([FromBody] VergiRaporKayit.AyarIstek g) => Sonuc(Paket(VergiRaporKayit.AyarKaydet(g, Kullanici), "Ayarlar kaydedildi."));

        // ---------- yönetim ve kontrol (Data/VergiRaporYonetim.cs) ----------
        [HttpPost("YetkiKaydet"), VergiYetki("yonet")]
        public IActionResult YetkiKaydet([FromBody] VergiRaporKayit.YetkiIstek g) => Sonuc(Paket(VergiRaporKayit.YetkiKaydet(g, Kullanici), "Yetkiler kaydedildi."));

        [HttpPost("DonemKilitle"), VergiYetki("yonet")]
        public IActionResult DonemKilitle([FromBody] VergiRaporKayit.KilitIstek g) => Sonuc(Paket(VergiRaporKayit.DonemKilitle(g, Kullanici), g != null && g.Kilitle ? "Dönem kilitlendi." : "Dönemin kilidi açıldı."));

        [HttpPost("SirketAyarKaydet"), VergiYetki("yonet")]
        public IActionResult SirketAyarKaydet([FromBody] VergiRaporKayit.SirketAyarIstek g) => Sonuc(Paket(VergiRaporKayit.SirketAyarKaydet(g, Kullanici), "Şirket tanımları kaydedildi."));

        [HttpPost("OranKaydet"), VergiYetki("yonet")]
        public IActionResult OranKaydet([FromBody] VergiRaporKayit.OranIstek g) => Sonuc(Paket(VergiRaporKayit.OranKaydet(g, Kullanici), "Oran tarihçesi kaydedildi."));

        [HttpPost("TopluOdeme"), VergiYetki("gir")]
        public IActionResult TopluOdeme([FromBody] VergiRaporKayit.TopluOdemeIstek g) { string hata = VergiRaporKayit.TopluOdeme(g, Kullanici, out var mesaj); return Sonuc(Paket(hata, mesaj)); }

        [HttpPost("NakitTahminAktar"), VergiYetki("gir")]
        public IActionResult NakitTahminAktar([FromBody] VergiRaporKayit.TahminAktarIstek g) { string hata = VergiRaporKayit.NakitTahminAktar(g, Kullanici, out var mesaj); return Sonuc(Paket(hata, mesaj)); }

        [HttpPost("NakitOneri"), VergiYetki("gir")]
        public IActionResult NakitOneri() { string hata = VergiRaporKayit.NakitOneri(Kullanici, out var mesaj); return Sonuc(Paket(hata, mesaj)); }

        // ---------- simülasyon · çeyreklik analiz · yıl sonu projeksiyonu (Data/VergiRaporAnaliz.cs) ----------
        [HttpPost("MaliKaydet"), VergiYetki("gir")]
        public IActionResult MaliKaydet([FromBody] VergiRaporKayit.MaliIstek g) => Sonuc(Paket(VergiRaporKayit.MaliKaydet(g, Kullanici), "Mali veriler kaydedildi."));

        [HttpPost("SimKaydet"), VergiYetki("gir")]
        public IActionResult SimKaydet([FromBody] VergiRaporKayit.SimIstek g) => Sonuc(Paket(VergiRaporKayit.SimKaydet(g, Kullanici), "Senaryo kaydedildi."));

        [HttpGet("BordroOzet")]
        public IActionResult BordroOzet() => Json(VergiRaporKayit.BordroOzet());

        // ---------- görevler ve banka eşleştirme (Data/VergiRaporGorev.cs) ----------
        [HttpPost("GorevKaydet")]
        public IActionResult GorevKaydet([FromBody] VergiRaporKayit.GorevIstek g)
        {
            // görevi atanan kişi kendi görevini tamamlayabilir; atama / iptal / yeniden açma giriş yetkisi ister
            bool kendi = g != null && g.Islem == "tamamla" && VergiRaporKayit.Gorevler().Any(x => x.Id == g.Id && x.Atanan == Kullanici);
            if (!kendi) { string y = VergiRaporKayit.YetkiHata(Kullanici, "gir"); if (y != null) return Red(y); }
            return Sonuc(Paket(VergiRaporKayit.GorevKaydet(g, Kullanici), "Görev işlendi."));
        }

        [HttpPost("GorevUret"), VergiYetki("gir")]
        public IActionResult GorevUret() { string hata = VergiRaporKayit.GorevUret(Kullanici, out var mesaj); return Sonuc(Paket(hata, mesaj)); }

        [HttpGet("BankaAdaylari")]
        public IActionResult BankaAdaylari(int gun = 120) => Json(VergiRaporKayit.BankaAdaylari(gun));

        [HttpPost("BankaEsle"), VergiYetki("gir")]
        public IActionResult BankaEsle([FromBody] VergiRaporKayit.BankaEsleIstek g) { string hata = VergiRaporKayit.BankaEsle(g, Kullanici, out var mesaj); return Sonuc(Paket(hata, mesaj)); }
    }
}
