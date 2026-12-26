/**
 * commande-mail.js — Mail de demande de commande, au modèle des mails du planning métallerie (sans DOM)
 * Même bandeau, même tableau, même police que la macro « Notifications » du fichier Excel.
 * Outlook ignore « nowrap » et les <div> : tableaux, largeurs fixes et espaces insécables.
 */
(function (racine) {
  'use strict';

  const POLICE = 'font-family:Tahoma,Arial,sans-serif;', NAVY = '#2b2f3d', VERT = '#00673a', SP = '&nbsp;';
  const TABLE = 'cellpadding="0" cellspacing="0" border="0" width="600"';
  const esc = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r?\n/g, '<br>');

  /** Sans logo (mail copié-collé), le nom de l'entreprise s'écrit en texte, comme dans la macro. */
  function bandeau(libelle, logo) {
    const titre = `vertical-align:middle;${POLICE}font-size:11pt;font-weight:bold;color:${NAVY};letter-spacing:1px`;
    return `<table ${TABLE}><tr>${logo
      ? `<td width="150" style="width:150px;padding:0 12px 0 0;vertical-align:middle"><img src="${logo}" height="30" alt="Le Bras Frères"></td><td width="210" style="width:210px;border-left:1px solid #d5d7de;padding:0 12px;${titre}">ATELIER${SP}MÉTALLERIE</td>`
      : `<td width="360" style="width:360px;padding:0 12px 0 0;${titre}"><span style="color:#eb212e">LE${SP}BRAS${SP}FRÈRES</span>${SP}·${SP}ATELIER${SP}MÉTALLERIE</td>`}`
      + `<td bgcolor="${NAVY}" style="background:${NAVY};color:#ffffff;${POLICE}font-size:10pt;font-weight:bold;letter-spacing:1px;padding:5px 12px;vertical-align:middle;mso-line-height-rule:exactly;line-height:16px">${esc(libelle.toUpperCase()).replace(/ /g, SP)}</td>`
      + `<td style="font-size:1px">${SP}</td></tr><tr><td colspan="4" style="font-size:6px;line-height:6px">${SP}</td></tr></table>`
      + `<table ${TABLE}><tr><td style="border-top:3px solid #eb212e;font-size:1px;line-height:1px">${SP}</td></tr></table>`;
  }

  /** colonnes : { titre, droite, gras, vert } ; lignes : tableaux de textes. */
  function tableau(colonnes, lignes) {
    const aligne = c => c.droite ? 'right' : 'left';
    return `<table ${TABLE} style="margin:4px 0 8px 0"><tr>${colonnes.map(c => { const fond = c.vert ? VERT : NAVY;
      return `<td bgcolor="${fond}" style="background:${fond};${POLICE}font-size:8pt;color:#ffffff;font-weight:bold;padding:4px 6px;letter-spacing:1px;text-align:${aligne(c)}">${esc(c.titre.toUpperCase()).replace(/ /g, SP)}</td>`; }).join('')}</tr>${
      lignes.map((l, i) => { const fond = i % 2 ? '#f7f8fa' : '#ffffff';
        return `<tr>${l.map((v, k) => `<td bgcolor="${fond}" style="background:${fond};${POLICE}font-size:9pt;color:${NAVY};padding:4px 6px;border-bottom:1px solid #e3e5ea;vertical-align:top;mso-line-height-rule:exactly;line-height:13px;text-align:${aligne(colonnes[k])}${colonnes[k].gras ? ';font-weight:bold' : ''}">${esc(v)}</td>`).join('')}</tr>`; }).join('')}</table>`;
  }

  const _sections = m => m.sections || [{ colonnes: m.colonnes, lignes: m.lignes }];

  /** Corps du mail. m : { libelle, intro, sections: [{ titre, colonnes, lignes }] ou colonnes et lignes, total, signature } ; logo : adresse de l'image. */
  function html(m, logo = 'cid:logo_lbf') {
    const p = `${POLICE}font-size:10pt;color:${NAVY};margin:14px 0 14px 0`;
    return `<div style="${POLICE}font-size:10pt;color:${NAVY}">${bandeau(m.libelle, logo)}<p style="${p}">${esc(m.intro)}</p>${_sections(m).map(s => (s.titre ? `<p style="${POLICE}font-size:10pt;font-weight:bold;color:${NAVY};margin:14px 0 2px 0">${esc(s.titre)}</p>` : '') + tableau(s.colonnes, s.lignes)).join('')}`
      + `<p style="${POLICE}font-size:8.5pt;color:#7a8199;margin:0 0 16px 0">${esc(m.total)}</p><p style="${p}">Cordialement,${m.signature ? `<br>${esc(m.signature)}` : ''}</p></div>`;
  }

  /** Version texte, pour le téléphone ou une messagerie sans mise en forme. */
  function texte(m) {
    return `${m.intro}\n\n${_sections(m).map(s => `${s.titre ? `${s.titre.toUpperCase()}\n` : ''}${s.colonnes.map(c => c.titre).join(' | ')}\n${s.lignes.map(l => l.filter(v => v !== '').join(' | ')).join('\n')}`).join('\n\n')}\n\n${m.total ? `${m.total}\n\n` : ''}Cordialement,${m.signature ? `\n${m.signature}` : ''}`;
  }

  function _base64(chaine) {
    let s = '';
    new TextEncoder().encode(chaine).forEach(o => { s += String.fromCharCode(o); });
    return btoa(s);
  }
  const _lignes = b64 => b64.replace(/.{76}/g, '$&\r\n');

  /** En-tête accentué : mots encodés de moins de 75 caractères, sans couper un caractère. */
  function _entete(chaine) {
    const mots = [];
    let bout = '';
    for (const c of chaine) {
      if (_base64(bout + c).length > 60) { mots.push(bout); bout = ''; }
      bout += c;
    }
    return [...mots, bout].map(x => `=?UTF-8?B?${_base64(x)}?=`).join('\r\n ');
  }

  /** Brouillon .eml : « X-Unsent » le fait ouvrir par Outlook comme un mail à envoyer. */
  function eml({ a, objet, corps, logoBase64 }) {
    const limite = 'lbf_commande_6f1c';
    return [
      ...(a ? [`To: ${a.replace(/[\r\n]/g, '')}`] : []), `Subject: ${_entete(objet)}`, 'X-Unsent: 1', 'MIME-Version: 1.0',
      `Content-Type: multipart/related; type="text/html"; boundary="${limite}"`, '',
      `--${limite}`, 'Content-Type: text/html; charset=utf-8', 'Content-Transfer-Encoding: base64', '',
      _lignes(_base64(`<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>${corps}</body></html>`)),
      `--${limite}`, 'Content-Type: image/png; name="logo_lbf.png"', 'Content-Transfer-Encoding: base64', 'Content-ID: <logo_lbf>',
      'Content-Disposition: inline; filename="logo_lbf.png"', '', _lignes(logoBase64), `--${limite}--`, ''].join('\r\n');
  }

  function mailto({ a, objet, texte: t }) {
    return `mailto:${encodeURIComponent(a || '').replace(/%40/g, '@').replace(/%3B|%2C/g, ',')}?subject=${encodeURIComponent(objet)}${t ? `&body=${encodeURIComponent(t.replace(/\n/g, '\r\n'))}` : ''}`;
  }

  const api = { html, texte, eml, mailto, tableau, bandeau };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else racine.CommandeMail = api;
})(typeof window !== 'undefined' ? window : globalThis);
