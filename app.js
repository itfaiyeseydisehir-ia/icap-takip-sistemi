'use strict';
(() => {
  const URL_ = 'https://gnufozcowbsrhcxbwhkf.supabase.co';
  const ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdudWZvemNvd2JzcmhjeGJ3aGtmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODk2MzI1MDQsImV4cCI6MjEwNTIwODUwNH0._KdQ6MvqPE0Mam2c_ozcwSyDmHW3Fc-9923lUKEEJic';
  const ARACLAR = ['42 CIB 29', '42 DDA 26', '42 BED 352', '42 CFS 14', '42 ZD 110', '42 R 0498', '42 AAJ 611', '42 AHA 36'];
  const sb = window.supabase.createClient(URL_, ANON);
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const oku = (k, v) => { try { return JSON.parse(localStorage.getItem(k)) ?? v; } catch (e) { return v; } };
  const yaz = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const saat = () => new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  let sunucu = oku('vakalar', []);      // son alınan sunucu verisi
  let kuyruk = oku('kuyruk', []);       // henüz gönderilemeyen işlemler
  let bagli = false, santralSn = null, sonAlis = oku('sonAlis', null), token = oku('fcm', null);
  let gonderiliyor = false, basladi = false, sonCizim = '';
  let raporlar = new Set(oku('raporlar', []));
  const ICAP_API = 'https://avrdeswpdubsonijbajt.supabase.co';
  const ICAP_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImF2cmRlc3dwZHVic29uaWpiYWp0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTMxMjMzODEsImV4cCI6MjEwODY5OTM4MX0.2bnmnhjk6g3fS9zEOda552GZpZ6TjY0889pd9DT6zl4';
  const SAYFA = location.origin;                                   // bu uygulamanın adresi
  const ICAP_ORIGIN = 'https://itfaiyeseydisehir-ia.github.io';    // icap ve rapor sayfalarının adresi
  const ICAP_URL = 'https://itfaiyeseydisehir-ia.github.io/icap-takip-sistemi/';

  /* ---------- Veri: sunucu + bekleyen işlemler ---------- */
  function uygula(liste, { fn, a }) {
    const v = liste.find((x) => String(x.id) === a.p_id);
    if (!v) return;
    if (fn === 'vaka_asama' && (a.p_duzelt || !v[a.p_alan])) v[a.p_alan] = a.p_saat;
    if (fn === 'vaka_cikis_saat') v.dispatches = v.dispatches.map((d) => ({ ...d, time: a.p_saat }));
    if (fn === 'vaka_cikis') a.p_araclar.forEach((p) => { if (!v.dispatches.some((d) => d.plate === p)) v.dispatches.push({ plate: p, time: a.p_saat }); });
  }

  function vakalar() {
    const liste = sunucu.map((v) => ({ ...v, dispatches: [...(v.dispatches || [])] }));
    kuyruk.forEach((is) => uygula(liste, is));
    return liste;
  }

  function islem(fn, a) {
    kuyruk.push({ fn, a });
    yaz('kuyruk', kuyruk);
    ciz();
    gonder();
  }

  async function gonder() {
    if (gonderiliyor) return;
    gonderiliyor = true;
    while (kuyruk.length) {
      const is = kuyruk[0];
      const { error, status } = await sb.rpc(is.fn, is.a);
      // Ağ, oturum veya sunucu sorunu: sırayı koru, sonra yine dene
      if (error && (!status || status === 401 || status === 429 || status >= 500)) break;
      if (error) tost('Bir işlem sunucu tarafından reddedildi: ' + error.message);
      // Başarılı işlem, sunucudan yeniden okunana kadar da ekranda kalsın
      if (!error) { sunucu = vakalar(); yaz('vakalar', sunucu); }
      kuyruk.shift();
      yaz('kuyruk', kuyruk);
    }
    gonderiliyor = false;
    ciz();
  }

  async function yenile() {
    await gonder();
    const { data, error } = await sb.from('vakalar').select('*').order('created_at', { ascending: false }).limit(50);
    bagli = !error;
    if (!error) {
      const r = await sb.from('olay_raporlari').select('vaka_no').limit(300);
      if (!r.error) { raporlar = new Set(r.data.map((x) => String(x.vaka_no))); yaz('raporlar', [...raporlar]); }
      sunucu = data;
      sonAlis = saat();
      yaz('vakalar', data); yaz('sonAlis', sonAlis);
      const g = await sb.rpc('santral_gecikme');
      santralSn = g.error ? null : g.data;
    }
    ciz();
  }

  /* ---------- Ekran ---------- */
  const ASAMALAR = [
    ['cikis', 'İstasyondan çıkış'],
    ['varis', 'Olay yerine varış'],
    ['ayrilis', 'Olay yerinden ayrılış'],
    ['yol_donus', 'Yoldan dönüş'],
    ['donus', 'İstasyona dönüş'],
  ];
  const asamaSaat = (v, k) => (k === 'cikis' ? v.dispatches[0]?.time : v[k]);
  const kisa = (t) => String(t || '').slice(0, 5);

  const IK = {
    dosya: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
    tel: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
    pin: '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
    saat: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    arac: '<path d="M2 17V10h11v7M13 12h4.5L21 15v2"/><path d="M3 6.5h9M4.5 6.5V10M7.5 6.5V10M10.5 6.5V10"/><circle cx="6.5" cy="18" r="1.8"/><circle cx="17" cy="18" r="1.8"/>',
    damla: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
    yol: '<path d="M3 11l18-8-8 18-2-8z"/>',
    tik: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    kalem: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    rapor: '<path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 12h6M9 16h4"/>',
  };
  const ik = (n) => `<svg class="ik" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IK[n]}</svg>`;
  const HIDRANT = 'https://itfaiyeseydisehir-ia.github.io/seydisehir-hidrant-takip-sistemi/';
  const bolum = (ikon, ad, icerik) => `<section class="blk"><h4>${ik(ikon)}${ad}</h4><div class="ic">${icerik}</div></section>`;
  const sat = (e, d) => `<div class="sat"><span>${e}</span><b>${d}</b></div>`;

  function kart(v) {
    const id = esc(v.id);
    const tel = String(v.telefon || '').replace(/[^\d+]/g, '');
    const harita = 'https://yandex.com/maps/?text=' + encodeURIComponent(`${v.adres || ''} ${v.adres_not || ''}`);
    const siradaki = ASAMALAR.find(([k]) => !asamaSaat(v, k));
    const adim = ([k, ad]) => {
      const t = asamaSaat(v, k);
      if (t) return `<li class="ad tamam"><i>${ik('tik')}</i><span>${ad}</span><button data-is="${k}" class="saat-et" aria-label="${ad} saatini düzelt">${esc(kisa(t))}${ik('kalem')}</button></li>`;
      if (siradaki && siradaki[0] === k) return `<li class="ad sira"><i></i><span>${ad}</span><button data-is="${k}" class="kaydet">ŞİMDİ KAYDET</button></li>`;
      return `<li class="ad"><i></i><span>${ad}</span><button data-is="${k}" class="kucuk">Kaydet</button></li>`;
    };
    const raporlu = v.report || raporlar.has(String(v.id));
    const araclar = v.dispatches.length
      ? `<div class="cip">${v.dispatches.map((d) => `<span>${ik('arac')}${esc(d.plate)}</span>`).join('')}</div>`
      : '<p class="not">Henüz araç çıkışı kaydedilmedi.</p>';
    return `<article class="kart ${v.donus ? 'bitti' : ''}" data-id="${id}" data-tanim="${esc(v.tanim)}">
      <div class="kapak">
        <div class="kapak-ust"><span class="tur">${esc(v.tur)}</span><span class="durum-rozet">${v.donus ? 'TAMAMLANDI' : 'AÇIK VAKA'}</span></div>
        <h3>${esc(v.tanim)}</h3>
        <div class="kapak-alt"><span>Vaka No <b>#${id}</b></span><span>Çağrı <b>${esc(v.cagri_zamani)}</b></span></div>
      </div>
      <div class="govde">
        ${bolum('dosya', 'VAKA BİLGİLERİ', sat('Olay Türü', esc(v.tur)) + sat('Açıklama', esc(v.aciklama)))}
        ${bolum('tel', 'İLETİŞİM', sat('Haber Veriş Şekli', esc(v.haber_veris)) + sat('Telefon', esc(v.telefon)) + (tel.length >= 10 ? `<a class="btn ikili b-tel" href="tel:${tel}">${ik('tel')}İhbarcıyı ara</a>` : ''))}
        ${bolum('pin', 'ADRES', `<div class="adres">${esc(v.adres)}</div>` + (v.adres_not ? sat('Adres açıklaması', esc(v.adres_not)) : '') +
          `<div class="satir"><a class="btn ikili b-yol" target="_blank" rel="noopener" href="${esc(harita)}">${ik('yol')}Yol tarifi</a><a class="btn ikili b-hid" target="_blank" rel="noopener" href="${HIDRANT}">${ik('damla')}Hidrant</a></div>`)}
        ${bolum('saat', 'ZAMAN', sat('Çağrı zamanı', esc(v.cagri_zamani)))}
        ${bolum('arac', 'OPERASYON', araclar + (v.dispatches.length && !v.donus ? `<button class="btn ikili b-arac" data-is="arac">${ik('arac')}Araç ekle</button>` : ''))}
        ${bolum('saat', 'ZAMAN ÇİZELGESİ', `<ol class="adimlar">${ASAMALAR.map(adim).join('')}</ol>`)}
      </div>
      <button class="icap-btn ${v.icap_cagri ? 'yapildi' : ''}" data-icap="${id}">${ik('tel')}<span>${v.icap_cagri ? 'İcap Görevlisi Çağrısı yapıldı ✓ · ' + esc(kisa(v.icap_cagri)) : 'İcap Görevli Çağrısı'}</span></button>
      <button class="rapor-btn" data-is="rapor">${ik('rapor')}${raporlu ? 'Olay yeri raporu ✓ · düzenle' : 'Olay yeri raporu'}</button>
    </article>`;
  }

  const mesgul = (l) => new Set(l.filter((v) => !v.donus).flatMap((v) => v.dispatches.map((d) => d.plate)));

  function ciz() {
    const l = vakalar();
    const uyari = [];
    if (!bagli) uyari.push(['k', `Sunucuya ulaşılamıyor. Yeni vaka GELMEYEBİLİR. Son güncelleme: ${sonAlis || 'yok'}`]);
    else if (santralSn === null || santralSn > 180) uyari.push(['k', 'Santral bilgisayarı takibi çalışmıyor görünüyor. Vakalar uygulamaya düşmeyebilir.']);
    if (kuyruk.length) uyari.push(['', `${kuyruk.length} işlem gönderilmeyi bekliyor.`]);
    $('uyarilar').innerHTML = uyari.map(([s, m]) => `<div class="uyari ${s}">${esc(m)}</div>`).join('');
    $('durum').textContent = bagli ? `Bağlı · ${sonAlis}` : 'Çevrimdışı';
    const b = mesgul(l);
    $('hazir').textContent = `${ARACLAR.filter((p) => !b.has(p)).length}/${ARACLAR.length} araç hazır`;

    // Değişmediyse kartları yeniden çizme (dokunma sırasında düğme kaymasın)
    const imza = JSON.stringify(l) + [...raporlar].join();
    if (imza !== sonCizim) {
      sonCizim = imza;
      $('acik').innerHTML = l.map(kart).join('') || '<p class="not">Vaka yok.</p>';
      $('filo').innerHTML = ARACLAR.map((p) => `<div class="arac ${b.has(p) ? 'mesgul' : ''}">${p}<span>${b.has(p) ? 'Vakada' : 'Hazır'}</span></div>`).join('');
    }
  }

  function tost(m) {
    $('tost').textContent = m; $('tost').hidden = false;
    clearTimeout(tost.t); tost.t = setTimeout(() => { $('tost').hidden = true; }, 3500);
  }

  /* ---------- Vaka işlemleri ---------- */
  /* Ana sekmeler: 112 Vaka Takip / İcap Takip */
  let icapYuklendi = false, icapBaglam = null;
  function anaSekme(ad) {
    const icap = ad === 'icap';
    document.querySelectorAll('#anaSekme button').forEach((x) => (x.dataset.ana === ad ? x.setAttribute('aria-current', 'page') : x.removeAttribute('aria-current')));
    $('icapEkran').hidden = !icap;
    document.querySelector('main').hidden = icap;
    document.querySelector('nav').hidden = icap;
    $('uyarilar').hidden = icap;
    if (icap && !icapYuklendi) { icapYuklendi = true; $('icapCerceve').src = ICAP_URL; }
    if (icap && icapBaglam) icapBaglamiGonder();
  }
  // Vaka bilgisi icap sayfasına iletilir (sayfa hazır olunca da, açıkken de)
  function icapBaglamiGonder() {
    try { $('icapCerceve').contentWindow.postMessage({ tip: 'vaka-baglam', ...icapBaglam }, 'https://itfaiyeseydisehir-ia.github.io'); } catch (e) {}
  }
  $('icapCerceve').addEventListener('load', () => { icapOturumuGonder(); if (icapOturum) icapOturumTekrar(); if (icapBaglam) icapBaglamiGonder(); });
  document.querySelector('#anaSekme').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-ana]');
    if (b) anaSekme(b.dataset.ana);
  });

  document.querySelector('main').addEventListener('click', (e) => {
    const a = e.target.closest('button[data-icap]');
    if (!a) return;
    const v = vaka_(a.dataset.icap);
    // Çağrı saati ilk basan telefondan kaydedilir ve tüm telefonlarda görünür
    islem('vaka_asama', { p_id: a.dataset.icap, p_alan: 'icap_cagri', p_saat: saat(), p_duzelt: false });
    icapBaglam = { vakaId: String(a.dataset.icap), tur: v?.tur || '', aciklama: v?.aciklama || '' };
    anaSekme('icap');
  });
  const vaka_ = (id) => vakalar().find((x) => String(x.id) === String(id));

  let secili = null, bekleyen = null;
  const vakaBul = (id) => vakalar().find((x) => String(x.id) === id);

  document.querySelector('main').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-is]');
    if (!b) return;
    const kartEl = b.closest('.kart');
    secili = kartEl.dataset.id;
    const v = vakaBul(secili);
    const is = b.dataset.is;
    if (is === 'arac' || (is === 'cikis' && !v.dispatches.length)) {
      const dolu = mesgul(vakalar());
      $('aracListe').innerHTML = ARACLAR.map((p) => `<label><input type="checkbox" value="${p}" ${dolu.has(p) ? 'disabled' : ''}>${p}</label>`).join('');
      $('dlgArac').returnValue = ''; $('dlgArac').showModal();
    } else if (is === 'saat' || asamaSaat(v, is)) {
      saatPenceresi(v);
    } else if (is === 'rapor') {
      raporAc(v, kartEl.dataset.tanim);
    } else {
      bekleyen = is;
      $('onayBaslik').textContent = ASAMALAR.find(([k]) => k === is)[1];
      $('onaySaat').textContent = saat().slice(0, 5);
      $('dlgOnay').returnValue = ''; $('dlgOnay').showModal();
    }
  });

  $('dlgOnay').addEventListener('close', () => {
    if ($('dlgOnay').returnValue === 'tamam' && bekleyen) {
      islem('vaka_asama', { p_id: secili, p_alan: bekleyen, p_saat: saat(), p_duzelt: false });
    }
    bekleyen = null;
  });

  $('dlgArac').addEventListener('close', () => {
    if ($('dlgArac').returnValue !== 'tamam') return;
    const p = [...$('aracListe').querySelectorAll('input:checked')].map((i) => i.value);
    if (p.length) islem('vaka_cikis', { p_id: secili, p_araclar: p, p_saat: saat() });
  });

  /* Manuel saat: beş aşamanın hepsi tek pencerede */
  const SAAT_KUTU = { cikis: 'sCikis', varis: 'sVaris', ayrilis: 'sAyrilis', yol_donus: 'sYol', donus: 'sDonus' };
  function saatPenceresi(v) {
    Object.entries(SAAT_KUTU).forEach(([k, id]) => { $(id).value = kisa(asamaSaat(v, k)); });
    $('sCikis').disabled = !v.dispatches.length;
    $('sCikisNot').hidden = !!v.dispatches.length;
    $('dlgSaat').returnValue = ''; $('dlgSaat').showModal();
  }

  $('dlgSaat').addEventListener('close', () => {
    if ($('dlgSaat').returnValue !== 'tamam') return;
    const v = vakaBul(secili);
    if (!v) return;
    let n = 0;
    Object.entries(SAAT_KUTU).forEach(([k, id]) => {
      const yeni = $(id).value;
      if (!yeni || $(id).disabled || yeni === kisa(asamaSaat(v, k))) return;
      n++;
      if (k === 'cikis') islem('vaka_cikis_saat', { p_id: secili, p_saat: yeni + ':00' });
      else islem('vaka_asama', { p_id: secili, p_alan: k, p_saat: yeni + ':00', p_duzelt: true });
    });
    if (n) tost('Saat kaydedildi.');
  });

  /* Olay yeri raporu: Telegram'daki rapor sayfası tam ekran açılır */
  function raporAc(v, tanim) {
    const adres = 'https://itfaiyeseydisehir-ia.github.io/olay-yeri-raporu/?vakaId=' + encodeURIComponent(v.id) + '&olayTanimi=' + encodeURIComponent(tanim || v.tanim || '');
    $('raporBaslik').textContent = 'Rapor · #' + v.id;
    $('raporDis').href = adres;
    $('raporCerceve').src = adres;
    $('raporPerde').hidden = false;
    window.raporOturumBaslat();
  }
  $('raporKapat').onclick = () => { $('raporPerde').hidden = true; $('raporCerceve').src = 'about:blank'; yenile(); };

  /* ---------- Menü, giriş, bildirim ---------- */
  document.querySelector('nav').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    document.querySelectorAll('nav button').forEach((x) => x.removeAttribute('aria-current'));
    b.setAttribute('aria-current', 'page');
    document.querySelectorAll('main section').forEach((s) => { s.hidden = s.id !== 's-' + b.dataset.s; });
  });

  async function bildirimKur() {
    const P = window.Capacitor?.Plugins?.PushNotifications;
    const not = $('bildirimDurumu');
    if (!P) { not.textContent = 'Bildirimler yalnızca Android uygulamasında çalışır.'; return; }
    // Bildirim kanalı: ses, titreşim telefonun ayarlarından herkesçe değiştirilebilir
    await P.createChannel({ id: 'vaka_bildirim', name: 'Vaka Bildirimi', importance: 5, visibility: 1, vibration: true });
    await P.addListener('registration', async ({ value }) => {
      token = value; yaz('fcm', value);
      const { error } = await sb.rpc('cihaz_kaydet', { p_token: value, p_platform: 'android-v2' });
      not.textContent = error ? 'CİHAZ KAYDEDİLEMEDİ: ' + error.message : 'Bu cihaz vaka bildirimlerine kayıtlı.';
    });
    await P.addListener('registrationError', () => { not.textContent = 'BİLDİRİM KAYDI BAŞARISIZ.'; });
    await P.addListener('pushNotificationReceived', yenile);
    await P.addListener('pushNotificationActionPerformed', yenile);
    const izin = await P.requestPermissions();
    if (izin.receive === 'granted') await P.register();
    else not.textContent = 'BİLDİRİM İZNİ KAPALI. Telefon ayarlarından açın.';
  }

  $('cikisYap').onclick = () => {
    if (confirm('Oturum kapanırsa bu cihaza vaka bildirimi gelmez. Devam edilsin mi?')) tamCikis(true);
  };

  function baslat() {
    $('giris').hidden = true; $('uygulama').hidden = false;
    if (basladi) return;
    basladi = true;
    ciz(); yenile();
    const hdr = () => document.documentElement.style.setProperty('--hdr', document.querySelector('header').offsetHeight + 'px');
    hdr(); addEventListener('resize', hdr); setTimeout(hdr, 500);
    bildirimKur().catch(() => {});
    if (!icapYuklendi) { icapYuklendi = true; $('icapCerceve').src = ICAP_URL; }   // icap oturumu arka planda hazır olsun
    sb.channel('vakalar-canli').on('postgres_changes', { event: '*', schema: 'public', table: 'vakalar' }, () => yenile()).subscribe();
    setInterval(yenile, 15000);
    window.addEventListener('online', yenile);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) yenile(); });
  }

  /* ---------- Tek giriş: icap hesabıyla hem vaka hem icap ---------- */
  let icapOturum = null;           // girişten sonra icap sayfasına bir kez iletilir
  function icapOturumuGonder() {
    if (!icapOturum) return;
    try { $('icapCerceve').contentWindow.postMessage({ tip: 'icap-oturum', ...icapOturum }, ICAP_ORIGIN); } catch (e) {}
  }
  function raporaOturumGonder() {
    sb.auth.getSession().then(({ data }) => {
      if (!data.session) return;
      try { $('raporCerceve').contentWindow.postMessage({ tip: 'vaka-oturum', access_token: data.session.access_token, refresh_token: data.session.refresh_token }, ICAP_ORIGIN); } catch (e) {}
    });
  }
  let raporTekrar = null;
  window.raporOturumBaslat = () => {
    clearInterval(raporTekrar); let n = 0;
    raporTekrar = setInterval(() => { raporaOturumGonder(); if (++n > 8) clearInterval(raporTekrar); }, 800);
  };
  let icapTekrar = null;
  function icapOturumTekrar() {
    clearInterval(icapTekrar); let n = 0;
    icapTekrar = setInterval(() => { icapOturumuGonder(); if (!icapOturum || ++n > 12) clearInterval(icapTekrar); }, 800);
  }
  window.addEventListener('message', (e) => {
    if (e.origin !== ICAP_ORIGIN) return;
    const d = e.data || {};
    if (d.tip === 'icap-oturum-tamam') { icapOturum = null; clearInterval(icapTekrar); }
    if (d.tip === 'vaka-oturum-tamam') clearInterval(raporTekrar);
    if (d.tip === 'icap-cikis' && !cikisAliyor && basladi) tamCikis(false);   // icap sayfasından çıkış yapılırsa her yerden çıkılır
  });

  let cikisAliyor = false;
  async function tamCikis(icapaBildir = true) {
    cikisAliyor = true;
    if (icapaBildir) { try { $('icapCerceve').contentWindow.postMessage({ tip: 'cikis' }, ICAP_ORIGIN); } catch (e) {} }
    if (token) { try { await sb.rpc('cihaz_sil', { p_token: token }); } catch (e) {} }
    try { await sb.auth.signOut(); } catch (e) {}
    localStorage.clear(); location.reload();
  }

  $('giris').onsubmit = async (e) => {
    e.preventDefault();
    const hata = $('girisHata'), dugme = $('giris').querySelector('button.ana');
    hata.textContent = 'Giriş yapılıyor…'; dugme.disabled = true;
    try {
      // 1) İcap hesabı doğrulanır (oturum burada saklanmaz; icap sayfasına iletilecek)
      const ic = window.supabase.createClient(ICAP_API, ICAP_ANON, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
      const g = await ic.auth.signInWithPassword({ email: $('eposta').value.trim().toLowerCase(), password: $('sifre').value });
      if (g.error) throw new Error(/invalid|credentials/i.test(g.error.message) ? 'E-posta veya şifre hatalı. İcap Takip Sistemi\'ne kayıtlı olmanız gerekir.' : g.error.message);
      // 2) Sunucu, kişinin kayıtlı personel olduğunu doğrulayıp vaka oturumunu verir
      const o = await sb.functions.invoke('oturum-ac', { body: { token: g.data.session.access_token } });
      if (o.error || !o.data?.token_hash) throw new Error(o.data?.hata || 'Vaka sistemine giriş yapılamadı. Personel kaydınız bulunamadı olabilir.');
      const v = await sb.auth.verifyOtp({ token_hash: o.data.token_hash, type: 'magiclink' });
      if (v.error) throw v.error;
      icapOturum = { access_token: g.data.session.access_token, refresh_token: g.data.session.refresh_token, eposta: g.data.user.email };
      yaz('kisi', o.data.ad || '');
      $('giris').hidden = true; $('girisOk').hidden = false;
      $('okIsim').textContent = o.data.ad ? 'Hoş geldiniz, ' + o.data.ad : 'Hoş geldiniz';
      setTimeout(() => { $('girisOk').hidden = true; baslat(); icapOturumTekrar(); }, 1800);
    } catch (er) {
      hata.textContent = 'Giriş yapılamadı: ' + er.message;
    } finally { dugme.disabled = false; }
  };

  // Eski yöntem (yedek): ortak istasyon hesabı
  $('girisIst').onclick = async () => {
    const { error } = await sb.auth.signInWithPassword({ email: $('epostaIst').value.trim(), password: $('sifreIst').value });
    if (error) $('girisHata').textContent = 'Giriş yapılamadı: ' + error.message;
    else baslat();
  };

  sb.auth.getSession().then(({ data }) => {
    // İnternet yokken daha önce giriş yapılmışsa son veriler gösterilir
    if (data.session || (!navigator.onLine && sonAlis)) baslat();
    else $('giris').hidden = false;
  });
})();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

// ============================================================
// 112 Vaka Takip uygulamasının içinde TEK GİRİŞ yaması
// Bu bloğu icap-takip-sistemi/app.js dosyasının EN SONUNA ekleyin (mevcut koda dokunmaz).
// Sayfa uygulamanın dışında (doğrudan tarayıcıda) açılırsa hiçbir şey yapmaz.
// ============================================================
(() => {
  if (window.parent === window || !sb) return;
  const UYGULAMA = 'https://necipkut.github.io';
  let _bastir = false;                          // bu yama çıkış yaptırırken uygulamaya "çıkış oldu" haberi gitmesin
  const haber = (m) => { try { parent.postMessage(m, UYGULAMA); } catch (e) {} };

  window.addEventListener('message', async (e) => {
    if (e.origin !== UYGULAMA) return;
    const d = e.data || {};
    if (d.tip === 'icap-oturum' && d.access_token && d.refresh_token) {
      try {
        const { data: mevcut } = await sb.auth.getSession();
        if (mevcut.session && String(mevcut.session.user.email).toLowerCase() === String(d.eposta || '').toLowerCase()) {
          haber({ tip: 'icap-oturum-tamam' });             // aynı kişi zaten girişli
          if (!mevcutPersonel) oturumBaslat(mevcut.session.user);
          return;
        }
        if (mevcut.session && mevcutPersonel) { _bastir = true; await cikisYap(); _bastir = false; }  // başka biri girişliydi
        const { data, error } = await sb.auth.setSession({ access_token: d.access_token, refresh_token: d.refresh_token });
        if (!error && data.session) { oturumBaslat(data.session.user); haber({ tip: 'icap-oturum-tamam' }); }
      } catch (err) { _bastir = false; }
    }
    if (d.tip === 'cikis') { _bastir = true; try { await cikisYap(); } catch (err) {} _bastir = false; }
  });

  // İcap sayfasından çıkış yapılırsa uygulama da çıkış yapsın
  sb.auth.onAuthStateChange((olay) => { if (olay === 'SIGNED_OUT' && !_bastir) haber({ tip: 'icap-cikis' }); });
})();

// ============================================================
// GEÇİCİ TANI BLOĞU: tek giriş çalışınca silinecek. icap app.js'in EN SONUNA (yamanın altına) ekleyin.
// Uygulamanın icap sekmesindeki ince tanı satırına durum bilgisi gönderir. Hiçbir şeyi değiştirmez.
// ============================================================
(() => {
  if (window.parent === window) return;
  const d = (m) => { try { parent.postMessage({ tip: 'icap-durum', m }, '*'); } catch (e) {} };
  d('icap sayfası yüklendi, sb=' + (typeof sb !== 'undefined' && sb ? 'var' : 'YOK'));
  window.addEventListener('message', (e) => {
    const t = e.data && e.data.tip;
    if (t !== 'icap-oturum') return;
    d('mesaj alındı (kaynak: ' + e.origin + ')');
    setTimeout(async () => {
      try {
        const { data } = await sb.auth.getSession();
        d('3 sn sonra: oturum=' + (data.session ? 'VAR' : 'YOK') + ', personel=' + (typeof mevcutPersonel !== 'undefined' && mevcutPersonel ? 'VAR' : 'YOK'));
      } catch (err) { d('getSession hatası: ' + (err && err.message)); }
    }, 3000);
  });
})();

// ============================================================
// ONARIM BLOĞU: icap app.js'in EN SONUNA (yama ve tanı bloklarının altına) ekleyin.
// Uygulama içindeki pencerede telefon, icap sayfasının oturum bilgisini saklamasına izin vermeyebilir
// (sb kurulamaz). Bu blok yalnızca o durumda devreye girer; normal durumda hiçbir şey yapmaz.
// Oturum bilgisi saklanmak üzere uygulamaya gönderilir, uygulama her açılışta geri iletir.
// ============================================================
(() => {
  if (window.parent === window || sb) return;
  const UYGULAMA = 'https://necipkut.github.io';
  const haber = (m) => { try { parent.postMessage(m, UYGULAMA); } catch (e) {} };
  const durum = (m) => { try { parent.postMessage({ tip: 'icap-durum', m }, '*'); } catch (e) {} };

  // Telefon saklamaya izin vermiyorsa bellekte tutulur
  let depo, tur = 'telefon';
  try { localStorage.setItem('__t', '1'); localStorage.removeItem('__t'); depo = localStorage; }
  catch (e) {
    tur = 'bellek'; const b = {};
    depo = { getItem: (k) => (k in b ? b[k] : null), setItem: (k, v) => { b[k] = String(v); }, removeItem: (k) => { delete b[k]; } };
  }
  try {
    sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { storage: depo, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
    durum('sb ONARILDI (depo: ' + tur + ')');
  } catch (e) { durum('sb onarılamadı: ' + (e && e.message)); return; }

  let _bastir = false;
  window.addEventListener('message', async (e) => {
    if (e.origin !== UYGULAMA) return;
    const d = e.data || {};
    if (d.tip === 'icap-oturum' && d.access_token && d.refresh_token) {
      try {
        const { data, error } = await sb.auth.setSession({ access_token: d.access_token, refresh_token: d.refresh_token });
        if (error || !data.session) { durum('oturum kabul edilmedi: ' + (error && error.message)); return; }
        oturumBaslat(data.session.user);
        haber({ tip: 'icap-oturum-tamam' });
      } catch (err) { durum('setSession hatası: ' + (err && err.message)); }
    }
    if (d.tip === 'cikis') { _bastir = true; try { await cikisYap(); } catch (err) {} _bastir = false; }
  });

  // Oturum değiştikçe (giriş, yenileme) bilgi uygulamaya saklanması için gönderilir
  sb.auth.onAuthStateChange((olay, oturum) => {
    if (oturum && (olay === 'SIGNED_IN' || olay === 'TOKEN_REFRESHED')) {
      haber({ tip: 'icap-token', access_token: oturum.access_token, refresh_token: oturum.refresh_token, eposta: oturum.user && oturum.user.email });
    }
    if (olay === 'SIGNED_OUT') { if (mevcutPersonel) cikisYap(); if (!_bastir) haber({ tip: 'icap-cikis' }); }
  });
})();
