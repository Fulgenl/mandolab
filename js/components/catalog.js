/* ==========================================================================
   MandoLab · catálogo de componentes
   Metadatos de la primera versión: categorías, nombres y descripciones.
   Los símbolos SVG llegarán en la fase 2 y compartirán estos mismos "type".
   ========================================================================== */

(function (global) {
  'use strict';

  const CADE = global.CADE = global.CADE || {};

  const categories = [
    {
      id: 'alimentacion',
      name: 'Alimentación',
      items: [
        { type: 'fuente-1f', name: 'Fuente monofásica', hint: 'L, N y PE' },
        { type: 'fuente-3f', name: 'Fuente trifásica', hint: 'L1, L2, L3, N y PE' }
      ]
    },
    {
      id: 'proteccion',
      name: 'Protección',
      items: [
        { type: 'fusible', name: 'Fusible', hint: 'Unipolar', keywords: 'cortacircuitos' },
        { type: 'fusible-3p', name: 'Fusible trifásico', hint: '3 polos', keywords: 'cortacircuitos trifasico' },
        { type: 'magnetotermico', name: 'Magnetotérmico', hint: '3 polos', keywords: 'interruptor automatico' },
        { type: 'magnetotermico-1p', name: 'Magnetotérmico unipolar', hint: '1 polo · solo fase', keywords: 'interruptor automatico unipolar monofasico' },
        { type: 'magnetotermico-2p', name: 'Magnetotérmico bipolar', hint: '2 polos · fase y neutro', keywords: 'interruptor automatico bipolar monofasico' },
        { type: 'magnetotermico-4p', name: 'Magnetotérmico tetrapolar', hint: '4 polos · tres fases y neutro', keywords: 'interruptor automatico tetrapolar' },
        { type: 'diferencial', name: 'Interruptor diferencial', hint: '4 polos · 30 mA', keywords: 'idl' },
        { type: 'diferencial-2p', name: 'Diferencial bipolar', hint: '2 polos · 30 mA', keywords: 'idl bipolar monofasico' },
        { type: 'rele-termico', name: 'Relé térmico', hint: '3 polos + contacto 95-96', keywords: 'termico sobrecarga' },
        { type: 'guardamotor', name: 'Guardamotor', hint: '3 polos · sobrecarga y cortocircuito', keywords: 'disyuntor motor termico magnetico' },
        { type: 'contacto-termico-nc', name: 'Contacto de disparo NC', hint: '95-96 · abre al disparar', keywords: 'auxiliar termico guardamotor sobrecarga' },
        { type: 'contacto-termico-na', name: 'Contacto de disparo NA', hint: '97-98 · cierra al disparar', keywords: 'auxiliar termico guardamotor averia señal' }
      ]
    },
    {
      id: 'mando',
      name: 'Mando',
      items: [
        { type: 'pulsador-na', name: 'Pulsador NA', hint: 'Contacto 13-14', keywords: 'boton marcha' },
        { type: 'pulsador-nc', name: 'Pulsador NC', hint: 'Contacto 21-22', keywords: 'boton paro' },
        { type: 'pulsador-doble', name: 'Pulsador doble', hint: '1 NA + 1 NC', keywords: 'boton marcha paro combinado' },
        { type: 'interruptor', name: 'Interruptor', hint: 'Unipolar · se queda en su posición', keywords: 'interruptor manual conmutador' },
        { type: 'seta-emergencia', name: 'Paro de emergencia', hint: 'Seta NC · enclavada', keywords: 'emergencia seta hongo' },
        { type: 'selector-2p', name: 'Selector 2 posiciones', hint: 'Contacto conmutado', keywords: 'conmutador' },
        { type: 'selector-3p', name: 'Selector 3 posiciones', hint: '1-0-2 · dos contactos NA', keywords: 'conmutador manual automatico' },
        { type: 'final-carrera', name: 'Final de carrera', hint: '1 NA + 1 NC', keywords: 'limite' },
        { type: 'termostato', name: 'Termostato', hint: 'NC · abre por temperatura', keywords: 'temperatura calor frio' },
        { type: 'termostato-na', name: 'Termostato NA', hint: 'NA · cierra por temperatura', keywords: 'temperatura calor frio na normalmente abierto' },
        { type: 'presostato', name: 'Presostato', hint: 'NC · abre por presión', keywords: 'presion aire agua' },
        { type: 'presostato-na', name: 'Presostato NA', hint: 'NA · cierra por presión', keywords: 'presion aire agua normalmente abierto' },
        { type: 'flotador', name: 'Flotador de nivel', hint: 'NC · abre por nivel', keywords: 'nivel agua deposito cisterna' },
        { type: 'flotador-na', name: 'Flotador de nivel NA', hint: 'NA · cierra por nivel', keywords: 'nivel agua deposito cisterna normalmente abierto' },
        { type: 'detector', name: 'Detector de proximidad', hint: 'NA · cierra al detectar', keywords: 'inductivo capacitivo sensor fotocelula' },
        { type: 'bobina-contactor', name: 'Bobina de contactor', hint: 'A1-A2', keywords: 'rele contactor' },
        { type: 'contacto-aux-na', name: 'Contacto auxiliar NA', hint: '13-14', keywords: 'abierto' },
        { type: 'contacto-aux-nc', name: 'Contacto auxiliar NC', hint: '21-22', keywords: 'cerrado' },
        { type: 'contacto-conmutado', name: 'Contacto conmutado', hint: '11 común · 12 NC · 14 NA', keywords: 'inversor rele auxiliar' },
        { type: 'temporizador', name: 'Temporizador', hint: 'A la conexión y a la desconexión', keywords: 'temporizacion retardo rele' },
        { type: 'contacto-temp-na', name: 'Contacto temporizado NA', hint: '67-68 · cierra con retardo', keywords: 'temporizado retardo' },
        { type: 'contacto-temp-nc', name: 'Contacto temporizado NC', hint: '55-56 · abre con retardo', keywords: 'temporizado retardo' }
      ]
    },
    {
      id: 'potencia',
      name: 'Potencia',
      items: [
        { type: 'contacto-potencia-3p', name: 'Contacto de potencia 3P', hint: '1-2, 3-4, 5-6', keywords: 'trifasico' },
        { type: 'contactor-inversor-3p', name: 'Contactor inversor 3P', hint: 'Cruza dos fases · giro inverso', keywords: 'inversion giro reversa marcha atras' },
        { type: 'contacto-potencia-2p', name: 'Contacto de potencia 2P', hint: '1-2, 3-4', keywords: 'bipolar monofasico' },
        { type: 'seccionador-3p', name: 'Seccionador trifásico', hint: '3 polos · apertura manual', keywords: 'interruptor general' }
      ]
    },
    {
      id: 'cargas',
      name: 'Cargas',
      items: [
        { type: 'lampara', name: 'Lámpara / piloto', hint: 'H', keywords: 'luz indicador' },
        { type: 'zumbador', name: 'Zumbador', hint: 'Aviso acústico', keywords: 'timbre bocina' },
        { type: 'resistencia', name: 'Resistencia calefactora', hint: 'Carga resistiva', keywords: 'calefaccion estufa' },
        { type: 'electrovalvula', name: 'Electroválvula', hint: 'Bobina A1-A2', keywords: 'valvula solenoide' },
        { type: 'motor-1f', name: 'Motor monofásico', hint: 'M 1~', keywords: 'motor' },
        { type: 'motor-3f', name: 'Motor trifásico', hint: 'M 3~', keywords: 'motor' },
        { type: 'motor-3f-6b', name: 'Motor trifásico 6 bornes', hint: 'U1-V1-W1 / U2-V2-W2', keywords: 'motor estrella triangulo arranque devanados' }
      ]
    },
    {
      id: 'automatas',
      name: 'Autómatas',
      items: [
        { type: 'automata', name: 'Autómata compacto', hint: '6 entradas · 4 salidas', keywords: 'plc automata programable rele ladder contactos logica' }
      ]
    },
    {
      id: 'neumatica',
      name: 'Neumática',
      items: [
        { type: 'compresor', name: 'Fuente de aire', hint: 'Compresor', keywords: 'neumatica aire presion' },
        { type: 'unidad-aire', name: 'Unidad de mantenimiento', hint: 'Filtro y regulador', keywords: 'neumatica frl lubricador' },
        { type: 'valvula-32-pulsador', name: 'Válvula 3/2 pulsador', hint: 'Retorno por muelle', keywords: 'neumatica manual' },
        { type: 'valvula-32-electro', name: 'Válvula 3/2 eléctrica', hint: 'Bobina y muelle', keywords: 'neumatica electrovalvula' },
        { type: 'valvula-52-palanca', name: 'Válvula 5/2 palanca', hint: 'Se queda puesta', keywords: 'neumatica manual' },
        { type: 'valvula-52-electro', name: 'Válvula 5/2 eléctrica', hint: 'Bobina y muelle', keywords: 'neumatica electrovalvula monoestable' },
        { type: 'valvula-52-biestable', name: 'Válvula 5/2 biestable', hint: 'Dos bobinas', keywords: 'neumatica electrovalvula memoria' },
        { type: 'regulador-caudal', name: 'Regulador de caudal', hint: 'Con antirretorno', keywords: 'neumatica estrangulador velocidad' },
        { type: 'cilindro-simple', name: 'Cilindro simple efecto', hint: 'Retorno por muelle', keywords: 'neumatica actuador' },
        { type: 'cilindro-doble', name: 'Cilindro doble efecto', hint: 'Dos bocas', keywords: 'neumatica actuador' }
      ]
    },
    {
      id: 'conexion',
      name: 'Conexión',
      items: [
        { type: 'borne', name: 'Borne', hint: 'Punto de unión', keywords: 'terminal regleta' },
        { type: 'enlace', name: 'Enlace', hint: 'Continúa donde haya otro igual', keywords: 'conector pagina hoja referencia continuidad salto' }
      ]
    }
  ];

  const byType = Object.create(null);
  let total = 0;

  categories.forEach(function (category) {
    category.items.forEach(function (item) {
      item.category = category.id;
      byType[item.type] = item;
      total += 1;
    });
  });

  CADE.Catalog = {
    categories: categories,
    all: function () {
      return categories.reduce(function (items, category) {
        return items.concat(category.items);
      }, []);
    },
    find: function (type) {
      return byType[type] || null;
    },
    count: function () {
      return total;
    }
  };
})(window);
