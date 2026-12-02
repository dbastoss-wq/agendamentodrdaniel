const EMAIL_PROFISSIONAL = 'contatodrdanielb@medicinadanielbastos.com.br';

// Alerta de pré-consulta (só nome e data/hora): oficial + pessoal do Dr. Daniel.
// Número pessoal é só notificação interna; nunca aparece em página.
const WA_PRECONSULTA = (process.env.PRECONSULTA_WA_PHONES || '+5511926915324,+5511996010817').split(',').map((s) => s.trim()).filter(Boolean);

async function enviarWhatsAppPara(phone, text) {
  if (process.env.TEXTMEBOT_APIKEY) {
    try {
      const r = await fetch(`https://api.textmebot.com/send.php?recipient=${encodeURIComponent(phone)}&apikey=${encodeURIComponent(process.env.TEXTMEBOT_APIKEY)}&text=${encodeURIComponent(text)}`);
      if (r.ok) return 'textmebot:' + r.status;
    } catch (e) { /* tenta CallMeBot */ }
  }
  if (process.env.CALLMEBOT_APIKEY) {
    const r = await fetch(`https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(phone)}&text=${encodeURIComponent(text)}&apikey=${encodeURIComponent(process.env.CALLMEBOT_APIKEY)}`);
    return 'callmebot:' + r.status;
  }
  return 'wa:sem-chave';
}

async function enviarWhatsApp(text) {
  const out = [];
  for (const phone of WA_PRECONSULTA) {
    try { out.push(await enviarWhatsAppPara(phone, text)); } catch (e) { out.push('wa:erro'); }
    // TextMeBot pede intervalo entre envios
    if (WA_PRECONSULTA.length > 1) await new Promise((r) => setTimeout(r, 1500));
  }
  return out.join('|');
}

const esc = (v) => String(v == null ? '' : v).replace(/[&<>"]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
const dataBR = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v.split('-').reverse().join('/') : (v || ''));
const val = (v) => (Array.isArray(v) ? v.join(', ') : v);

const SECOES = [
  ['Identificação', [['nome', 'Nome completo'], ['nascimento', 'Data de nascimento', dataBR], ['cpf', 'CPF'], ['idade_calculada', 'Idade'], ['sexo', 'Sexo / como se identifica'], ['responsavel_nome', 'Responsável (menor de 18)'], ['responsavel_telefone', 'Telefone do responsável'], ['whatsapp', 'Telefone / WhatsApp'], ['email', 'E-mail'], ['rua_numero', 'Rua e número'], ['complemento', 'Complemento'], ['bairro', 'Bairro'], ['cidade_uf', 'Cidade / UF'], ['cep', 'CEP'], ['data_consulta', 'Data da consulta', dataBR], ['hora_consulta', 'Horário da consulta']]],
  ['Motivo da consulta', [['motivo', 'Motivo principal'], ['tipo_consulta', 'Tipo de consulta']]],
  ['Sintomas atuais', [['inicio_sintomas', 'Início dos sintomas'], ['tem_dor', 'Sente dor agora'], ['dor_0a10', 'Intensidade da dor (0-10)'], ['sinais_agora', 'Sinais agora'], ['sinais_alerta_marcados', '⚠ Sinais de alerta marcados'], ['piora_melhora', 'Piora / melhora / já tentou']]],
  ['Histórico de saúde', [['doenca', 'Doença diagnosticada'], ['doencas_quais', 'Quais'], ['cirurgias_internacoes', 'Cirurgias / internações']]],
  ['Medicamentos e alergias', [['medicamentos', 'Medicamentos em uso'], ['alergia', 'Alergia'], ['alergia_detalhe', 'A quê / reação']]],
  ['Hábitos de vida', [['fuma', 'Fuma'], ['alcool', 'Bebida alcoólica'], ['gravidez', 'Gravidez']]],
  ['Preparação', [['preparacao', 'Terá no horário'], ['anexo', 'Anexo'], ['perguntas_ao_medico', 'Perguntas ao médico']]],
  ['Consentimento', [['consentimento_lgpd', 'Autoriza uso dos dados de saúde (LGPD)'], ['consentimento_telemedicina', 'Confirma veracidade e telemedicina']]],
];

function emailHTML(d) {
  const blocos = SECOES.map(([titulo, campos]) => {
    const linhas = campos.map(([k, rot, fmt]) => {
      let v = d[k];
      if (k === 'anexo' && v && typeof v === 'object') v = v.url ? `<a href="${esc(v.url)}">${esc(v.filename || 'abrir anexo')}</a>` : '';
      else v = esc(fmt ? fmt(val(v)) : val(v)).replace(/\n/g, '<br>');
      if (!v) return '';
      const alerta = k === 'sinais_alerta_marcados' ? 'color:#9E2A2B;font-weight:600;' : '';
      return `<tr><td style="padding:6px 10px;color:#776963;font-size:13px;vertical-align:top;width:38%">${esc(rot)}</td><td style="padding:6px 10px;color:#473A35;font-size:14px;${alerta}">${v}</td></tr>`;
    }).join('');
    return linhas ? `<h2 style="font-family:Georgia,serif;color:#653C47;font-size:18px;margin:22px 0 6px;border-bottom:1px solid #E3DACD;padding-bottom:4px">${titulo}</h2><table style="width:100%;border-collapse:collapse">${linhas}</table>` : '';
  }).join('');
  return `<div style="background:#F8F5EE;padding:24px;font-family:Arial,sans-serif"><div style="max-width:640px;margin:0 auto;background:#FCFAF6;border:1px solid #E3DACD;border-radius:14px;padding:24px">
<p style="margin:0;color:#886434;font-size:12px;letter-spacing:2px;text-transform:uppercase">Pré-consulta · confidencial</p>
<h1 style="font-family:Georgia,serif;color:#653C47;font-size:24px;margin:6px 0 2px">${esc(d.nome || 'Paciente')}</h1>
<p style="margin:0;color:#776963;font-size:13px">Consulta: ${esc(dataBR(d.data_consulta) || 'não informada')} ${esc(d.hora_consulta || '')}</p>${blocos}
<p style="margin-top:24px;color:#776963;font-size:11px">Dados de saúde protegidos por sigilo médico e pela LGPD. Uso exclusivo do Dr. Daniel Cardoso de Bastos (CRM-SP 239894) para preparar a consulta.</p></div></div>`;
}

async function enviarEmail(d) {
  // E-mail formatado só para o endereço profissional. Requer RESEND_API_KEY e um remetente verificado (EMAIL_FROM).
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from) return 'email:nao-configurado';
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: [EMAIL_PROFISSIONAL], subject: `Pré-consulta: ${d.nome || 'paciente'}${d.data_consulta ? ' · ' + dataBR(d.data_consulta) : ''}`, html: emailHTML(d) }),
  });
  return 'email:' + r.status;
}

async function preConsulta(d) {
  const nome = String(d.nome || 'paciente').slice(0, 80);
  const quando = [dataBR(d.data_consulta), d.hora_consulta].filter(Boolean).join(' ');
  // Somente nome e data/hora: nenhuma resposta clínica no WhatsApp. Sem Telegram.
  const text = `Nova pré-consulta recebida: ${nome}${quando ? ', consulta ' + quando : ''}. Ver no e-mail.`;
  const out = [];
  try { out.push(await enviarEmail(d)); } catch (e) { out.push('email:erro'); }
  try { out.push(await enviarWhatsApp(text)); } catch (e) { out.push('wa:erro'); }
  return { statusCode: 200, body: 'pre-consulta ' + out.join(',') };
}

exports.handler = async (event) => {
  try {
    const p = JSON.parse(event.body).payload || {};
    // Pré-consulta contém dados de saúde (LGPD): nada clínico vai para Telegram/WhatsApp.
    if (p.form_name === 'pre-consulta') return await preConsulta(p.data || {});
    const d = p.data || {};
    const agendamento = p.form_name === 'agendamento-dr-daniel';
    if (!agendamento && p.form_name !== 'contato-secretario') return { statusCode: 200, body: 'skip' };

    const nome = d.nome || 'Não informado';
    const whatsapp = d.whatsapp || 'Não informado';
    const contexto = d.contexto || 'Visitante deixou contato pelo site de agendamento (não concluiu o Calendly ainda).';
    const hora = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });

    const text = agendamento
      ? `📅 Novo pedido de agendamento - Dr. Daniel\n\nPaciente: ${nome}\nWhatsApp: ${whatsapp}\nData: ${d.data || '-'}\nHorário: ${d.horario || '-'}\nRecebido em: ${hora}\n\nConfirme o horário com o paciente pelo WhatsApp.`
      : `📞 Novo contato - Agendamento Dr. Daniel\n\nPaciente: ${nome}\nWhatsApp: ${whatsapp}\n\nContexto: ${contexto}\nRecebido em: ${hora}\n\nPode entrar em contato para marcar a consulta.`;

    const results = [];

    // WhatsApp via CallMeBot
    const waKey = process.env.CALLMEBOT_APIKEY;
    const waPhone = process.env.CALLMEBOT_PHONE || '+5511926915324';
    if (waKey) {
      const waUrl = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(waPhone)}&text=${encodeURIComponent(text)}&apikey=${encodeURIComponent(waKey)}`;
      const waRes = await fetch(waUrl);
      results.push('wa:' + waRes.status);
    }

    // Telegram via Bot API
    const tgToken = process.env.TELEGRAM_BOT_TOKEN || process.env.TELEGRAM_SECRETARIO_BOT_TOKEN;
    const tgChat = process.env.TELEGRAM_CHAT_ID || '8406276700';
    if (tgToken) {
      const tgUrl = `https://api.telegram.org/bot${tgToken}/sendMessage`;
      const tgRes = await fetch(tgUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: tgChat,
          text: text,
          parse_mode: 'HTML'
        })
      });
      results.push('tg:' + tgRes.status);
    }

    return { statusCode: 200, body: 'sent ' + results.join(',') };
  } catch (e) {
    return { statusCode: 200, body: 'err ' + e.message };
  }
};
