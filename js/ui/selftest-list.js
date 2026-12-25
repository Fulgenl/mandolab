/* MandoLab · comprobaciones del editor: lista de piezas y cables: búsqueda, orden y localizar (fase 66) */
(function (global) {
  'use strict';
  const CADE = global.CADE = global.CADE || {};
  const tests = CADE.Tests = CADE.Tests || { checks: [] };
  tests.checks.push(
        {
          name: 'Lista de piezas: grupos y referencias',
          run: function () {
            if (!CADE.PartsList) throw new Error('Falta CADE.PartsList');

            const project = {
              meta: { name: 'Cuadro de prueba' },
              components: [
                { id: 'c1', type: 'bobina-contactor', label: 'KM1', device: 'KM1' },
                { id: 'c2', type: 'bobina-contactor', label: 'KM2', device: 'KM2' },
                { id: 'c3', type: 'pulsador-na', label: 'SB1' },
                { id: 'c4', type: 'lampara', label: 'H1' }
              ],
              wires: []
            };

            const data = CADE.PartsList.inventory(project);
            const mando = data.groups.find(function (group) { return group.name === 'Mando'; });
            if (!mando) throw new Error('No se agrupó la categoría Mando');

            const coils = mando.rows.find(function (row) { return row.type === 'bobina-contactor'; });
            if (!coils || coils.count !== 2) throw new Error('La bobina no agrupa sus dos piezas');
            if (coils.items[0].label !== 'KM1' || coils.items[1].label !== 'KM2') {
              throw new Error('Las referencias no van ordenadas: ' +
                coils.items.map(function (item) { return item.label; }).join(', '));
            }
            if (data.summary.components !== 4 || data.summary.references !== 2) {
              throw new Error('El resumen no cuenta piezas y referencias');
            }
            if (CADE.PartsList.summary(project) !== '4 piezas · 0 cables · 2 referencias') {
              throw new Error('El resumen escrito no coincide');
            }

            return 'Dos bobinas agrupadas como KM1 y KM2';
          }
        },
        {
          name: 'Lista de cables: extremos, tramos y longitud',
          run: function () {
            const project = {
              meta: { name: 'Cableado' },
              components: [
                { id: 'c1', type: 'bobina-contactor', label: 'KM1', device: 'KM1' },
                { id: 'c3', type: 'pulsador-na', label: 'SB1' }
              ],
              wires: [
                {
                  id: 'w1', points: [[0, 0], [20, 0]],
                  from: { component: 'c1', terminal: 'A1' },
                  to: { component: 'c3', terminal: '13' }
                },
                {
                  id: 'w2', points: [[0, 0], [0, 20], [20, 20]],
                  from: { component: 'c1', terminal: 'A2' },
                  to: null
                }
              ]
            };

            const data = CADE.PartsList.inventory(project);
            const first = data.wires[0];
            const second = data.wires[1];

            if (first.from.text !== 'KM1 · A1' || first.to.text !== 'SB1 · 13') {
              throw new Error('Los extremos no usan la referencia: ' + first.from.text);
            }
            if (first.segments !== 1 || first.length !== 20) {
              throw new Error('Mal el primer cable: ' + first.segments + ' tramos, ' + first.length + ' px');
            }
            if (second.to.text !== 'Libre') {
              throw new Error('El extremo suelto no se marca como libre');
            }
            if (second.segments !== 2 || second.length !== 40) {
              throw new Error('Mal el cable en codo: ' + second.segments + ' tramos, ' + second.length + ' px');
            }

            return 'KM1 · A1 → SB1 · 13; extremo libre y 40 px en dos tramos';
          }
        },
        {
          name: 'Lista en CSV para hoja de cálculo',
          run: function () {
            const project = {
              meta: { name: 'Cuadro "A"; prueba' },
              components: [
                { id: 'c1', type: 'bobina-contactor', label: 'KM1', device: 'KM1' },
                { id: 'c2', type: 'bobina-contactor', label: 'KM2', device: 'KM2' }
              ],
              wires: [
                {
                  id: 'w1', points: [[0, 0], [20, 0]],
                  from: { component: 'c1', terminal: 'A1' },
                  to: { component: 'c2', terminal: 'A1' }
                }
              ]
            };

            const csv = CADE.PartsList.csv(project);

            if (typeof CADE.io.exportCsv !== 'function') {
              throw new Error('Falta la exportación CSV en CADE.io');
            }
            if (csv.indexOf('"Categoría";"Tipo";"Cantidad";"Referencias"') === -1) {
              throw new Error('Falta la cabecera de piezas');
            }
            if (csv.indexOf('"Bobina de contactor";2;"KM1, KM2"') === -1) {
              throw new Error('La fila agrupada no sale como se espera');
            }
            if (csv.indexOf('"Cable";"Desde";"Hasta";"Tramos";"Longitud (px)"') === -1) {
              throw new Error('Falta la cabecera de cables');
            }
            if (csv.indexOf('"KM1 · A1";"KM2 · A1"') === -1) {
              throw new Error('Los extremos no salen en el CSV');
            }
            if (csv.indexOf('""A""') === -1) {
              throw new Error('Las comillas del nombre no se escapan');
            }

            return 'Encabezados, agrupación y comillas escapadas';
          }
        },
        {
          name: 'Búsqueda en la lista de piezas y cables',
          run: function () {
            if (typeof CADE.PartsList.filter !== 'function') {
              throw new Error('Falta la búsqueda en CADE.PartsList');
            }

            const project = {
              meta: { name: 'Búsqueda' },
              components: [
                { id: 'c1', type: 'bobina-contactor', label: 'KM1', device: 'KM1' },
                { id: 'c2', type: 'pulsador-na', label: 'SB1' },
                { id: 'c3', type: 'lampara', label: 'H1' },
                { id: 'c4', type: 'magnetotermico', label: 'Q1' }
              ],
              wires: [
                {
                  id: 'w1', points: [[0, 0], [20, 0]],
                  from: { component: 'c1', terminal: 'A1' },
                  to: { component: 'c3', terminal: 'X1' }
                }
              ]
            };

            const data = CADE.PartsList.inventory(project);

            /* Sin consulta, el inventario pasa tal cual. */
            const empty = CADE.PartsList.filter(data, '   ');
            if (empty.groups.length !== data.groups.length || empty.wires.length !== data.wires.length) {
              throw new Error('Una consulta vacía no debe recortar la lista');
            }

            /* Mayúsculas y acentos no importan: «km1» y «lampara» encuentran. */
            const byRef = CADE.PartsList.filter(data, 'km1');
            const rows = byRef.groups.reduce(function (all, group) {
              return all.concat(group.rows);
            }, []);
            if (rows.length !== 1 || rows[0].items.length !== 1 ||
                rows[0].items[0].label !== 'KM1') {
              throw new Error('La referencia KM1 no filtra una sola fila');
            }
            if (byRef.shown.components !== 1) {
              throw new Error('El recuento de piezas visibles no coincide');
            }

            const byType = CADE.PartsList.filter(data, 'lampara');
            if (byType.groups.length !== 1 || byType.groups[0].rows[0].items[0].label !== 'H1') {
              throw new Error('El tipo sin acento no encuentra la lámpara');
            }

            /* La categoría y las palabras clave del catálogo también cuentan. */
            const byCategory = CADE.PartsList.filter(data, 'proteccion');
            if (byCategory.groups.length !== 1 ||
                byCategory.groups[0].rows[0].items[0].label !== 'Q1') {
              throw new Error('La categoría Protección no encuentra su pieza');
            }

            const byKeyword = CADE.PartsList.filter(data, 'automatico');
            if (byKeyword.groups.length !== 1 ||
                byKeyword.groups[0].rows[0].items[0].label !== 'Q1') {
              throw new Error('Las palabras clave del catálogo no se buscan');
            }

            /* Los cables se buscan por número o por extremo. */
            const byCable = CADE.PartsList.filter(data, 'cable 1');
            if (byCable.wires.length !== 1 || byCable.wires[0].number !== 1) {
              throw new Error('«cable 1» no encuentra el primer cable');
            }

            /* Sin coincidencias no se inventa nada. */
            const none = CADE.PartsList.filter(data, 'zzz');
            if (none.groups.length || none.wires.length ||
                none.shown.components !== 0 || none.shown.wires !== 0) {
              throw new Error('Una consulta sin resultados deja filas');
            }

            return 'Filtra por referencia, tipo y cable, sin acentos ni mayúsculas';
          }
        },
        {
          name: 'Ordenar las tablas del inventario',
          run: function () {
            if (typeof CADE.PartsList.order !== 'function') {
              throw new Error('Falta CADE.PartsList.order');
            }

            const project = {
              meta: { name: 'Orden' },
              components: [
                { id: 'c1', type: 'fusible', label: 'F1' },
                { id: 'c2', type: 'fusible', label: 'F2' },
                { id: 'c3', type: 'magnetotermico', label: 'Q1' },
                { id: 'c4', type: 'lampara', label: 'H1' },
                { id: 'c5', type: 'lampara', label: 'H2' }
              ],
              wires: [
                {
                  id: 'w1', points: [[0, 0], [100, 0]],
                  from: { component: 'c1', terminal: '1' },
                  to: { component: 'c4', terminal: '1' }
                },
                {
                  id: 'w2', points: [[0, 0], [0, 40]],
                  from: { component: 'c2', terminal: '1' },
                  to: { component: 'c5', terminal: '1' }
                },
                {
                  id: 'w3', points: [[0, 0], [20, 0], [20, 60]],
                  from: { component: 'c3', terminal: '1' },
                  to: null
                }
              ]
            };

            const data = CADE.PartsList.inventory(project);

            /* Sin orden se devuelve el mismo inventario, intacto. */
            if (CADE.PartsList.order(data, {}) !== data) {
              throw new Error('Sin orden no debe reconstruirse el inventario');
            }

            function protectionOf(view) {
              return view.groups.find(function (group) {
                return group.name === 'Protección';
              });
            }

            /* El catálogo pone antes el fusible; por cantidad ascendente debe
               quedar primero el magnetotérmico. */
            const asc = CADE.PartsList.order(data, {
              components: { key: 'count', direction: 'asc' }
            });
            const ascRows = protectionOf(asc).rows;
            if (ascRows[0].type !== 'magnetotermico' || ascRows[1].type !== 'fusible') {
              throw new Error('La cantidad ascendente no ordena la categoría');
            }

            const desc = CADE.PartsList.order(data, {
              components: { key: 'count', direction: 'desc' }
            });
            if (protectionOf(desc).rows[0].type !== 'fusible') {
              throw new Error('La cantidad descendente no ordena la categoría');
            }

            /* Las referencias ordenan F1 antes que Q1, y al revés. */
            const byRefs = CADE.PartsList.order(data, {
              components: { key: 'refs', direction: 'asc' }
            });
            if (protectionOf(byRefs).rows[0].type !== 'fusible') {
              throw new Error('Las referencias no ordenan');
            }
            const byRefsDesc = CADE.PartsList.order(data, {
              components: { key: 'refs', direction: 'desc' }
            });
            if (protectionOf(byRefsDesc).rows[0].type !== 'magnetotermico') {
              throw new Error('Las referencias descendentes no ordenan');
            }

            /* Los cables se ordenan todos juntos por longitud o tramos. */
            const byLength = CADE.PartsList.order(data, {
              wires: { key: 'length', direction: 'asc' }
            });
            const numbers = byLength.wires.map(function (wire) { return wire.number; });
            if (numbers.join(',') !== '2,3,1') {
              throw new Error('La longitud no ordena los cables: ' + numbers.join(','));
            }

            /* El orden se combina con el buscador: primero se filtra. */
            const filtered = CADE.PartsList.filter(data, 'proteccion');
            const combined = CADE.PartsList.order(filtered, {
              components: { key: 'count', direction: 'asc' }
            });
            const combinedRows = combined.groups[0].rows;
            if (combined.groups.length !== 1 ||
                combinedRows[0].type !== 'magnetotermico' ||
                combinedRows[0].count !== 1) {
              throw new Error('El orden no se combina con la búsqueda');
            }

            return 'Ordena por tipo, referencias, cantidad, tramos y longitud';
          }
        },
        {
          name: 'El cable se localiza desde la lista',
          run: function () {
            if (typeof CADE.PartsList.wireCenter !== 'function' ||
                typeof CADE.PartsList.locateWire !== 'function') {
              throw new Error('Falta la localización de cables en la lista');
            }

            /* El punto medio se mide por el recorrido, no por la caja: en una L
               el centro de la caja sería (50, 10) y el trazo pasa por (60, 0). */
            const elbow = CADE.PartsList.wireCenter({ points: [[0, 0], [100, 0], [100, 20]] });
            if (!elbow || elbow.x !== 60 || elbow.y !== 0) {
              throw new Error('El punto medio de la L no sigue el recorrido: ' +
                JSON.stringify(elbow));
            }

            const straight = CADE.PartsList.wireCenter({ points: [[100, 200], [300, 200]] });
            if (!straight || straight.x !== 200 || straight.y !== 200) {
              throw new Error('El punto medio del cable recto no es su centro');
            }

            const vertical = CADE.PartsList.wireCenter({ points: [[40, 0], [40, 100]] });
            if (!vertical || vertical.x !== 40 || vertical.y !== 50) {
              throw new Error('El punto medio del cable vertical no es su centro');
            }

            if (CADE.PartsList.wireCenter({ points: [[10, 10]] }) !== null ||
                CADE.PartsList.wireCenter({ points: [[10, 10], [10, 10]] }) !== null ||
                CADE.PartsList.wireCenter(null) !== null) {
              throw new Error('Un cable sin recorrido no debe inventar centro');
            }

            const project = CADE.io.project.normalize({
              format: 'mandolab',
              version: 1,
              meta: { name: 'Localizar cable' },
              components: [
                { id: 'c1', type: 'fuente-1f', x: 80, y: 80, label: 'G1' },
                { id: 'c2', type: 'lampara', x: 360, y: 80, label: 'H1' }
              ],
              wires: [
                {
                  id: 'w1', points: [[100, 100], [300, 100]],
                  from: { component: 'c1', terminal: 'L1' },
                  to: { component: 'c2', terminal: '1' }
                },
                {
                  id: 'w2', points: [[100, 120], [200, 120], [200, 140]],
                  from: { component: 'c1', terminal: 'N' },
                  to: { component: 'c2', terminal: '2' }
                }
              ]
            });

            /* El inventario, la búsqueda y el orden conservan el id del cable:
               es lo que lleva el botón del número hasta locateWire. */
            const data = CADE.PartsList.inventory(project);
            if (data.wires[0].id !== 'w1' || data.wires[1].id !== 'w2') {
              throw new Error('El inventario no conserva el id de cada cable');
            }
            const filtered = CADE.PartsList.filter(data, 'cable 2');
            if (filtered.wires.length !== 1 || filtered.wires[0].id !== 'w2') {
              throw new Error('La búsqueda no conserva el id del cable encontrado');
            }
            const ordered = CADE.PartsList.order(data, {
              wires: { key: 'length', direction: 'asc' }
            });
            if (ordered.wires[0].id !== 'w2') {
              throw new Error('El orden no conserva el id del cable');
            }

            CADE.Editor.load(project);
            if (CADE.PartsList.locateWire('w2') !== true) {
              throw new Error('locateWire no encontró el cable');
            }
            const selection = CADE.Editor.selection();
            if (selection.wires.length !== 1 || selection.wires[0].id !== 'w2') {
              throw new Error('El cable localizado no queda seleccionado');
            }
            if (CADE.PartsList.locateWire('no-existe') !== false) {
              throw new Error('locateWire aceptó un cable inexistente');
            }

            return 'El número del cable lo selecciona y la vista va a su punto medio';
          }
        },
  );
})(window);
