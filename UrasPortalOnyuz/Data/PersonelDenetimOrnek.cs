// ============================================================
// İK DENETİM — BULGU İŞARETLERİ (10 Ara 2026, kullanıcı: "İK Denetim sekmesi daha dinamik olmalı, ben sorun yok işaretleyebilmeliyim")
//   Konsolide İK Paneli › İK Denetim'deki her bulgu (dönem | kişi | kontrol) "Sorun Yok" ya da "İnceleniyor" işaretlenebilir, açıklama yazılabilir.
//   İşaret herkes için ortaktır (İşten Çıkış ortak işaretleri gibi); kim, ne zaman işaretlediği saklanır.
//   Kayıtlar bellekte; kalıcı günlük tipi "denetim" (PersonelMaliyetKalici) → yeniden başlatınca aynı sırayla uygulanır.
//   İşaret hiçbir hesaba girmez: bordro, Genel Maliyet ve ödeme kayıtlarına dokunmaz; yalnız denetim ekranındaki açık bulgu sayısını ve toplamları etkiler.
// ============================================================
using System;
using System.Collections.Generic;
using System.Linq;

namespace WebApplication3.Data
{
    /// <summary>Ekrandan gelen işaret (ve kalıcı günlük satırı): Anahtarlar = "dönem|kişi|kontrol"; Durum = "Sorun Yok" · "İnceleniyor" · "" (işareti kaldır, bulgu Açık).</summary>
    public class PdIstek { public string Donem { get; set; } public List<string> Anahtarlar { get; set; } public string Durum { get; set; } public string Not { get; set; } }

    public static class PersonelDenetimOrnek
    {
        public static readonly object Kilit = new object();
        public static readonly string[] Durumlar = { "Sorun Yok", "İnceleniyor" };
        private class Isaret { public string Durum; public string Not; public string Kisi; public DateTime Zaman; }
        private static readonly Dictionary<string, Isaret> _isaret = new Dictionary<string, Isaret>(StringComparer.Ordinal);

        /// <summary>İşaretleri yazar. Hata metni döner (null = başarılı); degisen = işlenen anahtar sayısı.</summary>
        public static string Kaydet(PdIstek d, string kisi, out int degisen, DateTime? zaman = null)   // zaman: kalıcı günlükten yeniden uygularken kaydın asıl zamanı
        {
            degisen = 0; if (d == null) return "Veri yok.";
            string durum = (d.Durum ?? "").Trim(), not = (d.Not ?? "").Trim();
            if (durum.Length > 0 && !Durumlar.Contains(durum)) return "Geçersiz durum.";
            if (not.Length > 300) not = not.Substring(0, 300);
            var anahtarlar = (d.Anahtarlar ?? new List<string>()).Select(a => (a ?? "").Trim()).Where(a => a.Length > 0).Distinct().ToList();
            if (anahtarlar.Count == 0) return "İşaretlenecek bulgu yok.";
            if (anahtarlar.Any(a => a.Length > 160 || a.Count(c => c == '|') != 2)) return "Bulgu anahtarı geçersiz.";
            lock (Kilit)
            {
                foreach (var a in anahtarlar)
                {
                    if (durum.Length == 0) { if (_isaret.Remove(a)) degisen++; }
                    else { _isaret[a] = new Isaret { Durum = durum, Not = not, Kisi = kisi ?? "", Zaman = zaman ?? DateTime.Now }; degisen++; }
                }
            }
            return null;
        }
        /// <summary>Ekran paketi: seçili dönemin işaretleri (anahtar → durum, not, işaretleyen, zaman).</summary>
        public static object Paket(string donem)
        {
            string on = (donem ?? "") + "|";
            lock (Kilit) return _isaret.Where(x => x.Key.StartsWith(on, StringComparison.Ordinal)).ToDictionary(x => x.Key, x => (object)new { durum = x.Value.Durum, not = x.Value.Not, kisi = x.Value.Kisi, zaman = x.Value.Zaman.ToString("dd.MM.yyyy HH:mm") });
        }
    }
}
