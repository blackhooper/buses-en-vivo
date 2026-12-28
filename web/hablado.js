// Cómo se dice en voz alta el nombre de una parada. En el archivo oficial, más de la mitad de los paraderos empieza por "Br.": una voz lee "be erre", no "barrio".
const hablado = (() => {
  const LARGAS = {
    'barrio': 'Br', 'urbanización': 'Urb', 'parque': 'Pq', 'calle': 'Cl|CL|Cll|CLL', 'carrera': 'Cra|cra|CRA|Cr|Kr|KR', 'transversal': 'Tv|TV', 'diagonal': 'Dg|DG', 'avenida calle': 'AC', 'avenida carrera': 'AK', 'avenida': 'Av|AV',
    'hospital': 'Hsp|Hosp', 'colegio': 'Col|IED|CED', 'universidad': 'Univ', 'parroquia': 'Pquia|Pquía', 'plaza': 'Pl', 'estación': 'Est', 'biblioteca': 'Bibl', 'conjunto': 'Conj', 'residencial': 'Res',
    'ciudad': 'Cdad', 'San': 'Sn', 'Santa': 'Sta', 'Santo': 'Sto', 'Nuestra': 'Ntra', 'Señora': 'Sra', 'Francisco': 'Fco', 'supermanzana': 'Smz', 'sector': 'Sec', 'etapa': 'Et', 'occidental': 'Occ', 'central': 'Cent', 'industrial': 'Ind', 'número': 'No',
    'banco': 'Bco', 'cámara': 'Cám', 'fundación': 'Fund', 'universitaria': 'Universit', 'instituto': 'Inst', 'técnico': 'Téc|Tec', 'nacional': 'Nac', 'comunal': 'Comun', 'empresarial': 'Emp', 'localidad': 'Loc', 'jardín': 'Jard', 'Arborizadora': 'Arb', 'República': 'Rep', 'bosque': 'Bq', 'quebrada': 'Qda', 'subestación': 'Sub(?=\\. )'
  }, SOLA = '(?<![\\p{L}\\d.])', FIN = '(?![\\p{L}\\d])';
  const cambios = [
    [/^Cable portal tunal$/i, 'Portal Tunal, TransMiCable'], [/(?<![\p{L}.])P\. ?(?=AM[EÉ]RICAS|El Dorado)/giu, 'Portal '], [/_/g, ' '], [/\bC\. (?=Cali\b)/g, 'Ciudad de '], [/\bAlimentacion\b/g, 'Alimentación'], [/ Alim(?![\p{L}])\.?/gu, ', alimentadores'], [/(?<![\p{L}])(?:Plat|PLT) ?(?=\d)/gu, ', plataforma '],
    [/(?<![\p{L}.])C\.? ?C\b\.?/gu, 'centro comercial '], [/(?<![\p{L}.])C\. ?R\b\.?/gu, 'conjunto residencial '], [/(?<![\p{L}.])U\. (?=\p{Lu})/gu, 'universidad '], [/(?<![\p{L}.])G(?:ral)?\. (?=Santander)/gu, 'General '],
    [/\.(?=\p{L}{2})/gu, '. '], [/(?<![\p{L}\d])K(?=\d)/gu, 'carrera '], [/(?<![\p{L}\d])(CLL?|KR|AC|AK|TV|DG)(?=\d)/gu, '$1 '],
    ...Object.entries(LARGAS).map(([larga, cortas]) => [new RegExp(`${SOLA}(?:${cortas})${FIN}(?!\\.\\p{L})\\.*`, 'gu'), larga]), [/(?<=\d ?[A-Z]? ?)BIS\b/g, 'bis'], [/(?<![\p{L}\d])1 de mayo/giu, 'Primero de Mayo'],
    [/(\d ?[A-Z]?(?: [Bb]is)?) ?S(?:ur)?(?![\p{L}\d/-])/gu, '$1 sur'], [/(?<![\p{L}\d])([NSEW])[/-]([NSEW])(?![\p{L}\d])/gu, (m, a, b) => `, sentido ${PUNTO[a]} ${PUNTO[b]},`], [/\bOf\.? (?=de )/g, 'Oficial '], [/ ?# ?/g, ' número '],
    [/((?:calle|carrera|diagonal|transversal) \d+ ?\p{L}{0,2}(?: bis)?(?: sur| este)?) ?-+ ?(?=(?:avenida )?(?:calle|carrera|diagonal|transversal) \d)/giu, '$1 con ']
  ];
  const PUNTO = { N: 'norte', S: 'sur', E: 'oriente', W: 'occidente' }, VALE = { I: 1, V: 5, X: 10 }, PAPAS = { VI: 'Sexto', X: 'Décimo' };
  /** Los números romanos: "Pablo VI" es Pablo Sexto, "Etapa V" es Etapa 5. Una I o una V sola solo cuenta al final o junto a sector, etapa o nivel. */
  function romano(m, antes, r, sigue) {
    if (PAPAS[r] && /(Pablo|P[ií]o) $/.test(antes)) return antes + PAPAS[r];
    if (r.length === 1 && !/(sector|etapa|nivel) $/i.test(antes) && !/^( ?$|[ ,-]*(y |[IVX]+\b|sector|etapa|nivel))/i.test(sigue)) return m;
    return antes + [...r].reduce((t, c, i) => t + (VALE[c] < (VALE[r[i + 1]] || 0) ? -1 : 1) * VALE[c], 0);
  }
  return nombre => {
    let t = nombre.replace(/[\s|]+/g, ' ').trim();
    for (const [de, a] of cambios) t = t.replace(de, a);
    t = t.replace(/(^|.*?[ -])(?<![\p{L}\d])([IVX]+)(?![\p{L}\d])/gu, (m, antes, r, i, todo) => romano(m, antes, r, todo.slice(i + m.length)));
    t = t.replace(/(?<![\p{L}\d.])(?:DEL?|L[AO]S?|EL|Y|SAN|SUR)(?![\p{L}\d.])/gu, w => w === 'SAN' ? 'San' : w.toLowerCase());
    // "TIGO" y "SENA" se dicen como palabras; en mayúscula sostenida, algunas voces las deletrean. "ICBF" sí se deletrea.
    t = t.replace(/(?<![\p{L}\d.])\p{Lu}{4,}(?![\p{L}\d])/gu, w => /[AEIOUÁÉÍÓÚ]/.test(w) && !/[^AEIOUÁÉÍÓÚ]{3}|^[^AEIOUÁÉÍÓÚ]{2}(?<![BCDFGPT][LR])|[^AEIOUÁÉÍÓÚLMNRSDZXC]$/.test(w) ? w[0] + w.slice(1).toLowerCase() : w);
    return t.replace(/\s*[()]\s*/g, ', ').replace(/ ?[-–/] ?/g, ', ').replace(/( ?, ?)+/g, ', ').replace(/\s+/g, ' ').replace(/[\s,.]+$/, '').replace(/^[\s,.]+/, '');
  };
})();
if (typeof module === 'object') module.exports = hablado;
