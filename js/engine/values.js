/* ==========================================================================
   MandoLab · motor · valores de placa
   Tensión, potencia y rendimiento de las cargas, y la intensidad nominal que
   se deduce de ellos. No calcula la tensión real de la red: usa los valores
   que el usuario escribe en el inspector. Sin DOM.
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};
  const engine = CADE.engine = CADE.engine || {};

  /* Valores de partida habituales en un cuadro de 230/400 V. El usuario
     puede cambiarlos en el inspector; no son una medición del circuito. */
  const RATINGS = {
    'lampara': { voltage: 230, power: 60 },
    'zumbador': { voltage: 230, power: 10 },
    'resistencia': { voltage: 230, power: 1000 },
    'electrovalvula': { voltage: 230, power: 12 },
    'motor-1f': { voltage: 230, power: 750, cosphi: 0.85, efficiency: 0.75 },
    'motor-3f': { voltage: 400, power: 1500, cosphi: 0.85, efficiency: 0.8 },
    'motor-3f-6b': { voltage: 400, power: 1500, cosphi: 0.85, efficiency: 0.8 },
    'bobina-contactor': { voltage: 230, power: 7 },
    'temporizador': { voltage: 230, power: 5 }
  };

  const LIMITS = {
    voltage: [12, 690],
    power: [0.1, 100000],
    cosphi: [0.3, 1],
    efficiency: [0.3, 1]
  };

  /* Tensión de red de las fuentes. No es la tensión de placa de una carga:
     el motor comprueba presencia de potencial, no un valor medido. */
  const SOURCES = {
    'fuente-1f': { voltage: 230 },
    'fuente-3f': { voltage: 400 }
  };

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function number(value, fallback) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }

  function defaults(type) {
    const base = RATINGS[type];
    if (!base) return {};

    const out = {};
    Object.keys(base).forEach(function (key) {
      out[key] = base[key];
    });
    return out;
  }

  function isRated(type) {
    return Boolean(RATINGS[type]);
  }

  function isSource(type) {
    return Boolean(SOURCES[type]);
  }

  function sourceDefaults(type) {
    const base = SOURCES[type];
    return base ? { voltage: base.voltage } : {};
  }

  function sourceVoltageOf(component) {
    const type = component && component.type;
    const base = SOURCES[type];
    if (!base) return 0;

    const props = (component && component.props) || {};
    return clamp(
      number(props.voltage, base.voltage),
      LIMITS.voltage[0],
      LIMITS.voltage[1]
    );
  }

  /* Devuelve los valores saneados y la intensidad nominal. En los motores se
     aplica cos φ y rendimiento; en el resto, la carga se toma como resistiva
     (P = U · I) para no fingir un cálculo que el motor no hace. */
  function ratingOf(component) {
    const type = component && component.type;
    const base = RATINGS[type];
    if (!base) return null;

    const props = (component && component.props) || {};
    const voltage = clamp(number(props.voltage, base.voltage), LIMITS.voltage[0], LIMITS.voltage[1]);
    const power = clamp(number(props.power, base.power), LIMITS.power[0], LIMITS.power[1]);
    const cosphi = clamp(number(props.cosphi, base.cosphi || 1), LIMITS.cosphi[0], LIMITS.cosphi[1]);
    const efficiency = clamp(
      number(props.efficiency, base.efficiency || 1),
      LIMITS.efficiency[0],
      LIMITS.efficiency[1]
    );

    let current = power / voltage;

    if (type === 'motor-1f') {
      current = power / (voltage * cosphi * efficiency);
    } else if (type.indexOf('motor-3f') === 0) {
      current = power / (Math.sqrt(3) * voltage * cosphi * efficiency);
    }

    return {
      type: type,
      voltage: voltage,
      power: power,
      cosphi: cosphi,
      efficiency: efficiency,
      current: current
    };
  }

  function currentOf(component) {
    const rating = ratingOf(component);
    return rating ? rating.current : 0;
  }

  engine.values = {
    ratings: RATINGS,
    sources: SOURCES,
    limits: LIMITS,
    defaults: defaults,
    isRated: isRated,
    isSource: isSource,
    sourceDefaults: sourceDefaults,
    sourceVoltageOf: sourceVoltageOf,
    ratingOf: ratingOf,
    currentOf: currentOf
  };
})(window);
