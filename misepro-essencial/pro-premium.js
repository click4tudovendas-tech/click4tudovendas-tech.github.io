/* Click4Tudo Fichas Tecnicas Profissionais — abertura premium (v1.9).
   Arquivo SOMENTE do produto PRO (injetado pelo script de build):
   aplica a classe que liga a camada visual premium e mostra uma
   abertura breve com o emblema da marca. Nao bloqueia o uso:
   pointer-events: none e remocao em ~1,5s (imediata com
   prefers-reduced-motion). */
(function () {
  var root = document.documentElement;
  root.classList.add('pro-premium');

  function remover(el) {
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }

  function montar() {
    if (!document.body) return;
    var reduz = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    var splash = document.createElement('div');
    splash.id = 'pro-splash';
    splash.setAttribute('aria-hidden', 'true');

    var img = document.createElement('img');
    img.src = './marca/logo-app.png';
    img.alt = '';

    var nome = document.createElement('div');
    nome.className = 'pro-splash-name';
    nome.textContent = 'Click4Tudo';

    var sub = document.createElement('div');
    sub.className = 'pro-splash-sub';
    sub.textContent = 'Fichas Técnicas Profissionais';

    var linha = document.createElement('div');
    linha.className = 'pro-splash-line';

    splash.appendChild(img);
    splash.appendChild(nome);
    splash.appendChild(sub);
    splash.appendChild(linha);
    document.body.appendChild(splash);

    if (reduz) {
      remover(splash);
      return;
    }
    setTimeout(function () { splash.classList.add('pro-splash-out'); }, 1000);
    setTimeout(function () { remover(splash); }, 1500);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', montar);
  } else {
    montar();
  }
})();
