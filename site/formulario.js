/* Formulários de pedido: reunião (página principal, #pedido) e proposta de parceria (parcerias/).
 *
 * Envio: POST (multipart/form-data) para o URL em data-endpoint do <form>: um serviço de formulários
 * (Formspree, Basin…), um endpoint do Odoo ou uma API própria, que responda 2xx e aceite pedidos de
 * grupo.nossafarmacia.pt (CORS). Com resposta 2xx, a página segue para data-done (página de agradecimento:
 * é aí que se mede a conversão) e envia o evento generate_lead (medicao.js).
 * Com data-endpoint vazio (hoje), o botão abre o programa de email com o pedido preenchido para data-email.
 *
 * O campo com data-pre (ex.: «O que quer melhorar primeiro?») vem já escolhido conforme a página de origem:
 * os links trazem ?interesse=<chave> (ex.: ../../?interesse=gestao#pedido) e a opção tem data-k="<chave>".
 * Links na mesma página podem usar data-interesse="<chave>".
 *
 * Os textos que o JS mostra estão no HTML (.msgs dentro do formulário), para o build os traduzir.
 */
(() => {
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const file = location.protocol === 'file:' ? 'index.html' : '';

  $$('form[data-form]').forEach(form => {
    const msg = k => $(`.msgs [data-m="${k}"]`, form)?.textContent.trim() || '';
    const status = $('.fstatus', form), submit = $('button[type="submit"]', form);
    const endpoint = (form.dataset.endpoint || '').trim(), mailTo = form.dataset.email;
    $$('[data-when]', form).forEach(el => { el.hidden = el.dataset.when !== (endpoint ? 'online' : 'email'); });

    /* opção escolhida pela página de origem */
    const sel = $('select[data-pre]', form);
    if (sel) {
      const pre = k => { const o = $$('option', sel).find(o => o.dataset.k === k); if (o) sel.value = o.value; };
      pre(new URLSearchParams(location.search).get(sel.dataset.pre));
      document.addEventListener('click', e => { const a = e.target.closest('a[data-interesse]'); if (a) pre(a.dataset.interesse); });
    }

    /* validação */
    const fields = () => $$('.field input,.field select,.field textarea', form);
    const errorOf = el => {
      const v = el.validity;
      if (el.type === 'checkbox') return v.valueMissing ? msg('consent') : '';
      if (v.valueMissing) return msg('required');
      if (v.typeMismatch) return msg('email');
      if (v.patternMismatch) return msg('tel');
      return '';
    };
    const check = el => {
      const f = el.closest('.field'), err = f && $('.err', f);
      if (!err) return true;
      const m = errorOf(el);
      f.classList.toggle('invalid', !!m); err.textContent = m;
      el.setAttribute('aria-invalid', m ? 'true' : 'false');
      return !m;
    };
    fields().forEach(el => {
      const ev = el.type === 'checkbox' || el.tagName === 'SELECT' ? 'change' : 'blur';
      el.addEventListener(ev, () => { if (el.value || el.checked || el.getAttribute('aria-invalid')) check(el); });
    });

    const say = (text, bad) => { status.textContent = text; status.classList.toggle('bad', !!bad); };
    const labelOf = el => ($(`label[for="${el.id}"]`)?.dataset.label || $(`label[for="${el.id}"]`)?.textContent || el.name).replace(/\*/g, '').trim();
    const subject = () => `${form.dataset.subject} — ${(form.elements[form.dataset.subjectField]?.value || '').trim()}`;

    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (form.elements._gotcha?.value) return; // robô
      const bad = fields().filter(el => !check(el));
      if (bad.length) { bad[0].focus(); say(msg('review'), true); return; }
      const kind = form.dataset.form, interesse = sel?.value || '';

      if (!endpoint) {
        // sem envio online: email pré-preenchido
        const rows = fields().filter(el => el.type !== 'checkbox' && el.name !== '_gotcha').map(el => `${labelOf(el)}: ${el.value.trim() || '—'}`);
        location.href = `mailto:${mailTo}?subject=${encodeURIComponent(subject())}&body=${encodeURIComponent(rows.join('\n'))}`;
        window.gnfTrack?.('form_mailto', { form: kind, interesse });
        say(msg('email-opened'));
        return;
      }

      const label = submit.firstChild.textContent;
      submit.disabled = true; submit.firstChild.textContent = msg('sending') + ' '; say('');
      try {
        const data = new FormData(form);
        data.delete('_gotcha');
        data.set('_subject', subject());
        data.set('pagina', location.href);
        data.set('idioma', document.documentElement.lang);
        const r = await fetch(endpoint, { method: 'POST', body: data, headers: { Accept: 'application/json' } });
        if (!r.ok) throw new Error(r.status);
        window.gnfTrack?.('generate_lead', { form: kind, interesse });
        location.href = form.dataset.done + file;
      } catch {
        say(msg('error'), true);
        submit.disabled = false; submit.firstChild.textContent = label;
      }
    });
  });
})();
