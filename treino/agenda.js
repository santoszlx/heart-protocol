// Lembretes para o calendário do celular: arquivo .ics (iPhone, Outlook, Google) e links do Google Agenda.
'use strict';
const Agenda = (() => {
  const texto = s => String(s).replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n');
  const quando = (iso, hora) => iso.replace(/-/g, '') + 'T' + hora.replace(':', '') + '00';
  // O padrão limita cada linha a 75 bytes; a continuação começa com espaço.
  function dobra(linha) {
    const c = new TextEncoder(); let out = '', n = 0;
    for (const ch of linha) { const b = c.encode(ch).length; if (n + b > 74) { out += '\r\n '; n = 1; } out += ch; n += b; }
    return out;
  }
  // evento: { id, titulo, desc, data 'AAAA-MM-DD', hora 'HH:MM', min, regra, ate 'AAAA-MM-DD', aviso (minutos antes) }
  // Horário "solto", sem fuso: toca às 17h30 onde a pessoa estiver.
  function ics(eventos) {
    const carimbo = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
    const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Treino e dieta//PT-BR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Treino e dieta'];
    for (const e of eventos) L.push('BEGIN:VEVENT', `UID:${e.id}@treino-e-dieta`, `DTSTAMP:${carimbo}`, `DTSTART:${quando(e.data, e.hora)}`, `DURATION:PT${e.min}M`,
      `RRULE:${e.regra};UNTIL=${quando(e.ate, '23:59')}`, `SUMMARY:${texto(e.titulo)}`, `DESCRIPTION:${texto(e.desc)}`, 'TRANSP:TRANSPARENT',
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${texto(e.titulo)}`, `TRIGGER:${e.aviso ? `-PT${e.aviso}M` : 'PT0M'}`, 'END:VALARM', 'END:VEVENT');
    return [...L, 'END:VCALENDAR', ''].map(dobra).join('\r\n');
  }
  function google(e) {
    const [h, m] = e.hora.split(':').map(Number), f = h * 60 + m + e.min, fim = f >= 1440 ? '23:59' : String(Math.floor(f / 60)).padStart(2, '0') + ':' + String(f % 60).padStart(2, '0');
    return 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: e.titulo, details: e.desc, dates: quando(e.data, e.hora) + '/' + quando(e.data, fim), recur: `RRULE:${e.regra};UNTIL=${quando(e.ate, '23:59')}Z` });
  }
  return { ics, google };
})();
