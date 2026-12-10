using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WebApplication3.Data;

namespace WebApplication3.Controllers
{
    /// <summary>
    /// Personel Görev Dosyası (/PersonelGorevDosya) — 9 Ara 2026: kişi başına yüklenen görev dosyasının (Excel çalışma kitabı) bütün sayfaları sekme sekme
    /// (Özet · Görev Matrisi · Veri Kaynakları · Periyodik Raporlar · Performans · Araştırma Konuları …). Kayıt ve yetki: Data/GorevMerkeziDosya.cs.
    /// </summary>
    [Authorize]
    public class PersonelGorevDosyaController : Controller
    {
        string Kod => User?.Identity?.Name ?? "";
        public IActionResult Index() => View();
        [HttpGet] public IActionResult Veri() { Response.Headers["Cache-Control"] = "no-store"; return Json(GorevMerkezi.GorevDosyaVeri(Kod)); }
        [HttpPost, RequestSizeLimit(12_000_000)]
        public IActionResult Yukle(string kisi, Microsoft.AspNetCore.Http.IFormFile dosya)
        {
            if (dosya == null || dosya.Length == 0) return Json(new { success = false, message = "Dosya seçin." }); if (dosya.Length > 10L * 1024 * 1024) return Json(new { success = false, message = "Dosya 10 MB sınırını aşıyor." });
            byte[] icerik; using (var ms = new System.IO.MemoryStream()) { dosya.CopyTo(ms); icerik = ms.ToArray(); }
            var r = GorevMerkezi.GorevDosyaYukle(kisi, dosya.FileName, icerik, Kod); return Json(new { success = r.Ok, message = r.Mesaj });
        }
        [HttpGet] public IActionResult Indir(string kisi)
        {
            var f = GorevMerkezi.GorevDosyaIndir(kisi, Kod); if (f.Yol == null) return NotFound();
            return PhysicalFile(f.Yol, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", f.Ad);
        }
    }
}
