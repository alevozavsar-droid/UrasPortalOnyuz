using System.Linq;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WebApplication3.Data;

namespace WebApplication3.Controllers
{
    /// <summary>
    /// STOK SAYIM RAPORU (8 Ara 2026) — Konsolide Stok Raporu ile bütünleşik kör sayım (Data/StokSayimBelge.cs).
    /// YETKİ: yetkili = portal yöneticisi (Yetki "A"). Personel yalnız kendisine açık sayımların KÖR görünümünü alır: sistem miktarı, önceki sayım, maliyet ve fark
    /// bu uçtan personele HİÇ gönderilmez (ekranın Excel / PDF çıktısı da aynı veriden üretildiği için onlarda da yoktur).
    /// </summary>
    [Authorize]
    [Route("StokSayim")]
    public class StokSayimController : Controller
    {
        string Kod => User?.Identity?.Name ?? "";
        string Kisi => OrnekVeri.KullaniciAdi(Kod);
        bool Yetkili => StokSayimBelge.Yetkili(Kod);

        [HttpGet(""), HttpGet("Index")]
        public IActionResult Index(string sekme)
        {
            ViewData["Title"] = "Stok Sayım Raporu"; ViewBag.Sekme = sekme ?? ""; ViewBag.Yetkili = Yetkili; ViewBag.Onayci = StokSayimBelge.KisiRolleri(Kisi).Count > 0;
            return View();
        }

        /// <summary>9 Ara 2026 — EL TERMİNALİ (kullanıcı: "Stok Sayım Raporu el terminali ile de sayılabilsin"): portal kabuğu olmayan, küçük ekrana göre sayım sayfası. Aynı veri ve aynı uçlar (Veri · Say · BarkodKaydet); kör sayım aynen.</summary>
        [HttpGet("Terminal")]
        public IActionResult Terminal() { ViewData["Title"] = "Stok Sayım · El Terminali"; ViewBag.Yetkili = Yetkili; return View(); }

        object Paket(bool ok, string mesaj)
        {
            bool y = Yetkili; string kisi = Kisi; var l = StokSayimBelge.Belgeler();
            // onay yetkilisi (portal yöneticisi olmayan): yalnız onay bekleyen ve onaylanmış sayımları görür; sistem miktarı, maliyet ve fark YALNIZ Üretim Direktörü rolüne gelir (9 Ara 2026, kullanıcı kararı: "Yalnız Üretim Direktörü") — Sevkiyat ve Muhasebe yalnız sayılan miktarı görür
            var roller = StokSayimBelge.KisiRolleri(kisi); bool onayci = roller.Count > 0, tam = y || roller.Contains(StokSayimBelge.RDirektor);
            return new
            {
                ok, mesaj, yetkili = y, kullanici = kisi, ambalajlar = StokSayimBelge.Ambalajlar().Select(a => new { kod = a.Kod, tip = a.Tip, netKg = a.NetKg, daraKg = a.DaraKg }), ambalajTipleri = StokSayimBelge.AmbalajTipleri, urunAmbalaj = FiyatUrunTanim.SayimAmbalajlari(),
                barkodlar = StokSayimBelge.Barkodlar().Select(x => new { barkod = x.Barkod, kod = x.Kod, giren = y ? x.Giren : null, zaman = y ? x.Zaman : (System.DateTime?)null }),
                // yetkili: bütün belgeler, bütün alanlar · personel: yalnız kendisine açık sayımlar, kör görünüm
                belgeler = y ? l.Select(b => StokSayimBelge.YetkiliGorunum(b, true)).ToList() : onayci ? l.Where(b => b.Durum == StokSayimBelge.BOnayda || b.Durum == StokSayimBelge.BOnayli).Select(b => StokSayimBelge.YetkiliGorunum(b, tam)).ToList() : null,
                onayci, kisitli = !y && onayci && !tam, roller, onayAsamalari = StokSayimBelge.OnayAsamalari, onayRolleri = y || onayci ? StokSayimBelge.OnayRolleri().Select(x => new { asama = x.Key, kisiler = x.Value }).ToList() : null,
                alislar = y ? StokSayimBelge.SonrakiAlislar() : null,
                sayimlar = l.Where(b => b.Durum == StokSayimBelge.BAcik && StokSayimBelge.Gorebilir(b, kisi, y)).Select(b => StokSayimBelge.PersonelGorunum(b, kisi)).ToList(),
                kapsam = y ? StokSayimBelge.Kapsam() : null,
                depolar = ((dynamic)StokSayimBelge.Kapsam()).depoListe,
                kullanicilar = y ? OrnekVeri.Kullanicilar.Select(k => k.Ad).Distinct().OrderBy(x => x).ToList() : null
            };
        }

        [HttpGet("Veri")]
        public IActionResult Veri() { Response.Headers["Cache-Control"] = "no-store"; StokSayimBelge.OtomatikEsitle();   /* 9 Ara 2026: Konsolide Stok Raporu'ndaki açık kalemler sayım listesine kendiliğinden düşer */ return Json(Paket(true, null)); }

        /// <summary>Yeni ürün eklerken stok kartı araması: yalnız kart kimliği (kod · ad · birim · tip); miktar yok.</summary>
        [HttpGet("Kartlar")]
        public IActionResult Kartlar() { Response.Headers["Cache-Control"] = "no-store"; return Json(((dynamic)StokSayimBelge.Kapsam()).kartlar); }

        [HttpPost("Baslat")]
        public IActionResult Baslat([FromBody] StokSayimBelge.BaslatIstek g)
        {
            if (!Yetkili) return Json(Paket(false, "Sayımı yalnız yetkili başlatabilir."));
            var (b, hata) = StokSayimBelge.Baslat(g, Kisi);
            return Json(Paket(hata == null, hata ?? $"{b.No} başlatıldı · {b.Satirlar.Count} satır."));
        }

        [HttpPost("Say")]
        public IActionResult Say([FromBody] StokSayimBelge.SayIstek g)
        {
            var (_, hata) = StokSayimBelge.Say(g, Kisi, Yetkili);
            return Json(Paket(hata == null, hata ?? "Sayım kaydedildi."));
        }

        [HttpPost("RolKaydet")]
        public IActionResult RolKaydet([FromBody] StokSayimBelge.RolIstek g)
        {
            if (!Yetkili) return Json(Paket(false, "Onay yetkililerini yalnız yetkili tanımlar."));
            var hata = StokSayimBelge.RolKaydet(g, Kisi);
            return Json(Paket(hata == null, hata ?? "Onay yetkilileri kaydedildi."));
        }

        [HttpPost("BarkodKaydet")]
        public IActionResult BarkodKaydet([FromBody] StokSayimBelge.BarkodIstek g)
        {
            var hata = StokSayimBelge.BarkodKaydet(g, Kisi, Yetkili);
            return Json(Paket(hata == null, hata ?? (string.IsNullOrWhiteSpace(g?.Kod) ? "Barkod eşlemesi silindi." : "Barkod eşlendi.")));
        }

        [HttpPost("Karar")]
        public IActionResult Karar([FromBody] StokSayimBelge.KararIstek g)
        {
            var (b, hata) = StokSayimBelge.Karar(g, Kisi, Yetkili); string m = "İşlem tamamlandı.";
            if (hata == null && g?.Islem == "onayla")
            {
                var son = b.Onaylar.LastOrDefault(); string sira = StokSayimBelge.OnayAsamalari.FirstOrDefault(a => !b.Onaylar.Any(o => o.Asama == a));
                m = b.Durum == StokSayimBelge.BOnayli ? $"{b.No} · üç onay tamamlandı, sayım kesinleşti." : $"{b.No} · {son?.Asama} onayı verildi; sıradaki onay: {sira}.";
            }
            return Json(Paket(hata == null, hata ?? m));
        }

        [HttpPost("AmbalajKaydet")]
        public IActionResult AmbalajKaydet([FromBody] StokSayimBelge.AmbalajIstek g)
        {
            if (!Yetkili) return Json(Paket(false, "Ambalaj tanımını yalnız yetkili girebilir."));
            var hata = StokSayimBelge.AmbalajKaydet(g, Kisi);
            return Json(Paket(hata == null, hata ?? "Ambalaj tanımı kaydedildi."));
        }
    }
}
