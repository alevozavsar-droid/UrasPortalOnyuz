// ============================================================
// VERGİ VE SGK RAPORU — YÖNETİM EKRANLARI (1 Ara 2026; değerlendirme sonrası kullanıcı: "hepsini sıra ile yap")
//   vergi-raporu-pano.js'ten SONRA yüklenir; sunucu tarafı Data/VergiRaporYonetim.cs ve Data/VergiRaporGorev.cs.
//   · Ayarlar alt sekmeleri: Sorumlular Ve Oranlar (+ gecikme zammı oran tarihçesi) · Yetkiler Ve Kilitler · Şirketler (raporda gizle, ödeyen şirket, Nakit Akış'a otomatik öneri) · Uygulanma · Muhasebe Hesapları · Resmi Tatiller · Örnek Veri
//   · Kontrol Listesi alt görünümleri: Kontrol Listesi (+ dönem kilidi) · Görevler (ata / tamamla / iptal / e-posta taslağı / vade görevlerini üret) · Banka Eşleştirme (banka çıkışı → açık borç önerisi, onayla işlenir)
//   · Toplu ödeme: Vergi Detayı ve Taksit Planı'nda seçili satırların kalan borcu tek tarih / kanal ile kapatılır
//   · Ödemeler › Grup İçi: başka şirketin / carinin ödediği vergi borçları (kim adına, kim ödedi)
//   · Uzun sayfalar: Vergi Planlama alt sekmeleri (+ Bütçe buraya taşındı) · Yapılandırmalar (+ Geçmiş Dönem Borçları buraya taşındı) · Hesaplama'da kayıtlı hesaplamalar kısaltılmış liste
//   Sekme birleştirmede hiçbir bilgi silinmedi; Bütçe ve Geçmiş Dönem aynı içerikle alt sekme oldu (eski adresler ?sekme=butce / ?sekme=gecmis yeni yerine yönlenir).
// ============================================================
(() => {
  'use strict';
  const VR = window.VergiRaporu; if (!VR || !VR.altSekme) return;
  const { $, $$, esc, tl, tlM, trh, zmn, yuvarla, topla, kisa, kisi, kart, tabloHtml, ac, penAc, penKapat, penDetay, gonder, mesaj, sayiOku, uy, AYLAR, AY12, BUGUN, gunFark, odemeler } = VR;
  const TR = 'tr-TR', NB = ' ', tire = '<span class="text-muted">—</span>';
  const alt = t => `<small class="vr-alt">${t}</small>`;
  const Y = () => (VR.SON && VR.SON.yonetim) || {};
  const nakitAdlar = () => VR.NAKIT_SIRKET.map(x => (x && (x.ad || x.Ad)) || x);
  // Bütçe ve Geçmiş Dönem sekme düğmeleri kaldırılır (içerik alt sekmeye taşındı)
  ['butce', 'gecmis'].forEach(p => { const b = $(`#vrSekmeler button[data-p="${p}"]`); if (b) b.remove(); });
  /** konuk sekmenin iç kabı: yoksa (ev sahibi sekme yeniden çizilirken silindiyse) yeniden kurulur */
  const konukKap = (id, ev) => { let g = document.getElementById('vrP-' + id); if (!g) { g = document.createElement('div'); g.id = 'vrP-' + id; } ev.appendChild(g); return g; };
  const serit = (anahtar, gruplar, secili) => `<div class="vr-sekme vr-alt-sekme" data-altk="${anahtar}">${gruplar.map(g => `<button type="button" data-alt="${anahtar}:${g.k}" class="${g.k === secili ? 'aktif' : ''}">${esc(g.ad)}</button>`).join('')}</div>`;

  // ---------- VERGİ PLANLAMA: alt sekmeler + Bütçe ----------
  const PLAN_G = [{ k: 'kdv', ad: 'KDV Sıfırlama', bas: ['KDV Nasıl Sıfırlanır'] }, { k: 'mahsup', ad: 'Mahsup İmkânı', bas: ['Mahsup İmkânı'] }, { k: 'kv', ad: 'Geçici / Kurumlar Vergisi', bas: ['Geçici / Kurumlar Vergisi'] }, { k: 'gecikme', ad: 'Gecikme Maliyeti', bas: ['Gecikme Maliyeti'] }, { k: 'tesvik', ad: 'SGK Teşvikleri', bas: ['SGK Teşvikleri'] }, { k: 'butce', ad: 'Bütçe', bas: ['\u0000'] }];
  const eskiPlan = VR.sekmeler.plan, eskiButce = VR.sekmeler.butce;
  VR.sekmeler.plan = () => {
    const p = $('#vrP-plan');
    if (VR.altSecili('plan') === 'butce') { p.innerHTML = serit('plan', PLAN_G, 'butce'); konukKap('butce', p); $('#vrKpi').style.display = 'none'; eskiButce(); return; }
    eskiPlan(); VR.altSekme(p, 'plan', PLAN_G);
  };
  VR.sekmeler.butce = () => { VR.altSec('plan', 'butce'); VR.sekme('plan'); };   // eski adres: ?sekme=butce

  // ---------- YAPILANDIRMALAR: + Geçmiş Dönem Borçları ----------
  const YAP_G = [{ k: 'yap', ad: 'Yapılandırmalar' }, { k: 'gecmis', ad: 'Geçmiş Dönem Borçları' }];
  VR.sekmeler.yap = () => {
    const p = $('#vrP-yap');
    if (VR.altSecili('yap') === 'gecmis') { p.innerHTML = serit('yap', YAP_G, 'gecmis'); konukKap('gecmis', p); VR.cizGecmis(); return; }
    VR.cizYap(); p.insertAdjacentHTML('afterbegin', serit('yap', YAP_G, 'yap'));
  };
  VR.sekmeler.gecmis = () => { VR.altSec('yap', 'gecmis'); VR.sekme('yap'); };   // eski adres: ?sekme=gecmis

  // ---------- HESAPLAMA: kayıtlı hesaplamalar kısaltılmış liste ----------
  let hesapTum = false; const eskiHesap = VR.sekmeler.hesap;
  VR.sekmeler.hesap = () => {
    eskiHesap(); const k = $$('#vrP-hesap .vr-kart').find(x => /^Kayıtlı Hesaplamalar/.test((x.querySelector('.vr-kart-b .b') || {}).textContent || '')); if (!k) return;
    const satir = $$('tbody tr', k); if (satir.length <= 25) return;
    if (!hesapTum) satir.slice(25).forEach(tr => { tr.style.display = 'none'; });
    k.querySelector('.vr-kart-b').insertAdjacentHTML('beforeend', `<span class="sag"><button type="button" class="vr-dgm" data-hesaptum>${hesapTum ? 'Yalnız Son 25 Kaydı Göster' : `Tümünü Göster · ${satir.length.toLocaleString(TR)}`}</button></span>`);
  };
  VR.disaOnce = () => { if (VR.aktif === 'hesap' && !hesapTum) { hesapTum = true; VR.ciz(); } };   // dışa aktarma ekrandaki tabloyu okur: kısaltılmış liste önce açılır

  // ---------- AYARLAR ----------
  let OR = null, orSon = null;   // oran tarihçesi taslağı
  const eskiAyar = VR.sekmeler.ayar;
  function yetkiKart() {
    const y = Y(), kisiler = (VR.EK.kullanicilar || []).slice(); (y.yetkiler || []).forEach(x => { if (!kisiler.includes(x.kisi)) kisiler.push(x.kisi); });
    const kol = [{ k: 'k', ad: 'Kullanıcı', v: x => x, s: 'ad' }, { k: 'r', ad: 'Rapor Rolü', v: x => ((y.yetkiler || []).find(a => a.kisi === x) || {}).rol || '', h: x => { const rol = ((y.yetkiler || []).find(a => a.kisi === x) || {}).rol || ''; return `<select class="vr-gir" data-yetki="${esc(x)}"><option value="">— Tanımsız</option>${(y.roller || []).map(r => `<option${r === rol ? ' selected' : ''}>${esc(r)}</option>`).join('')}</select>`; } }];
    return kart('Yetkiler', y.yetkiTanimli ? `${(y.yetkiler || []).length} Tanım · Listede Olmayan Kullanıcı Yalnız Görüntüler` : 'Tanım Yok · Herkes Tam Yetkili (Portalda Bakış Yetkisi Olanlar Hariç)', tabloHtml(null, kol, kisiler, null)
      + `<div class="vr-rol-bilgi">${[['Yönetici', 'Her İşlem + Ayarlar, Yetkiler, Dönem Kilidi, Kayıt Silme, Örnek Veri'], ['Giriş ve Onay', 'Tahakkuk, Ödeme, Belge, Hesaplama Girişi + Kayıt Ve Belge Onayı'], ['Giriş', 'Tahakkuk, Ödeme, Belge, Hesaplama, Bütçe, Mutabakat Girişi'], ['Onay', 'Yalnız Kayıt Ve Belge Onayı'], ['Görüntüleme', 'Yalnız Okur']].map(r => `<span><b>${r[0]}</b> ${r[1]}</span>`).join('')}</div>`,
      { sag: '<button type="button" class="vr-dgm acik" data-is="yetki-kaydet"><i class="fas fa-floppy-disk"></i>Yetkileri Kaydet</button>' });
  }
  function kilitKart() {
    const kol = [{ k: 'a', ad: 'Rapor Ayı', v: a => a, h: a => `${AYLAR[a - 1]} ${VR.yil}`, s: 'ad' }, { k: 'd', ad: 'Durum', v: a => VR.kilitli(VR.yil, a) ? 0 : 1, h: a => VR.kilitli(VR.yil, a) ? '<span class="vr-rz gecikmis"><i class="fas fa-lock"></i> Kilitli</span>' : '<span class="vr-rz kapandi">Açık</span>' },
      { k: 'k', ad: 'Kilitleyen', v: a => (VR.kilitli(VR.yil, a) || {}).kilitleyen || '', h: a => { const k = VR.kilitli(VR.yil, a); return k ? kisi(k.kilitleyen, k.zaman) : tire; } },
      { k: 'i', ad: '', v: () => '', h: a => `<button type="button" class="vr-dgm" data-is="donem-kilit" data-ay="${a}">${VR.kilitli(VR.yil, a) ? '<i class="fas fa-lock-open"></i>Kilidi Aç' : '<i class="fas fa-lock"></i>Kilitle'}</button>` }];
    return kart('Dönem Kilitleri', `${VR.yil} · Kilitli Ayda Tahakkuk, Silme Ve Belge Değişikliği Kapanır; Ödeme Ve Dekont Eklenebilir`, tabloHtml(null, kol, AY12, null));
  }
  function sirketKart() {
    const y = Y(), tum = y.tumSirketler || VR.SIRKET, nakit = nakitAdlar(), ayar = s => (y.sirketAyar || []).find(a => a.sirket === s) || {}, say = (s, ornek) => VR.VT.kayitlar.filter(k => k.sirket === s && !!k.ornek === ornek).length;
    const kol = [{ k: 's', ad: 'Şirket', v: s => s, s: 'ad' }, { k: 'g', ad: 'Gerçek Kayıt', v: s => say(s, false), h: s => say(s, false).toLocaleString(TR) }, { k: 'o', ad: 'Örnek Kayıt', v: s => say(s, true), h: s => say(s, true).toLocaleString(TR) },
      { k: 'n', ad: 'Nakit Akış Planlama', v: s => nakit.includes(s) ? 0 : 1, h: s => nakit.includes(s) ? '<span class="vr-rz kapandi">Tanımlı</span>' : '<span class="vr-rz acik">Tanımlı Değil</span>' },
      { k: 'od', ad: 'Ödeyen Şirket (Nakit Akış)', v: s => ayar(s).odeyen || '', h: s => `<select class="vr-gir" data-sodeyen="${esc(s)}"><option value="">${nakit.includes(s) ? 'Kendisi' : '— Seçilmedi'}</option>${nakit.filter(n => n !== s).map(n => `<option${n === ayar(s).odeyen ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>` },
      { k: 'gz', ad: 'Raporda Gizle', v: s => ayar(s).gizle ? 0 : 1, h: s => `<input type="checkbox" data-sgizle="${esc(s)}"${ayar(s).gizle ? ' checked' : ''}${say(s, false) ? ' disabled title="Gerçek kaydı olan şirket gizlenemez"' : ''}>` }];
    return kart('Şirketler', `${tum.length} Şirket · ${tum.filter(s => ayar(s).gizle).length} Gizli · Ödeyen Şirket: Nakit Akış'a Gönderirken Kullanılır`, tabloHtml(null, kol, tum, null),
      { sag: `<label class="vr-tum" title="Açıkken her kayıt işleminden sonra açık gerçek borçlar Nakit Akış Planlama › Planlı Ödemeler'e önerilir (orada onaylanınca rapora geçer)"><input type="checkbox" id="vrNakitOto"${y.nakitOtomatik ? ' checked' : ''}>Nakit Akış'a Otomatik Öner</label><button type="button" class="vr-dgm acik" data-is="sirket-kaydet"><i class="fas fa-floppy-disk"></i>Şirket Tanımlarını Kaydet</button>` });
  }
  function oranKart() {
    if (orSon !== VR.SON || !OR) { orSon = VR.SON; OR = (Y().oranlar || []).map(o => ({ baslangic: o.baslangic, oran: String(o.oran).replace('.', ',') })); }
    const satir = OR.map((o, i) => `<tr><td><input type="date" class="vr-gir" data-or="${i}" data-a="baslangic" value="${esc(o.baslangic)}"></td><td><input class="vr-gir sayi" data-or="${i}" data-a="oran" value="${esc(o.oran)}" inputmode="decimal" placeholder="0,00" style="text-align:center"></td><td><button type="button" class="vr-sil" data-is="oran-sil" data-i="${i}" title="Satırı sil"><i class="fas fa-xmark"></i></button></td></tr>`).join('');
    return kart('Gecikme Zammı Oran Tarihçesi', OR.length ? `${OR.length} Dönem · Her Gün Kendi Döneminin Oranıyla Hesaplanır` : 'Tanım Yok · Tek Oran Kullanılır (Üstteki Alan)', `<table class="vr-tablo" data-dinamik="kapali"><thead><tr><th>Geçerlilik Başlangıcı</th><th>Aylık Oran %</th><th></th></tr></thead><tbody>${satir || '<tr><td colspan="3" class="vr-bos">Oran dönemi girilmedi.</td></tr>'}</tbody></table>`,
      { sag: '<button type="button" class="vr-dgm" data-is="oran-ekle"><i class="fas fa-plus"></i>Dönem Ekle</button><button type="button" class="vr-dgm acik" data-is="oran-kaydet"><i class="fas fa-floppy-disk"></i>Oranları Kaydet</button>' });
  }
  const AYAR_G = [{ k: 'tanim', ad: 'Sorumlular Ve Oranlar', bas: ['Sorumlular Ve Oranlar', 'Gecikme Zammı Oran Tarihçesi'] }, { k: 'yetki', ad: 'Yetkiler Ve Kilitler', bas: ['Yetkiler', 'Dönem Kilitleri'] }, { k: 'sirket', ad: 'Şirketler', bas: ['Şirketler'] }, { k: 'uygulama', ad: 'Uygulanma', bas: ['Şirkette Uygulanır Mı?'] },
    { k: 'hesap', ad: 'Muhasebe Hesapları', bas: ['Muhasebe Hesapları', 'Şirket Alt Hesapları'] }, { k: 'tatil', ad: 'Resmi Tatiller', bas: ['Resmi Tatiller'] }, { k: 'ornek', ad: 'Örnek Veri', bas: ['Örnek Veri'] }];
  VR.sekmeler.ayar = () => {
    eskiAyar(); const p = $('#vrP-ayar'), ilk = p.querySelector('.vr-kart');
    if (ilk) ilk.insertAdjacentHTML('afterend', oranKart() + yetkiKart() + kilitKart() + sirketKart()); else p.insertAdjacentHTML('beforeend', oranKart() + yetkiKart() + kilitKart() + sirketKart());
    VR.altSekme(p, 'ayar', AYAR_G);
  };
  VR.islemler['yetki-kaydet'] = async () => { const l = $$('#vrP-ayar select[data-yetki]').filter(s => s.value).map(s => ({ kisi: s.dataset.yetki, rol: s.value })); if (!l.length && Y().yetkiTanimli && !window.confirm('Bütün yetki tanımları kaldırılacak; herkes yeniden tam yetkili olacak. Devam edilsin mi?')) return; await gonder('YetkiKaydet', { yetkiler: l }); };
  VR.islemler['donem-kilit'] = async el => { const ay = +el.dataset.ay, k = VR.kilitli(VR.yil, ay); if (window.confirm(k ? `${AYLAR[ay - 1]} ${VR.yil} rapor ayının kilidi açılsın mı?` : `${AYLAR[ay - 1]} ${VR.yil} rapor ayı kilitlensin mi?\nKilitli ayda tahakkuk düzeltme, silme ve kaynak belge değişikliği yapılamaz; ödeme ve dekont eklenebilir.`)) await gonder('DonemKilitle', { yil: VR.yil, ay, kilitle: !k }); };
  VR.islemler['sirket-kaydet'] = async () => { const tum = Y().tumSirketler || VR.SIRKET, oku = (a, s) => $$(`#vrP-ayar [${a}]`).find(x => x.getAttribute(a) === s); await gonder('SirketAyarKaydet', { satirlar: tum.map(s => ({ sirket: s, gizle: !!(oku('data-sgizle', s) || {}).checked, odeyen: (oku('data-sodeyen', s) || {}).value || '' })), nakitOtomatik: !!($('#vrNakitOto') || {}).checked }); };
  VR.islemler['oran-ekle'] = async () => { OR.push({ baslangic: OR.length ? BUGUN : '', oran: '' }); VR.ciz(); };
  VR.islemler['oran-sil'] = async el => { OR.splice(+el.dataset.i, 1); VR.ciz(); };
  VR.islemler['oran-kaydet'] = async () => { const l = OR.map(o => ({ baslangic: o.baslangic, oran: sayiOku(o.oran) })); if (l.some(o => !o.baslangic || o.oran == null || Number.isNaN(o.oran))) { mesaj('warning', 'Her oran döneminde başlangıç tarihi ve oran girilmeli.'); return; } if (await gonder('OranKaydet', { oranlar: l })) OR = null; };
  VR.girdi.push(el => { if (el.dataset.or !== undefined && OR && OR[+el.dataset.or]) { OR[+el.dataset.or][el.dataset.a] = el.value; return true; } return false; });

  // ---------- KONTROL LİSTESİ: + dönem kilidi · Görevler · Banka Eşleştirme ----------
  let kAlt = 'liste', gorevTum = false, BANKA = null, bankaSon = null;
  const K_G = [{ k: 'liste', ad: 'Kontrol Listesi' }, { k: 'gorev', ad: 'Görevler' }, { k: 'banka', ad: 'Banka Eşleştirme' }];
  const eskiKontrol = VR.sekmeler.kontrol;
  const gorevler = () => (VR.SON && VR.SON.gorevler) || [];
  const gorevEposta = g => `mailto:?subject=${encodeURIComponent(`[Vergi / SGK Görevi] ${g.konu} · termin ${trh(g.termin)}`)}&body=${encodeURIComponent(`Merhaba ${g.atanan},\n\n${g.konu}\n${[g.sirket, g.yukumluluk, g.donem].filter(Boolean).join(' · ')}\n\n${g.aciklama || ''}\n\nTermin: ${trh(g.termin)}\nGörev: ${location.origin}/VergiRaporu?sekme=kontrol\n\n${g.atayan}`)}`;
  function cizGorev() {
    const l = gorevler().filter(g => gorevTum || g.durum === 'Açık'), acikSay = gorevler().filter(g => g.durum === 'Açık').length, geciken = gorevler().filter(g => g.durum === 'Açık' && g.termin && g.termin < BUGUN).length;
    const kol = [{ k: 'd', ad: 'Durum', v: g => g.durum, h: g => `<span class="vr-rz ${g.durum === 'Açık' ? (g.termin && g.termin < BUGUN ? 'gecikmis' : 'acik') : g.durum === 'Tamamlandı' ? 'kapandi' : 'yok'}">${g.durum === 'Açık' && g.termin && g.termin < BUGUN ? 'Gecikti' : g.durum}</span>` },
      { k: 'k', ad: 'Görev', v: g => g.konu, h: g => (g.kayitId ? `<a class="vr-git" data-ac="${ac(() => penDetay('k' + g.kayitId))}" title="Tıklayınca bağlı vergi kaydı">${esc(g.konu)}</a>` : esc(g.konu)) + alt(esc([g.sirket, g.yukumluluk, g.donem].filter(Boolean).join(' · ')) + (g.otomatik ? ' · Vade Uyarısından' : '')), s: 'kir' },
      { k: 'ac', ad: 'Açıklama', v: g => g.aciklama || '', h: g => g.aciklama ? esc(g.aciklama) : tire, s: 'kir' }, { k: 'at', ad: 'Atanan', v: g => g.atanan, s: 'ad' },
      { k: 't', ad: 'Termin', v: g => g.termin || '', h: g => g.termin ? trh(g.termin) + (g.durum === 'Açık' ? alt(gunFark(g.termin) < 0 ? -gunFark(g.termin) + ' Gün Geçti' : gunFark(g.termin) + ' Gün Kaldı') : '') : tire },
      { k: 'ay', ad: 'Atayan', v: g => g.atayan, h: g => kisi(g.atayan, g.zaman) }, { k: 'kp', ad: 'Kapanış', v: g => g.kapanis || '', h: g => g.kapanis ? kisi(g.kapatan, g.kapanis) : tire },
      { k: 'i', ad: '', v: () => '', h: g => g.durum === 'Açık' ? `<button type="button" class="vr-dgm ana" data-is="gorev-islem" data-i="tamamla" data-o="${g.id}"><i class="fas fa-check"></i>Tamamla</button> <a class="vr-dgm" href="${esc(gorevEposta(g))}" title="Posta uygulamasında hazır konu ve metinle açılır (portal e-posta göndermez)"><i class="fas fa-envelope"></i>E-Posta</a> <button type="button" class="vr-sil" data-is="gorev-islem" data-i="iptal" data-o="${g.id}" title="Görevi iptal et"><i class="fas fa-xmark"></i></button>` : `<button type="button" class="vr-dgm" data-is="gorev-islem" data-i="yenidenAc" data-o="${g.id}">Yeniden Aç</button>` }];
    const dgm = `<label class="vr-tum"><input type="checkbox" data-gorevtum${gorevTum ? ' checked' : ''}>Kapananları Da Göster</label><button type="button" class="vr-dgm" data-is="gorev-uret" title="Sorumlusu tanımlı yükümlülüklerde vadesi geçmiş ya da 7 gün içinde gelen açık gerçek kayıtlar için sorumluya görev açar"><i class="fas fa-wand-magic-sparkles"></i>Vade Görevlerini Üret</button><button type="button" class="vr-dgm acik" data-is="gorev-ata"><i class="fas fa-plus"></i>Görev Ata</button>`;
    return kart('Görevler', `${acikSay} Açık · ${geciken} Termini Geçmiş · Atanan Portal Mesajıyla Bilgilendirilir`, tabloHtml('gorev', kol, l, null, { ex: 'Görevler' }), { tam: true, sag: dgm });
  }
  function cizBanka() {
    if (bankaSon !== VR.SON) { bankaSon = VR.SON; BANKA = null; fetch('/VergiRaporu/BankaAdaylari').then(r => r.json()).then(j => { BANKA = j; if (VR.aktif === 'kontrol' && kAlt === 'banka') VR.ciz(); }).catch(() => { BANKA = { hata: 'Banka hareketleri okunamadı.', satirlar: [] }; if (VR.aktif === 'kontrol' && kAlt === 'banka') VR.ciz(); }); }
    if (!BANKA) return kart('Banka Eşleştirme', 'Banka Hareketleri Okunuyor…', '<div class="vr-bos">Okunuyor…</div>');
    const l = (BANKA.satirlar || []).filter(h => uy('sirket', h.sirket)), eslesen = l.filter(h => h.adaylar.length);
    const aday = (h, a) => `${esc(a.sirket)} · ${esc(a.yuk)} · ${esc(a.donem)}`, farkli = a => a.tutarUyar ? '' : ' <span class="vr-rz acik" title="Hareket tutarı ile kalan borç farklı; yalnız açıklamadaki yükümlülük / dönem uyuyor">Tutar Farklı</span>';
    const kol = [{ k: 't', ad: 'Tarih', v: h => h.tarih, h: h => trh(h.tarih) }, { k: 's', ad: 'Şirket', v: h => h.sirket, s: 'ad' }, { k: 'b', ad: 'Banka / Hesap', v: h => h.banka, h: h => esc(h.banka) + alt(esc(h.hesap)), s: 'kir' },
      { k: 'a', ad: 'Açıklama', v: h => h.aciklama, h: h => esc(h.aciklama) + alt(esc(h.karsi) + ' · ' + esc(h.no)), s: 'kir' }, { k: 'tu', ad: 'Tutar', v: h => h.tutar, h: h => `<b>${tl(h.tutar)}</b>` },
      { k: 'o', ad: 'Önerilen Kayıt', v: h => h.adaylar.length ? -h.adaylar[0].puan : 1, h: h => !h.adaylar.length ? '<span class="vr-rz yok">Eşleşen Açık Borç Yok</span>' : h.adaylar.length === 1 ? `<a class="vr-git" data-ac="${ac(() => penDetay('k' + h.adaylar[0].kayitId))}">${aday(h, h.adaylar[0])}</a>${farkli(h.adaylar[0])}` + alt(`Kalan ${tlM(h.adaylar[0].kalan)} · ${esc(h.adaylar[0].neden)}${h.adaylar[0].ornek ? ' · Örnek Kayıt' : ''}`)
        : `<select class="vr-gir" data-baday="${h.id}">${h.adaylar.map(a => `<option value="${a.kayitId}">${aday(h, a)} · Kalan ${tlM(a.kalan)} · ${esc(a.neden)}${a.ornek ? ' · Örnek' : ''}</option>`).join('')}</select>`, s: 'kir' },
      { k: 'i', ad: '', v: () => '', h: h => h.adaylar.length ? `<button type="button" class="vr-dgm ana" data-is="banka-esle" data-o="${h.id}" data-k="${h.adaylar[0].kayitId}"><i class="fas fa-link"></i>Ödeme Olarak İşle</button>` : '' }];
    return kart('Banka Eşleştirme', BANKA.hata ? BANKA.hata : `${l.length} Vergi / SGK Çıkışı · ${eslesen.length} Öneri · Kaynak: ${BANKA.kaynak}`, tabloHtml('banka', kol, l, { t: 'Toplam', tu: tl(yuvarla(topla(l, h => h.tutar))) }, { ex: 'Banka Eşleştirme' }), { tam: true });
  }
  VR.sekmeler.kontrol = () => {
    const p = $('#vrP-kontrol'), acikG = gorevler().filter(g => g.durum === 'Açık').length, seritH = `<div class="vr-sekme vr-alt-sekme">${K_G.map(g => `<button type="button" data-kalt="${g.k}" class="${g.k === kAlt ? 'aktif' : ''}">${g.ad}${g.k === 'gorev' && acikG ? ` <span class="vr-sayac">${acikG}</span>` : ''}</button>`).join('')}</div>`;
    if (kAlt === 'gorev') { p.innerHTML = seritH + cizGorev(); return; }
    if (kAlt === 'banka') { p.innerHTML = seritH + cizBanka(); return; }
    eskiKontrol(); p.insertAdjacentHTML('afterbegin', seritH);
    // dönem kilidi: seçili rapor ayı için düğme + kilitli ayların düğmesinde kilit işareti
    const ayB = $('[data-kay].aktif', p), ay = ayB ? +ayB.dataset.kay : 0, kl = ay ? VR.kilitli(VR.yil, ay) : null, sag = $('.vr-kart-b .sag', p);
    $$('[data-kay]', p).forEach(b => { if (VR.kilitli(VR.yil, +b.dataset.kay)) b.insertAdjacentHTML('afterbegin', '<i class="fas fa-lock" style="font-size:.7em;margin-right:3px"></i>'); });
    if (sag && ay) sag.insertAdjacentHTML('beforeend', kl ? `<span class="vr-rz gecikmis" title="Kilitleyen ${esc(kl.kilitleyen)} · ${zmn(kl.zaman)}"><i class="fas fa-lock"></i> Dönem Kilitli</span><button type="button" class="vr-dgm" data-is="donem-kilit" data-ay="${ay}"><i class="fas fa-lock-open"></i>Kilidi Aç</button>` : `<button type="button" class="vr-dgm" data-is="donem-kilit" data-ay="${ay}" title="Dönem kapanınca kilitlenir: tahakkuk düzeltme, silme ve kaynak belge değişikliği kapanır"><i class="fas fa-lock"></i>Dönemi Kilitle</button>`);
  };
  // görev formu (pencere)
  function gorevForm(r) {
    const kisiler = VR.EK.kullanicilar || [], sor = r ? ((VR.EK.sorumlular || []).find(x => x.yukumluluk === r.yuk) || {}).kisi : '', konu = r ? `${r.sirket} · ${r.yuk} · ${r.donem}` : '';
    VR.acik = null; gorevForm.r = r || null;
    penAc('Görev Ata', r ? `${r.sirket} · ${r.yuk} · ${r.donem}` : 'Kayda Bağlı Olmayan Görev', `<div class="vr-kart"><div class="vr-kart-b"><span class="b">Görev</span><span class="say">Atanan Portal Mesajıyla Bilgilendirilir</span></div><div class="vr-form">
      <label>Konu<input class="vr-gir" id="vgKonu" value="${esc(konu)}" maxlength="160"></label><label>Atanan<select class="vr-gir" id="vgAtanan"><option value="">— Seçin</option>${kisiler.map(k => `<option${k === sor ? ' selected' : ''}>${esc(k)}</option>`).join('')}</select></label>
      <label>Termin<input type="date" class="vr-gir" id="vgTermin" value="${r && r.vade && r.vade >= BUGUN ? r.vade : BUGUN}"></label><label>Açıklama<input class="vr-gir" id="vgAcik" maxlength="600" value="${r && r.kalan > 0 ? esc(`Kalan borç ${tlM(r.kalan)}${r.vade ? ' · vade ' + trh(r.vade) : ''}`) : ''}"></label>
      </div><div class="vr-form-alt"><button type="button" class="vr-dgm ana" data-is="gorev-kaydet"><i class="fas fa-floppy-disk"></i>Görevi Ata</button><button type="button" class="vr-dgm" data-is="pen-kapat">Vazgeç</button></div></div>`);
  }
  VR.islemler['gorev-ata'] = async el => { const rid = el && el.dataset.rid; gorevForm(rid ? VR.RM.get(rid) : null); };
  VR.islemler['gorev-kaydet'] = async () => { const r = gorevForm.r; if (await gonder('GorevKaydet', { islem: 'ata', kayitId: r && r.k ? r.k.id : 0, sirket: r ? r.sirket : '', yukumluluk: r ? r.yuk : '', donem: r ? r.donem : '', konu: $('#vgKonu').value, aciklama: $('#vgAcik').value, atanan: $('#vgAtanan').value, termin: $('#vgTermin').value })) { penKapat(); if (VR.aktif === 'kontrol') { kAlt = 'gorev'; VR.ciz(); } } };
  VR.islemler['gorev-islem'] = async el => { const i = el.dataset.i; if (i === 'iptal' && !window.confirm('Görev iptal edilsin mi?')) return; await gonder('GorevKaydet', { id: +el.dataset.o, islem: i }); };
  VR.islemler['gorev-uret'] = async () => { await gonder('GorevUret', {}); };
  VR.islemler['banka-esle'] = async el => {
    const sec = $(`select[data-baday="${el.dataset.o}"]`), kayitId = sec ? +sec.value : +el.dataset.k, h = ((BANKA && BANKA.satirlar) || []).find(x => x.id === +el.dataset.o), a = h ? h.adaylar.find(x => x.kayitId === kayitId) : null; if (!h || !a) return;
    if (window.confirm(`${h.no} · ${trh(h.tarih)} · ${tlM(h.tutar)}\n→ ${a.sirket} · ${a.yuk} · ${a.donem} (kalan ${tlM(a.kalan)})\n\n${tlM(a.yazilacak)} ödeme olarak işlensin mi?${a.tutarUyar ? '' : '\nDİKKAT: hareket tutarı ile kalan borç farklı.'}`)) await gonder('BankaEsle', { hareketId: h.id, kayitId });
  };
  // inceleme penceresi: görev düğmesi, dönem kilidi rozeti, kaydın açık görevleri
  const eskiDgm = VR.penDgm, eskiSag = VR.penSag;
  VR.penDgm = r => { const kl = r.tip === 'cari' ? VR.kilitli(r.yil, r.ay) : null; return (kl ? `<span class="vr-rz gecikmis" title="Kilitleyen ${esc(kl.kilitleyen)} · ${zmn(kl.zaman)}"><i class="fas fa-lock"></i> Dönem Kilitli</span>` : '') + (eskiDgm ? eskiDgm(r) : '') + (r.tip !== 'gecmis' ? `<button type="button" class="vr-dgm" data-is="gorev-ata" data-rid="${esc(r.rid)}"><i class="fas fa-user-clock"></i>Görev Ata</button>` : ''); };
  VR.penSag = r => { const g = r.k ? gorevler().filter(x => x.kayitId === r.k.id) : []; return (eskiSag ? eskiSag(r) : '') + (g.length ? kart('Görevler', `${g.filter(x => x.durum === 'Açık').length} Açık`, tabloHtml(null, [{ k: 'd', ad: 'Durum', v: x => x.durum, h: x => `<span class="vr-rz ${x.durum === 'Açık' ? 'acik' : x.durum === 'Tamamlandı' ? 'kapandi' : 'yok'}">${x.durum}</span>` }, { k: 'k', ad: 'Görev', v: x => x.konu, s: 'kir' }, { k: 'a', ad: 'Atanan', v: x => x.atanan }, { k: 't', ad: 'Termin', v: x => x.termin || '', h: x => trh(x.termin) }], g, null)) : ''); };

  // ---------- TOPLU ÖDEME ----------
  let topluIdler = [];
  function topluForm(idler) {
    const rs = idler.map(id => VR.KR.get(id)).filter(r => r && r.kalan > 0.004); if (!rs.length) { mesaj('warning', 'Seçili satırlarda kalan borç yok.'); return; }
    topluIdler = rs.map(r => r.k.id); VR.acik = null;
    penAc('Seçilenlere Ödeme Gir', `${rs.length} Satır · Kalan ${tlM(topla(rs, r => r.kalan))}`, `<div class="vr-kart"><div class="vr-kart-b"><span class="b">Toplu Ödeme</span><span class="say">Her Satırın Kalan Borcu Kadar Ödeme Yazılır</span></div><div class="vr-form">
      <label>Ödeme Tarihi<input type="date" class="vr-gir" id="vtTarih" value="${BUGUN}"></label><label>Tür<select class="vr-gir" id="vtTur"><option value="Nakit">Banka / Kasa</option><option value="Mahsup">Mahsup</option><option value="Başka Şirket">Başka Şirket / Cari Ödedi</option></select></label>
      <label>Banka / Kasa / Hesap<input class="vr-gir" id="vtKanal" maxlength="80"></label><label>Belge / Dekont No<input class="vr-gir" id="vtBelge" maxlength="60"></label><label>Karşı Hesap / Ödeyen<input class="vr-gir" id="vtKarsi" maxlength="40"></label><label>Açıklama<input class="vr-gir" id="vtAcik" maxlength="300"></label>
      </div><div class="vr-form-alt"><button type="button" class="vr-dgm ana" data-is="toplu-kaydet"><i class="fas fa-floppy-disk"></i>${rs.length} Satıra Ödeme Yaz</button><button type="button" class="vr-dgm" data-is="pen-kapat">Vazgeç</button></div></div>`
      + kart('Seçili Satırlar', `${rs.length} Satır`, tabloHtml(null, ['sirket', 'donem', 'yuk', 'vade', 'tah', 'kalan', 'durum'].map(k => VR.KOL_DETAY.find(c => c.k === k)), rs, Object.assign(VR.dipDetay(rs), { sirket: 'Toplam' }))));
  }
  VR.islemler['toplu-odeme'] = async el => { topluForm((el.dataset.kap === 'yap' ? $$('#vrP-yap input[data-tsec]:checked').map(x => +x.dataset.tsec) : $$('#vrP-detay input[data-dsec]:checked').map(x => VR.RM.get(x.dataset.dsec)).filter(r => r && r.k).map(r => r.k.id))); };
  VR.islemler['toplu-kaydet'] = async () => { if (!topluIdler.length) return; if (!window.confirm(`${topluIdler.length} satıra kalan borcu kadar ödeme yazılsın mı?`)) return; if (await gonder('TopluOdeme', { idler: topluIdler, tarih: $('#vtTarih').value, tur: $('#vtTur').value, kanal: $('#vtKanal').value, belgeNo: $('#vtBelge').value, karsiKod: $('#vtKarsi').value, aciklama: $('#vtAcik').value })) { topluIdler = []; penKapat(); } };

  // ---------- ÖDEMELER › GRUP İÇİ: başka şirketin / carinin ödediği vergi borçları ----------
  let grupIci = false; const eskiAylik = VR.sekmeler.aylik || VR.cizAylik;
  VR.sekmeler.aylik = () => {
    VR.cizAylik(); const p = $('#vrP-aylik'), s = $('.vr-alt-sekme', p); if (!s) return;
    s.insertAdjacentHTML('beforeend', `<button type="button" data-galt class="${grupIci ? 'aktif' : ''}"><i class="fas fa-people-arrows"></i>Grup İçi</button>`);
    if (!grupIci) return; $$('button[data-oalt]', s).forEach(b => b.classList.remove('aktif')); while (s.nextSibling) s.nextSibling.remove();
    const l = odemeler().filter(x => x.o.tur === 'Başka Şirket'), m = new Map(); l.forEach(x => { const od = x.o.karsiKod || x.o.kanal || '—', a = x.r.sirket + '|' + od; if (!m.has(a)) m.set(a, { borclu: x.r.sirket, odeyen: od, l: [] }); m.get(a).l.push(x); });
    const rows = [...m.values()].map(g => Object.assign(g, { v: yuvarla(topla(g.l, x => x.o.tutar)) })).sort((a, b) => b.v - a.v);
    const kol = [{ k: 'b', ad: 'Adına Ödenen Şirket (Borçlanan)', v: g => g.borclu, s: 'ad' }, { k: 'o', ad: 'Ödeyen Şirket / Cari (Alacaklı)', v: g => g.odeyen, s: 'ad' }, { k: 't', ad: 'Vergi Türleri', v: g => g.l.length, h: g => [...new Set(g.l.map(x => x.r.yuk))].map(t => `<span class="vr-rz">${esc(t)}</span>`).join(' '), s: 'kir' },
      { k: 'n', ad: 'Hareket', v: g => g.l.length }, { k: 'son', ad: 'Son Ödeme', v: g => g.l.reduce((q, x) => x.o.tarih > q ? x.o.tarih : q, ''), h: g => trh(g.l.reduce((q, x) => x.o.tarih > q ? x.o.tarih : q, '')) },
      { k: 'v', ad: 'Grup İçi Borç', v: g => g.v, h: g => `<a class="vr-git" data-ac="${ac(() => VR.penOdeme(`${g.borclu} Adına ${g.odeyen} Ödedi`, String(VR.yil), g.l))}"><b>${tl(g.v)}</b></a>` }];
    s.insertAdjacentHTML('afterend', kart('Grup İçi Borç / Alacak', `${VR.yil} · Başka Şirketin / Carinin Ödediği Vergi Ve SGK · ${rows.length} İlişki`, tabloHtml('grupIci', kol, rows, { b: 'Toplam', n: l.length.toLocaleString(TR), v: tl(yuvarla(topla(l, x => x.o.tutar))) }, { ex: 'Grup İçi Borç Alacak' }), { tam: true }));
  };
  void eskiAylik;

  // ---------- ORTAK SATIR SEÇİMİ (1 Ara 2026, kullanıcı: "raporun tüm ilgili sekmelerinde her satırın başına seçim kutucuğu; tümünü seç / kaldır; seçilenlerin toplamı anlık; toplu olarak Nakit Akış'a") ----------
  //   Vergi Detayı ve Taksit Planı kendi seçimini kullanır; Kontrol Listesi, Geçmiş Dönem Borçları, 30 Gün İçinde Vadesi Gelenler ve Gecikme Maliyeti tablolarına kutucuk burada eklenir.
  //   Nakit Akış'a gönderilmiş satırın kutusunun yanında işaret durur; aynı kayıt ikinci kez gönderilirse yeni satır açılmaz, var olan güncellenir (sunucu anahtarla yazar).
  const SEC_TABLO = { kontrol: 1, gecmis: 1, yakin: 1, planG: 1 }, ortakSec = new Set();
  const secSatir = t => $$('tbody tr[data-rid]', t).map(tr => tr.dataset.rid).filter(id => ortakSec.has(id)).map(id => VR.RM.get(id)).filter(Boolean);
  function secimCubuk() {
    const p = $('.vr-panel.aktif'); if (!p) return; $$('.vr-osec-cubuk', p).forEach(x => x.remove());
    $$('table[data-secim]', p).forEach(t => {
      const rs = secSatir(t), tum = $('input[data-osec-tum]', t), hepsi = $$('tbody tr[data-rid]', t); if (tum) tum.checked = hepsi.length > 0 && rs.length === hepsi.length; if (!rs.length) return;
      const k = t.closest('.vr-kart'), bas = k && k.querySelector('.vr-kart-b'); if (!bas) return; let sag = bas.querySelector('.sag'); if (!sag) { bas.insertAdjacentHTML('beforeend', '<span class="sag"></span>'); sag = bas.querySelector('.sag'); }
      sag.insertAdjacentHTML('afterbegin', `<span class="vr-osec-cubuk"><span class="vr-rz acik" style="font-size:.78rem">Seçili ${rs.length} Satır · Tahakkuk ${tlM(topla(rs, r => (r.tah || 0) + (r.ceza || 0)))} · Kalan ${tlM(topla(rs, r => Math.max(0, r.kalan || 0)))}</span><button type="button" class="vr-dgm acik" data-is="osec-nakit" data-t="${t.dataset.t}" title="Seçili satırlardan kalan borcu olanları Nakit Akış Planlama › Planlı Ödemeler'e gönderir (şirket, vergi türü, dönem, vade ve tutar taşınır)"><i class="fas fa-paper-plane"></i>Nakit Akışa Gönder</button><button type="button" class="vr-dgm" data-is="osec-odeme" data-t="${t.dataset.t}"><i class="fas fa-money-check-dollar"></i>Ödeme Gir</button><button type="button" class="vr-dgm" data-is="osec-temizle">Seçimi Kaldır</button></span>`);
    });
  }
  function secimKur() {
    const p = $('.vr-panel.aktif'); if (!p) return;
    $$('table[data-t]', p).forEach(t => {
      if (!SEC_TABLO[t.dataset.t] || t.dataset.secim || !t.tHead) return; const satirlar = $$('tbody tr[data-rid]', t); if (!satirlar.length) return; t.dataset.secim = '1';
      t.tHead.rows[0].insertAdjacentHTML('afterbegin', `<th><label class="vr-tum" title="Listedeki bütün satırları seç / bırak"><input type="checkbox" data-osec-tum="${t.dataset.t}">Tümü</label></th>`);
      satirlar.forEach(tr => { const r = VR.RM.get(tr.dataset.rid), gon = r && r.k && r.k.nakitAkis, sec = ortakSec.has(tr.dataset.rid); tr.insertAdjacentHTML('afterbegin', `<td><input type="checkbox" data-osec="${esc(tr.dataset.rid)}"${sec ? ' checked' : ''} title="Seç">${gon ? ' <i class="fas fa-paper-plane vr-bek" title="Nakit Akış\'a gönderildi"></i>' : ''}</td>`); tr.classList.toggle('secili', sec); });
      $$('tfoot tr', t).forEach(tr => tr.insertAdjacentHTML('afterbegin', '<td></td>'));
    });
    secimCubuk();
  }
  VR.girdi.push((el, e) => {
    if (el.dataset.osec === undefined && el.dataset.osecTum === undefined) return false; if (e.type !== 'change') return true;
    if (el.dataset.osec !== undefined) { if (el.checked) ortakSec.add(el.dataset.osec); else ortakSec.delete(el.dataset.osec); const tr = el.closest('tr'); if (tr) tr.classList.toggle('secili', el.checked); }
    else { const t = el.closest('table'); $$('tbody tr[data-rid]', t).forEach(tr => { const k = $('input[data-osec]', tr); if (el.checked) ortakSec.add(tr.dataset.rid); else ortakSec.delete(tr.dataset.rid); if (k) k.checked = el.checked; tr.classList.toggle('secili', el.checked); }); }
    secimCubuk(); return true;
  });
  const secTablo = el => { const t = $(`.vr-panel.aktif table[data-t="${el.dataset.t}"]`); return t ? secSatir(t) : []; };
  VR.islemler['osec-temizle'] = async () => { ortakSec.clear(); $$('.vr-panel.aktif input[data-osec], .vr-panel.aktif input[data-osec-tum]').forEach(k => { k.checked = false; }); $$('.vr-panel.aktif tr.secili').forEach(tr => tr.classList.remove('secili')); secimCubuk(); };
  VR.islemler['osec-odeme'] = async el => { topluForm(secTablo(el).filter(r => r.k).map(r => r.k.id)); };
  VR.islemler['osec-nakit'] = async el => {
    const rs = secTablo(el), gon = rs.filter(r => r.k && r.kalan > 0.004), atlanan = rs.length - gon.length; if (!gon.length) { mesaj('warning', `Seçili ${rs.length} satırda Nakit Akış'a gönderilecek kalan borç yok (tahakkuku girilmemiş ya da kapanmış satırlar gönderilmez).`); return; }
    if (!window.confirm(`${gon.length} yükümlülük (kalan ${tlM(topla(gon, r => r.kalan))}) Nakit Akış Planlama › Planlı Ödemeler'e gönderilsin mi?${atlanan ? `\n${atlanan} satır atlanır (kalan borç yok).` : ''}\nDaha önce gönderilmiş satır yeniden açılmaz, tutarı ve vadesi güncellenir.`)) return;
    const taksit = gon.filter(r => r.tip === 'yap'), diger = gon.filter(r => r.tip !== 'yap'); let tamam = true;
    if (diger.length) tamam = await gonder('NakitAktarKayit', { satirlar: diger.map(r => ({ id: r.k.id, vade: r.vade })), aktar: true, sirket: '' });
    for (const yapId of [...new Set(taksit.map(r => r.k.yapId))]) { if (!tamam) break; tamam = await gonder('NakitAktar', { id: yapId, aktar: true, taksitler: taksit.filter(r => r.k.yapId === yapId).map(r => r.k.id) }); }
    if (tamam) { ortakSec.clear(); VR.ciz(); }
  };

  // ---------- çizimden sonra: seçim varsa toplu ödeme düğmesi ----------
  const eskiSonra = VR.cizSonra;
  VR.cizSonra = () => {
    if (eskiSonra) eskiSonra();
    secimKur();
    if (VR.aktif === 'detay') { const n = $$('#vrP-detay input[data-dsec]:checked').length, sag = $('#vrP-detay .vr-kart-b .sag'); if (n && sag) sag.insertAdjacentHTML('beforeend', `<button type="button" class="vr-dgm acik" data-is="toplu-odeme" data-kap="detay" title="Seçili satırların kalan borcu kadar ödeme yazar (tek tarih / kanal)"><i class="fas fa-money-check-dollar"></i>Seçilenlere Ödeme Gir</button>`); }
    if (VR.aktif === 'yap') { const n = $$('#vrP-yap input[data-tsec]:checked').length, kartlar = $$('#vrP-yap .vr-kart'), sag = kartlar.length > 1 ? $('.vr-kart-b .sag', kartlar[kartlar.length - 1]) : null; if (n && sag) sag.insertAdjacentHTML('afterbegin', `<button type="button" class="vr-dgm acik" data-is="toplu-odeme" data-kap="yap" title="Seçili taksitlerin kalan borcu kadar ödeme yazar (tek tarih / kanal)"><i class="fas fa-money-check-dollar"></i>Seçilenlere Ödeme Gir</button>`); }
  };
  VR.tiklama.push(t => {
    const ka = t.closest('[data-kalt]'); if (ka) { kAlt = ka.dataset.kalt; VR.ciz(); return true; }
    if (t.closest('[data-galt]')) { grupIci = true; VR.ciz(); return true; }
    if (t.closest('[data-oalt]')) { grupIci = false; return false; }   // ana betik alt sekmeyi değiştirir
    if (t.closest('[data-hesaptum]')) { hesapTum = !hesapTum; VR.ciz(); return true; }
    return false;
  });
  VR.girdi.push(el => { if (el.dataset.gorevtum !== undefined) { gorevTum = el.checked; VR.ciz(); return true; } return false; });
})();
