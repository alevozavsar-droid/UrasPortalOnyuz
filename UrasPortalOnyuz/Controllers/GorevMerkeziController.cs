using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WebApplication3.Data;

namespace WebApplication3.Controllers
{
    /// <summary>
    /// Görev, Bildirim ve Talep Yönetim Merkezi (/GorevMerkezi) — 8 Ara 2026: bütün modüllerin düzeltme · inceleme · rapor hazırlama · bilgi talebi · görev · bildirim kayıtları tek ekranda;
    /// yönetici için Personel Performans Analizi (/GorevMerkezi?sekme=performans). Kayıt, iş akışı, yetki ve modül bağlantıları: Data/GorevMerkezi.cs.
    /// </summary>
    [Authorize]
    public class GorevMerkeziController : Controller
    {
        string Kod => User?.Identity?.Name ?? "";
        public IActionResult Index() => View();
        /// <summary>Yönetim menüsündeki Personel Performans Analizi: aynı ekran, performans sekmesi açık (yönlendirme yok — portal sekmesi içinde adres parametreleri korunur).</summary>
        public IActionResult Performans() { ViewBag.Sekme = "performans"; return View("Index"); }
        [HttpGet] public IActionResult Veri() { Response.Headers["Cache-Control"] = "no-store"; return Json(GorevMerkezi.Veri(Kod)); }
        [HttpPost] public IActionResult Islem([FromBody] GmIstek i) { var r = GorevMerkezi.Islem(i, Kod); return Json(new { success = r.Ok, message = r.Mesaj }); }
        /// <summary>8 Ara 2026 kapsamlı merkez: sabit görev tanımları · şirket kapsamı · personel görev tanımları · pozisyon şablonları · performans ağırlıkları · tatil günleri · toplantılar (Data/GorevMerkeziEk.cs).</summary>
        [HttpPost] public IActionResult EkIslem([FromBody] GmEkIstek i) { var r = GorevMerkezi.EkIslem(i, Kod); return Json(new { success = r.Ok, message = r.Mesaj }); }
        /// <summary>Göreve (GM-…) ya da toplantıya (TP-…) dosya yükler; aynı belge türü yeniden yüklenirse yeni sürüm olur.</summary>
        [HttpPost, RequestSizeLimit(25_000_000)]
        public IActionResult BelgeYukle(string id, string etiket, Microsoft.AspNetCore.Http.IFormFile dosya)
        {
            if (dosya == null || dosya.Length == 0) return Json(new { success = false, message = "Dosya seçin." }); if (dosya.Length > 20L * 1024 * 1024) return Json(new { success = false, message = "Dosya 20 MB sınırını aşıyor." });
            byte[] icerik; using (var ms = new System.IO.MemoryStream()) { dosya.CopyTo(ms); icerik = ms.ToArray(); }
            var r = GorevMerkezi.BelgeYukle(id, Kod, dosya.FileName, etiket, icerik); return Json(new { success = r.Ok, message = r.Mesaj });
        }
        /// <summary>Birim görev tanımları ve sorumluluk matrisi: .xlsx dosyasından yükler (yalnız yönetici; departmanın satırları dosyadakilerle değiştirilir — Data/GorevMerkeziTanim.cs).</summary>
        [HttpPost, RequestSizeLimit(12_000_000)]
        public IActionResult TanimYukle(string departman, Microsoft.AspNetCore.Http.IFormFile dosya)
        {
            if (dosya == null || dosya.Length == 0) return Json(new { success = false, message = "Dosya seçin." }); if (dosya.Length > 10L * 1024 * 1024) return Json(new { success = false, message = "Dosya 10 MB sınırını aşıyor." });
            byte[] icerik; using (var ms = new System.IO.MemoryStream()) { dosya.CopyTo(ms); icerik = ms.ToArray(); }
            var r = GorevMerkezi.TanimYukle(departman, dosya.FileName, icerik, Kod); return Json(new { success = r.Ok, message = r.Mesaj });
        }
        /// <summary>Yüklenen belge: PDF · görsel · metin tarayıcıda açılır (ön izleme), diğerleri iner. indir=1 her türde indirir.</summary>
        [HttpGet] public IActionResult Belge(string id, int b, int indir = 0)
        {
            var f = GorevMerkezi.BelgeDosya(id, b, Kod); if (f.Yol == null) return NotFound();
            // tarayıcıda yalnız PDF · görsel · düz metin açılır (betik çalıştıramayan türler; tür uzantıdan belirlenir, içerikten tahmin edilmez); öbür türler her zaman iner
            Response.Headers["X-Content-Type-Options"] = "nosniff"; Response.Headers["Cache-Control"] = "private, no-store";
            return f.Icinde && indir == 0 ? PhysicalFile(f.Yol, f.Mime) : PhysicalFile(f.Yol, "application/octet-stream", f.Ad);
        }
        /// <summary>Excel · CSV belgenin tablo ön izlemesi (çalışma sayfaları).</summary>
        [HttpGet] public IActionResult BelgeTablo(string id, int b) => Json(GorevMerkezi.BelgeTablo(id, b, Kod));
        /// <summary>Yeni ekranın geliştirme adresi (Views/GorevMerkezi/Yeni.cshtml varsa onu, yoksa Index'i açar).</summary>
        public IActionResult Yeni([FromServices] Microsoft.AspNetCore.Hosting.IWebHostEnvironment ortam) => View(System.IO.File.Exists(System.IO.Path.Combine(ortam.ContentRootPath, "Views", "GorevMerkezi", "Yeni.cshtml")) ? "Yeni" : "Index");
        /// <summary>Üst çubuk rozeti: işlem benden beklenen açık görev + onayımı bekleyen görev sayısı.</summary>
        [HttpGet] public IActionResult Ozet() { Response.Headers["Cache-Control"] = "no-store"; var o = GorevMerkezi.Ozet(Kod); return Json(new { success = true, bende = o.Bende, onay = o.Onay, geciken = o.Geciken }); }
    }
}
