using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WebApplication3.Data;

namespace WebApplication3.Controllers
{
    /// <summary>
    /// OTOMATİK FATURA GİRİŞİ (7 Ara 2026) — Mali İşler › Muhasebe › Fatura ve Belge Yönetimi.
    /// Fatura kalem metni (ör. "LİPTON EARLY GREY ÇAY 1000 GR") ekranda Marka · Model / Çeşit · Ürün · Ölçü · Ölçü Birimi · Kırılım alanlarına ayrılır;
    /// standart ürün adı ve kodu bu alanlardan üretilir. Kurallar ve saklama: Data/FaturaGirisKayit.cs → App_Data/fatura-giris.json; ekran: wwwroot/js/fatura-giris.js.
    /// </summary>
    [Authorize]
    [Route("FaturaGiris")]
    public class FaturaGirisController : Controller
    {
        string Kullanici => OrnekVeri.KullaniciAdi(User?.Identity?.Name ?? "");
        IActionResult Paket(string hata, string mesaj) => Json(new { ok = hata == null, mesaj = hata ?? mesaj, veri = FaturaGirisKayit.Paket(Kullanici) });

        [HttpGet(""), HttpGet("Index")]
        public IActionResult Index(string sekme)
        {
            ViewData["Title"] = "Otomatik Fatura Girişi";
            ViewBag.Sekme = string.IsNullOrEmpty(sekme) ? "qnb" : sekme;   // 7 Ara 2026: açılış sekmesi QNB Faturaları (QNB mutabakat raporu bu ekrana katıldı)
            return View();
        }

        [HttpGet("Veri")]
        public IActionResult Veri() => Paket(null, null);

        [HttpPost("FaturaKaydet")]
        public IActionResult FaturaKaydet([FromBody] FaturaGirisKayit.Fatura g) { string hata = FaturaGirisKayit.FaturaKaydet(g, Kullanici, out var mesaj); return Paket(hata, mesaj); }

        [HttpPost("FaturaSil")]
        public IActionResult FaturaSil([FromBody] FaturaGirisKayit.SilIstek g) => Paket(FaturaGirisKayit.FaturaSil(g), "Fatura silindi.");

        [HttpPost("KartSil")]
        public IActionResult KartSil([FromBody] FaturaGirisKayit.SilIstek g) => Paket(FaturaGirisKayit.KartSil(g), "Standart ürün kartı silindi.");

        [HttpPost("SozlukKaydet")]
        public IActionResult SozlukKaydet([FromBody] FaturaGirisKayit.Sozcuk g) => Paket(FaturaGirisKayit.SozlukKaydet(g, Kullanici), "Sözlük kaydedildi.");

        // ---------- şirketler arası faturalandırma (Data/FaturaGirisSirketlerArasi.cs) ----------
        [HttpPost("IslemYap")]
        public IActionResult IslemYap([FromBody] FaturaGirisKayit.IslemIstek g) { string hata = FaturaGirisKayit.IslemYap(g, Kullanici, out var mesaj); return Paket(hata, mesaj); }

        [HttpPost("MarjKaydet")]
        public IActionResult MarjKaydet([FromBody] FaturaGirisKayit.Marj g) => Paket(FaturaGirisKayit.MarjKaydet(g, Kullanici), "Kâr marjı tanımı kaydedildi.");

        [HttpPost("MarjSil")]
        public IActionResult MarjSil([FromBody] FaturaGirisKayit.SilIstek g) => Paket(FaturaGirisKayit.MarjSil(g), "Kâr marjı tanımı silindi.");

        [HttpPost("AyarKaydet")]
        public IActionResult AyarKaydet([FromBody] FaturaGirisKayit.SaAyar g) => Paket(FaturaGirisKayit.AyarKaydet(g, Kullanici), "Finans tanımları kaydedildi.");

        [HttpPost("SozlukSil")]
        public IActionResult SozlukSil([FromBody] FaturaGirisKayit.SilIstek g) => Paket(FaturaGirisKayit.SozlukSil(g), "Sözlük kaydı silindi.");
    }
}
