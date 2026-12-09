using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.Collections.Generic;
using System.Linq;
using WebApplication3.Data;

namespace WebApplication3.Controllers
{
    /// <summary>
    /// Finansal Mizan Raporu (/Rapor28) işlemleri — 7 Ara 2026: muavin (arama · Excel ekranda), yevmiye fişi, mükerrer / belirsiz kayıt kontrolü (kural tabanlı),
    /// ay sonu mizan bakiye onayı, mutabakat (müşteri · tedarikçi · departman; kayıt + mailto, gerçek posta yok) ve bağlı cariler. Veri ve kurallar: Data/MizanIslem.cs.
    /// </summary>
    [Authorize]
    public class MizanIslemController : Controller
    {
        string Kullanici => OrnekVeri.KullaniciAdi(User?.Identity?.Name ?? "");
        string Sirket(string db) => OrnekVeri.SirketAdi(string.IsNullOrEmpty(db) ? (Request.Cookies["SelectedDatabase"] ?? "DefaultConnection") : db);
        string Donem(string d) => MizanIslem.DonemGecerli(d) ? d : MizanIslem.VarsayilanDonem();

        public class MzIstek
        {
            public string Db { get; set; } public string Donem { get; set; } public string Kod { get; set; } public List<string> Kodlar { get; set; } public string Not { get; set; } public string Atanan { get; set; }
            public int Id { get; set; } public string Durum { get; set; } public string Mesaj { get; set; } public string EkIlgili { get; set; } public List<MzMutIstek> Kalemler { get; set; }
            public string MusteriKodu { get; set; } public string TedarikciKodu { get; set; }
            /// <summary>7 Ara 2026 ayrıntılı toplu gönderim ayarları (kanal, ekler, dönem, bakiye türü, alıcılar); Belge / Kime: önizlenen ek ve alıcı.</summary>
            public MzGonderim Gonderim { get; set; } public string Belge { get; set; } public string Kime { get; set; }
            /// <summary>Belge önizlemesinde işlem tipi görünümü (ayrı düzende "R" ya da "X").</summary>
            public string Gorunum { get; set; }
            /// <summary>7 Ara 2026 ay sonu onay akışı: hesap → sırayla onaylayacak kişiler; Karar: sıradaki adımın kararı ("Onay" | "İade").</summary>
            public List<MzAkisIstek> Akislar { get; set; } public string Karar { get; set; }
            /// <summary>8 Ara 2026 Departman Onayına Gönder ayarları: talep türü, öncelik, tamamlanma tarihi, belgeler.</summary>
            public MzOnayTalep Talep { get; set; }
            /// <summary>8 Ara 2026 yanıt işleme: karşı tarafın bildirdiği bakiye (bizim yönümüzle: + = cari borçlu) ve yanıtlayan kişi.</summary>
            public decimal? KarsiBakiye { get; set; } public string YanitKisi { get; set; }
        }

        [HttpGet] public IActionResult Muavin(string db, string hesapKodu) => Json(MizanIslem.MuavinVeri(MizanIslem.Ac(), hesapKodu));
        [HttpGet] public IActionResult Fis(string db, string hesapKodu, string yevNo) => Json(MizanIslem.Fis(MizanIslem.Ac(), Sirket(db), hesapKodu, yevNo));
        [HttpGet]
        public IActionResult Kontrol(string db, string hesapKodu)
        {
            var b = MizanIslem.Ac(); var l = MizanIslem.Kontrol(b, hesapKodu);
            return Json(new { success = true, hesapKodu = hesapKodu ?? "", mukerrer = l.Count(x => x.Tur == "Mükerrer"), belirsiz = l.Count(x => x.Tur == "Belirsiz"), tersBakiye = l.Count(x => x.Tur == "Ters Bakiye"), manuel = l.Count(x => x.Tur == "Manuel Kayıt"), incelenen = (string.IsNullOrWhiteSpace(hesapKodu) ? MizanIslem.Tum(b) : MizanIslem.Satirlar(b, hesapKodu)).Count, bulgular = l.Select(MizanIslem.BulguDto).ToList() });
        }
        /// <summary>8 Ara 2026 Manuel Kayıt Kontrolü: hesabın (boşsa bütün mizanın) manuel yevmiyeleri için sebep + Doğru / Yanlış / İncelenmeli (kural tabanlı).</summary>
        [HttpGet]
        public IActionResult ManuelKontrol(string db, string hesapKodu)
        {
            var l = MizanIslem.ManuelAnaliz(MizanIslem.Ac(), hesapKodu);
            return Json(new { success = true, hesapKodu = hesapKodu ?? "", incelenen = l.Count, dogru = l.Count(x => x.Sonuc == "Doğru"), yanlis = l.Count(x => x.Sonuc == "Yanlış"), incelenmeli = l.Count(x => x.Sonuc == "İncelenmeli"), satirlar = l.Select(MizanIslem.ManuelDto).ToList() });
        }
        [HttpGet]
        public IActionResult Veri(string db, string donem)
        {
            string s = Sirket(db); donem = Donem(donem); var b = MizanIslem.Ac();
            return Json(new { success = true, sirket = s, donem, donemAd = MizanIslem.DonemAd(donem), donemSonu = MizanIslem.DonemSonu(donem).ToString("yyyy-MM-dd"), donemler = MizanIslem.Donemler(), onay = MizanIslem.OnayVeri(b, s, donem, Kullanici), mutabakat = MizanIslem.MutabakatVeri(b, s, donem), bagli = MizanIslem.BagliVeri(b, s, donem), kisiler = IbkbOrnek.GorevKisilerListe(), kullanici = Kullanici });
        }
        IActionResult Sonuc((bool Ok, string Mesaj) r) => Json(new { success = r.Ok, message = r.Mesaj });
        /// <summary>Gönderim ayarı gelmediyse (eski çağrı): yalnız e-posta, güncel bakiye.</summary>
        static MzGonderim Gonderim(MzIstek i) => i.Gonderim ?? new MzGonderim { Kalemler = i.Kalemler ?? new List<MzMutIstek>(), Mesaj = i.Mesaj, EkIlgili = i.EkIlgili, Kanallar = new List<string> { "E-posta" }, DonemTur = "guncel" };
        [HttpPost] public IActionResult Onayla([FromBody] MzIstek i) => i == null ? Sonuc((false, "Geçersiz istek.")) : Sonuc(MizanIslem.Onayla(MizanIslem.Ac(), Sirket(i.Db), i.Donem, i.Kodlar, i.Not, Kullanici));
        [HttpPost] public IActionResult OnayDuzeltme([FromBody] MzIstek i) => i == null ? Sonuc((false, "Geçersiz istek.")) : Sonuc(MizanIslem.DuzeltmeIste(MizanIslem.Ac(), Sirket(i.Db), i.Donem, i.Kod, i.Atanan, i.Not, Kullanici));
        [HttpPost] public IActionResult OnayGonder([FromBody] MzIstek i) => i == null ? Sonuc((false, "Geçersiz istek.")) : Sonuc(MizanIslem.OnayGonder(MizanIslem.Ac(), Sirket(i.Db), i.Donem, i.Akislar, i.Not, Kullanici, i.Talep));
        [HttpPost] public IActionResult OnayAdim([FromBody] MzIstek i) => i == null ? Sonuc((false, "Geçersiz istek.")) : Sonuc(MizanIslem.OnayAdim(MizanIslem.Ac(), Sirket(i.Db), i.Donem, i.Kod, i.Karar, i.Not, Kullanici));
        [HttpPost] public IActionResult OnayGeriAl([FromBody] MzIstek i) => i == null ? Sonuc((false, "Geçersiz istek.")) : Sonuc(MizanIslem.OnayGeriAl(Sirket(i.Db), i.Donem, i.Kod, i.Not, Kullanici));
        [HttpPost]
        public IActionResult MutabakatHazirla([FromBody] MzIstek i)
        {
            if (i == null) return Sonuc((false, "Geçersiz istek.")); var r = MizanIslem.MutabakatHazirla(MizanIslem.Ac(), Sirket(i.Db), i.Donem, Gonderim(i), Kullanici, Kok);
            return Json(new { success = r.Ok, message = r.Mesaj, sonuclar = r.Sonuc });
        }
        [HttpPost] public IActionResult MutabakatHazirlik([FromBody] MzIstek i) => i == null ? Sonuc((false, "Geçersiz istek.")) : Json(MizanIslem.MutabakatHazirlik(MizanIslem.Ac(), Sirket(i.Db), Donem(i.Donem), Gonderim(i), Kullanici));
        [HttpPost] public IActionResult MutabakatBelge([FromBody] MzIstek i) => i == null ? Sonuc((false, "Geçersiz istek.")) : Json(MizanIslem.MutabakatBelge(MizanIslem.Ac(), Sirket(i.Db), Donem(i.Donem), i.Kod, i.Kime, i.Belge, Gonderim(i), Kullanici, i.Gorunum ?? ""));
        [HttpPost] public IActionResult MutabakatDurum([FromBody] MzIstek i) => i == null ? Sonuc((false, "Geçersiz istek.")) : Sonuc(MizanIslem.MutabakatDurum(i.Id, i.Durum, i.Not, Kullanici, i.KarsiBakiye, i.YanitKisi));
        /// <summary>8 Ara 2026: departman onayına eklenen belgenin hesap bazında içeriği (ön izleme ve görevdeki belge bağlantısı).</summary>
        [HttpGet] public IActionResult OnayBelge(string db, string donem, string kod, string belge) => Json(MizanIslem.OnayBelge(MizanIslem.Ac(), Sirket(db), Donem(donem), kod, belge));
        [HttpGet] public IActionResult MutabakatArsiv(string db, string kod) => Json(MizanIslem.MutabakatArsiv(MizanIslem.Ac(), Sirket(db), kod));
        // ---- 8 Ara 2026: yanit sayfasi (portal girisi istemez; yalniz mesajdaki anahtarla acilir). GET secimi hazir getirir, yanit POST ile kaydolur.
        string Kok => (System.Environment.GetEnvironmentVariable("PORTAL_DIS_ADRES") ?? $"{Request.Scheme}://{Request.Host}").TrimEnd('/');
        [HttpGet, AllowAnonymous]
        public IActionResult MutabakatYanit(string k, string y, string d, string ok)
        {
            var m = MizanIslem.YanitSayfa(k); if (m == null) return NotFound("Mutabakat yanıt bağlantısı geçersiz.");
            m.Secim = y == "d" ? "d" : y == "m" ? "m" : ""; m.Degistir = d == "1"; m.Tamam = ok == "1";
            Response.Headers["Cache-Control"] = "no-store"; Response.Headers["X-Robots-Tag"] = "noindex, nofollow";
            return View("~/Views/Rapor28/MutabakatYanit.cshtml", m);
        }
        [HttpPost, AllowAnonymous, IgnoreAntiforgeryToken]
        public IActionResult MutabakatYanit([FromForm] string k, [FromForm] string sonuc, [FromForm] string karsi, [FromForm] string yon, [FromForm] string aciklama, [FromForm] string kisi)
        {
            var r = MizanIslem.YanitIsle(k, sonuc, karsi, yon, aciklama, kisi);
            if (r.Ok) return Redirect("/MizanIslem/MutabakatYanit?k=" + System.Uri.EscapeDataString(k ?? "") + "&ok=1");
            var m = MizanIslem.YanitSayfa(k); if (m == null) return NotFound("Mutabakat yanıt bağlantısı geçersiz.");
            m.Secim = sonuc == "d" ? "d" : sonuc == "m" ? "m" : ""; m.Degistir = true; m.Hata = r.Mesaj; m.YanitAciklama = aciklama ?? ""; m.YanitKisi = kisi ?? "";
            return View("~/Views/Rapor28/MutabakatYanit.cshtml", m);
        }
        [HttpPost] public IActionResult BagliKontrol([FromBody] MzIstek i) => i == null ? Sonuc((false, "Geçersiz istek.")) : Sonuc(MizanIslem.BagliKontrol(MizanIslem.Ac(), Sirket(i.Db), i.Donem, i.MusteriKodu, i.TedarikciKodu, i.Not, Kullanici));
        [HttpPost] public IActionResult BagliBagla([FromBody] MzIstek i) => i == null ? Sonuc((false, "Geçersiz istek.")) : Sonuc(MizanIslem.BagliBagla(i.MusteriKodu, i.TedarikciKodu, Kullanici));
    }
}
