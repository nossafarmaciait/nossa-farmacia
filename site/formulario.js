/* Formulários de pedido: reunião (página principal, #pedido) e proposta de parceria (parcerias/).
 *
 * Envio: os pedidos vão para o CRM do Portal (POST /internal/api/v1/crm/intake/forms), sempre através do servidor
 * do site, que acrescenta a chave de API: o browser nunca a vê. O build põe esse endereço (/api/formularios) em
 * data-endpoint quando o site é servido pelo seu servidor (PORTAL_PROXY=1; ver README, «Formulários»).
 * O corpo é JSON no formato da entrada do CRM:
 *  - form_key: data-crm do <form> (join = pedido de reunião de uma farmácia; industry = parceria com a indústria),
 *    é por ele que o Portal escolhe o espaço e o responsável;
 *  - kind: data-kind do <form> (o tipo de entidade, em português);
 *  - organization, contact_name, email, phone, city, district, message: os campos com data-lead="<nome>";
 *  - fields: os outros campos, com o nome em data-campo (é o rótulo que aparece na lead), mais a página e o idioma;
 *  - external_id: o id deste envio, gerado no browser: se o visitante repetir depois de um erro, o Portal não cria
 *    outra lead; submitted_at: quando foi enviado.
 * Os valores das opções (value) ficam sempre em português, em todas as línguas: o build não os traduz.
 * Com resposta 2xx, a página segue para data-done (página de agradecimento: é aí que se mede a conversão) e envia o
 * evento generate_lead (medicao.js).
 * Com data-endpoint vazio (GitHub Pages, sem servidor), o botão abre o programa de email com o pedido preenchido
 * para data-email.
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
        form.dataset.envio ||= self.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
        const lead = { form_key: form.dataset.crm, external_id: `site-${form.dataset.envio}`, kind: form.dataset.kind || '', fields: {} };
        fields().forEach(el => {
          if (el.name === '_gotcha' || (el.type === 'checkbox' && !el.checked)) return;
          const v = el.value.trim();
          if (el.dataset.lead) lead[el.dataset.lead] = v;
          else if (v) lead.fields[el.dataset.campo || el.name] = el.type === 'checkbox' ? 'Sim' : v;
        });
        lead.fields['Página'] = location.href;
        lead.fields['Idioma'] = document.documentElement.lang;
        lead.submitted_at = new Date().toISOString();
        const r = await fetch(endpoint, {
          method: 'POST', body: JSON.stringify(lead),
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          signal: self.AbortSignal?.timeout?.(20000),
        });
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
