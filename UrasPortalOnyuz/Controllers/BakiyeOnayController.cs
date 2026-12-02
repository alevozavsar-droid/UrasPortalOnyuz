using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WebApplication3.Data;
namespace WebApplication3.Controllers
{
    /// <summary>
    /// AY SONU BAKİYE ONAYI (2 Ara 2026) — Tahsilat (/Rapor117) ve İhracat Finansal Takibi (/IhracatFinans) raporlarının ORTAK "Bakiye Onayı" sekmesi (tahsilat-takip.js › cizOnay).
    /// Kullanıcı: "operasyondan sorumlu olan kişi bakiyelere onay verecek veya muhasebeye yönlendirme yapacak; uyumsuzluk sorunu seçmeli olsun, detay manuel yazılabilsin; atama yapılsın" ·
    /// "Cari Ekstre, Hesap Ekstresi, Mizan bakiyelerini X ve R olarak ayrı ayrı görebilelim" · "her ay sonu bu onay yapılsın; hem Tahsilat raporunda hem İhracat Finansal Takibi raporunda olsun".
    /// Veri ve kurallar Data/IbkbOrnek.cs › BAKİYE ONAYI · AY SONU bölümünde; kayıtlar App_Data/ibkb.json (BakiyeKontrolleri, Gorevler, BakiyeSorumlulari). Her işlem güncel paketi (seçili dönem) geri döndürür.
    /// </summary>
    [Authorize]
    [Route("BakiyeOnay")]
    public class BakiyeOnayController : Controller
    {
        private string Kullanici => User?.Identity?.Name ?? "";
        static object GorevKisa(IbkbGorev g) { var e = IbkbOrnek.GorevEposta(g); return new { g.Id, g.Atanan, g.AtananEposta, g.Durum, konu = e.Konu, govde = e.Govde }; }
        static string Atlanan(System.Collections.Generic.List<string> l) => l.Count > 0 ? $" · {l.Count} cari atlandı: {string.Join("; ", l)}" : "";

        /// <summary>Seçili dönemin (yyyy-MM; boş = en son biten ay) paketi: dönem şeridi, cari satırları (üç kaynak · X / R, onay durumu, sorumlu, görev, geçmiş), neden ve kişi listeleri.</summary>
        [HttpGet("Veri")]
        public IActionResult Veri(string donem) => Json(IbkbOrnek.BakiyeOnayPaket(donem, Kullanici));

        /// <summary>Onay ya da muhasebeye yönlendirme (tek / toplu). Yetkisi olmayan ya da uygun olmayan cariler atlanır, nedeni mesajda döner.</summary>
        [HttpPost("Kaydet"), IgnoreAntiforgeryToken]
        public IActionResult Kaydet([FromBody] IbkbBakiyeOnayIstek d)
        {
            var h = IbkbOrnek.BakiyeOnayKaydet(d, Kullanici, out int n, out var atlanan, out var g);
            bool yon = (d?.Islem ?? "").ToLowerInvariant() == "yonlendir";
            string m = (yon ? $"{n} cari muhasebeye yönlendirildi" + (g == null ? "" : $" · {g.Atanan}{(g.Bildirim == "" ? "" : " · " + g.Bildirim)}") : $"{n} cari bakiyesi onaylandı") + Atlanan(atlanan) + ".";
            return Json(new { success = h == null, message = h ?? m, gorev = g == null ? null : GorevKisa(g), veri = h == null ? IbkbOrnek.BakiyeOnayPaket(d?.Donem, Kullanici) : null });
        }

        /// <summary>Carilere operasyon sorumlusu atama (tek / toplu; boş ad = atamayı kaldır).</summary>
        public class SorumluIstek : IbkbBakiyeSorumluIstek { public string Donem { get; set; } }
        [HttpPost("SorumluKaydet"), IgnoreAntiforgeryToken]
        public IActionResult SorumluKaydet([FromBody] SorumluIstek d)
        {
            var h = IbkbOrnek.BakiyeSorumluKaydet(d, Kullanici, out int n, out var atlanan);
            string m = (string.IsNullOrWhiteSpace(d?.Sorumlu) ? $"{n} carinin operasyon sorumlusu kaldırıldı" : $"{n} cari {d.Sorumlu.Trim()} sorumluluğuna verildi") + Atlanan(atlanan) + ".";
            return Json(new { success = h == null, message = h ?? m, veri = h == null ? IbkbOrnek.BakiyeOnayPaket(d?.Donem, Kullanici) : null });
        }

        /// <summary>Muhasebe görevi işlemleri (sekmedeki görev penceresi): duzeltildi · guncelle (yeniden ata / termin) · iptal. Onay ve iade Kaydet ucundan (operasyon sorumlusu) verilir.</summary>
        public class GorevIstek : IbkbGorevIstek { public string OnayDonem { get; set; } }
        [HttpPost("Gorev"), IgnoreAntiforgeryToken]
        public IActionResult Gorev([FromBody] GorevIstek d)
        {
            string islem = (d?.Islem ?? "").ToLowerInvariant();
            if (islem != "duzeltildi" && islem != "guncelle" && islem != "iptal") return Json(new { success = false, message = "Geçersiz işlem." });
            var h = IbkbOrnek.GorevKaydet(d, Kullanici, out var g);
            string m = islem == "duzeltildi" ? $"Görev Düzeltildi olarak işaretlendi; {g?.Atayan} onayı bekleniyor." : islem == "iptal" ? "Görev iptal edildi; bakiye yeniden onay bekliyor." : $"Görev güncellendi{(g != null && g.Bildirim != "" ? " · " + g.Bildirim : "")}.";
            return Json(new { success = h == null, message = h ?? m, gorev = g == null ? null : GorevKisa(g), veri = h == null ? IbkbOrnek.BakiyeOnayPaket(d?.OnayDonem, Kullanici) : null });
        }
    }
}
