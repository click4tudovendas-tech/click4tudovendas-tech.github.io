/* Porta de ativacao WEB dos apps Click4Tudo (Receitas / Fichas PRO).
 * Injetada SOMENTE no build web (dist-web) — o APK usa a ponte nativa.
 * Replica o contrato do app Android: ativar/verificar no servidor de
 * licencas, chave ECDSA conferida localmente (WebCrypto) contra a chave
 * publica oficial. Sem licenca valida, um overlay bloqueia o app.
 * Revogacao: a cada abertura com internet, consulta "verificar"; se o
 * servidor disser ativo:false, apaga a licenca local e volta a porta.
 * Offline/erro de rede: mantem o acesso (mesma regra do app Android). */
(function () {
  'use strict';
  var CFG = window.__C4T_GATE || { app: 'receitas', nome: 'Click4Tudo Receitas' };
  var LIC_URL = 'https://ovxzvirvydqvrphzduji.supabase.co/functions/v1/licencas';
  var PUB_B64 = 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE0GqCoE2NWnTZtE3upwhxrMRg2ndlsqKFstmjQCCgxgDtP7cHws151NpZ6PfLOmbChUg8Ktk7XddECCrXUeE+Mg==';
  var LS_CODIGO = 'c4t_web_codigo';
  var LS_LIC = 'c4t_web_licenca';

  // ==== INICIO NUCLEO CRIPTO ====
  function c4tB64ToBytes(b64) {
    var bin = atob(b64.replace(/\s+/g, ''));
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function c4tDerToRaw(der) {
    // Assinatura do servidor vem em DER: SEQ { INT r, INT s }.
    // WebCrypto espera o formato cru r||s (32+32 bytes).
    var p = 0;
    function leInt() {
      // salta a tag 0x02 e o comprimento
      p += 1;
      var len = der[p]; p += 1;
      var v = der.slice(p, p + len); p += len;
      var ini = 0;
      while (ini < v.length - 1 && v[ini] === 0) ini++;
      v = v.slice(ini);
      var out = new Uint8Array(32);
      out.set(v.slice(Math.max(0, v.length - 32)), 32 - Math.min(32, v.length));
      return out;
    }
    if (der[p] !== 0x30) throw new Error('assinatura inesperada');
    p += 1;
    var seqLen = der[p]; p += 1;
    if (seqLen & 0x80) { var n = seqLen & 0x7f; p += n; } // comprimentos longos (nao ocorre em P-256)
    var r = leInt();
    var s = leInt();
    var raw = new Uint8Array(64);
    raw.set(r, 0); raw.set(s, 32);
    return raw;
  }
  async function c4tVerificarChave(pubB64, codigo, chaveB64) {
    var pub = await crypto.subtle.importKey(
      'spki', c4tB64ToBytes(pubB64),
      { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    var norm = String(codigo).replace(/-/g, '').toUpperCase();
    var dados = new TextEncoder().encode('C4TRECEITAS:' + norm);
    var sig = c4tDerToRaw(c4tB64ToBytes(chaveB64));
    return await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' }, pub, sig, dados);
  }
  // ==== FIM NUCLEO CRIPTO ====

  function gerarCodigo() {
    var alfabeto = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    var bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    var s = '';
    for (var i = 0; i < 16; i++) {
      if (i > 0 && i % 4 === 0) s += '-';
      s += alfabeto[bytes[i] % alfabeto.length];
    }
    return s;
  }
  function meuCodigo() {
    var c = null;
    try { c = localStorage.getItem(LS_CODIGO); } catch (e) { /* sem storage */ }
    if (!c) {
      c = gerarCodigo();
      try { localStorage.setItem(LS_CODIGO, c); } catch (e) { /* idem */ }
    }
    return c;
  }
  function lerLicenca() {
    try {
      var raw = localStorage.getItem(LS_LIC);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
  function salvarLicenca(lic) {
    try { localStorage.setItem(LS_LIC, JSON.stringify(lic)); } catch (e) { /* idem */ }
  }
  function apagarLicenca() {
    try { localStorage.removeItem(LS_LIC); } catch (e) { /* idem */ }
  }
  function el(id) { return document.getElementById(id); }
  function mostrarPorta() { var g = el('c4t-gate'); if (g) g.style.display = 'flex'; }
  function liberar() { var g = el('c4t-gate'); if (g) g.style.display = 'none'; }

  var MENSAGENS = {
    compra_nao_encontrada: 'Não encontrei uma compra com este e-mail. Use o mesmo e-mail da compra na Hotmart e confira a digitação. Se a compra foi agora há pouco, aguarde 1 minutinho e tente de novo.',
    outro_aparelho: 'Este e-mail já ativou o app em 2 aparelhos — a licença cobre o celular + o computador. Se você trocou de aparelho, fale com o suporte que liberamos o novo sem custo.',
    sem_internet: 'Não consegui falar com o servidor de licenças. Verifique a sua internet e tente de novo.',
    erro: 'Algo deu errado na ativação. Tente de novo em instantes.'
  };

  async function postLic(obj) {
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, 12000);
    try {
      var r = await fetch(LIC_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(obj),
        signal: ctrl.signal
      });
      return await r.json();
    } finally { clearTimeout(timer); }
  }

  async function iniciar() {
    var codigo = meuCodigo();
    var spanCod = el('c4t-gate-codigo');
    if (spanCod) spanCod.textContent = codigo;

    var lic = lerLicenca();
    if (lic && lic.chave && lic.codigo === codigo) {
      var okLocal = false;
      try { okLocal = await c4tVerificarChave(PUB_B64, codigo, lic.chave); } catch (e) { okLocal = false; }
      if (okLocal) {
        liberar();
        // Revogacao total: confere no servidor sem bloquear a abertura.
        if (lic.email) {
          try {
            var v = await postLic({ acao: 'verificar', email: lic.email, codigo: codigo.replace(/-/g, ''), app: CFG.app });
            if (v && v.ok === true && v.ativo === false) {
              apagarLicenca();
              location.reload();
            }
          } catch (e) { /* offline/erro: mantem o acesso */ }
        }
        return;
      }
      apagarLicenca();
    }
    mostrarPorta();

    var btn = el('c4t-gate-ativar');
    var inp = el('c4t-gate-email');
    var erro = el('c4t-gate-erro');
    if (btn) btn.addEventListener('click', async function () {
      var email = (inp && inp.value || '').trim().toLowerCase();
      if (!email) return;
      if (erro) erro.textContent = '';
      btn.disabled = true;
      var txtOriginal = btn.textContent;
      btn.textContent = 'Conferindo a sua compra...';
      try {
        var resp = await postLic({ acao: 'ativar', email: email, codigo: codigo.replace(/-/g, ''), app: CFG.app });
        if (resp && resp.ok === true && resp.chave) {
          var confere = false;
          try { confere = await c4tVerificarChave(PUB_B64, codigo, resp.chave); } catch (e) { confere = false; }
          if (confere) {
            salvarLicenca({ email: email, codigo: codigo, chave: resp.chave });
            liberar();
            return;
          }
          if (erro) erro.textContent = MENSAGENS.erro;
        } else {
          var cod = resp && resp.erro ? String(resp.erro) : 'erro';
          if (erro) erro.textContent = MENSAGENS[cod] || MENSAGENS.erro;
        }
      } catch (e) {
        if (erro) erro.textContent = MENSAGENS.sem_internet;
      }
      btn.disabled = false;
      btn.textContent = txtOriginal;
    });

    var btnChave = el('c4t-gate-ativar-chave');
    var inpChave = el('c4t-gate-chave');
    var erroChave = el('c4t-gate-erro-chave');
    if (btnChave) btnChave.addEventListener('click', async function () {
      var chave = (inpChave && inpChave.value || '').trim();
      if (!chave) return;
      if (erroChave) erroChave.textContent = '';
      var confere = false;
      try { confere = await c4tVerificarChave(PUB_B64, codigo, chave); } catch (e) { confere = false; }
      if (confere) {
        salvarLicenca({ email: '', codigo: codigo, chave: chave });
        liberar();
      } else if (erroChave) {
        erroChave.textContent = 'Chave inválida para este aparelho. Confira se você colou a chave completa, sem faltar nenhum pedaço.';
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', iniciar);
  } else {
    iniciar();
  }
})();
