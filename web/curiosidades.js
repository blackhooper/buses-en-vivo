// Curiosidades de TransMilenio para la notificación del viaje. Solo datos comprobados: cada uno dice de qué página oficial sale. Fecha de revisión: 23 de diciembre de 2026.
// Lo que puede cambiar con el tiempo lleva el año en la frase. donde: si el viaje pasa por ahí, sale de primero.
const Curiosidades = (() => {
  const llano = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const LISTA = [
    // https://bogota.gov.co/mi-ciudad/movilidad/bogota-celebra-25-anos-de-operacion-de-transmilenio y https://bogota.gov.co/mi-ciudad/movilidad/18-anos-de-transmilenio
    { t: 'TransMilenio arrancó el 18 de diciembre de 2000, entre el Portal 80 y la estación Tercer Milenio.', donde: /^(portal (de la )?80|tercer milenio)/ },
    { t: 'El primer día de TransMilenio viajaron 18.618 personas. En 2025, el sistema ya pasaba de 4 millones de viajes al día.' },
    { t: 'La empresa TRANSMILENIO S. A. nació el 13 de octubre de 1999, más de un año antes del primer viaje.' },
    { t: 'En 2025 había más de 174 murales y 194 tótems de arte en TransMilenio.' },
    { t: 'En 2025, los 27 puntos de TransMiBici tenían 8.001 cupos para dejar la bicicleta.' },
    // https://bogota.gov.co/internacional/transmilenio-cumple-25-anos-una-idea-que-cambio-bogota
    { t: 'La idea de los buses por carril propio tiene raíces en Curitiba, Brasil. Bogotá la adaptó y la hizo más grande.' },
    // https://bogota.gov.co/mi-ciudad/movilidad/por-que-han-cambiado-de-nombre-estaciones-de-transmilenio-bogota
    { t: 'La estación 7 de Agosto antes se llamaba Simón Bolívar.', donde: /^7 de agosto/ },
    { t: 'La estación Movistar Arena antes se llamaba Coliseo.', donde: /^movistar arena/ },
    { t: 'Algunas estaciones llevan el nombre de una empresa o entidad que paga por eso. Esa plata ayuda a sostener el sistema.' },
    // https://bogota.gov.co/en/node/282930
    { t: 'TransMiCable de Ciudad Bolívar tiene 163 cabinas. En 2025 movía unas 25.500 personas al día.', donde: /^(portal tunal|juan pablo ii|manitas|mirador)/ },
    // https://bogota.gov.co/mi-ciudad/cultura-recreacion-y-deporte/prestamo-de-libros-y-material-digital-en-transmilenio-bogota-2026
    { t: 'En 12 estaciones y portales hay BibloEstaciones: prestan libros gratis para leer en el camino.' },
    ...['Banderas', 'Portal Américas', 'General Santander', 'Portal 20 de Julio', 'Portal El ?Dorado', 'Portal Suba', 'Portal Sur', 'Portal Usme', 'Ricaurte'].map(n => ({ t: `En ${n.replace(' ?', ' ')} hay una BibloEstación: puedes leer ahí o llevarte un libro prestado, gratis.`, donde: new RegExp('^' + llano(n)), solo: true })),
    // https://bogota.gov.co/node/275486
    { t: 'Afuera de la estación Bicentenario hay un mural de 200 metros cuadrados hecho con tapas plásticas recicladas.', donde: /^bicentenario/ },
    // https://bogota.gov.co/en/node/282444
    { t: 'Los portales 20 de Julio, Norte y El Dorado tienen murales inspirados en películas colombianas.', donde: /^portal (20 de julio|norte|el ?dorado)/ },
    // https://bogota.gov.co/en/node/222478
    { t: 'Entre las estaciones Calle 187 y Héroes hay 35 tótems pintados por artistas de Usaquén y Suba.', donde: /^(calle 187|terminal|calle 1[0-6]\d|toberin|cardio|mazuren|alcala|prado|pepe sierra|virrey|calle 85|heroes)/ },
    // https://bogota.gov.co/en/node/310369
    { t: 'En 2026 llegaron a Bogotá 50 buses duales articulados eléctricos. Según la Alcaldía, son los primeros del mundo de ese tipo.' },
    // https://bogota.gov.co/mi-ciudad/movilidad/transmilenio-tiene-nuevo-transmibici-estacion-ricaurte-centro-bogota
    { t: 'El TransMiBici de la estación Ricaurte tiene 165 cupos para bicicletas.', donde: /^ricaurte/ }
  ];
  return {
    LISTA,
    /** Las de los sitios del viaje primero y las demás en cualquier orden. nombres: las estaciones por donde pasa. */
    para(nombres, azar = Math.random) {
      const n = nombres.map(llano), va = c => !!c.donde && n.some(x => c.donde.test(x)), mezcla = l => l.map(c => [azar(), c.t]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
      return [...mezcla(LISTA.filter(va)), ...mezcla(LISTA.filter(c => !va(c) && !c.solo))];
    }
  };
})();
if (typeof module === 'object') module.exports = Curiosidades;
