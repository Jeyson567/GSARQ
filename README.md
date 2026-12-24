# GS ARQUITECTURA
## Control de Proyectos y Gastos

Sistema web interno para que GS Arquitectura registre proyectos, presupuestos, gastos, historial financiero y reportes PDF.

La aplicación usa HTML, CSS y JavaScript Vanilla, con Firebase Authentication, Cloud Firestore y Firebase Hosting.

## Qué resuelve

- Crear y consultar proyectos de la empresa.
- Registrar, editar y anular gastos sin borrar movimientos.
- Controlar presupuesto inicial, presupuesto vigente, inversión y saldo.
- Conservar el historial de cambios de presupuesto y la auditoría.
- Generar reportes PDF profesionales.
- Consultar indicadores generales en el panel de inicio.

Los montos se guardan en centavos enteros para evitar errores de punto flotante. En pantalla se muestran en quetzales, por ejemplo `Q1,250.00`.

## Arquitectura

```
login.html
index.html
css/
js/
  firebase/
  services/
  modules/
  utils/
  pdf/
assets/
firestore.rules
firestore.indexes.json
firebase.json
```

Colecciones de Firestore:

- `usuarios/{uid}`
- `miembros/{uid}`
- `invitaciones/{codigo}`
- `proyectos/{proyectoId}`
- `proyectos/{proyectoId}/gastos/{gastoId}`
- `proyectos/{proyectoId}/historial/{eventoId}`
- `proyectos/{proyectoId}/historialPresupuesto/{movimientoId}`
- `configuracion/general`

## Modelo de acceso

El botón **INICIAR SESIÓN** usa autenticación anónima de Firebase y reutiliza la sesión persistente.

La autenticación anónima identifica una sesión, no a un miembro de la empresa. Por eso el sistema exige un código de invitación de un solo uso antes de permitir el trabajo interno.

Flujo:

1. El usuario pulsa **INICIAR SESIÓN**.
2. Si no hay sesión, se crea una sesión anónima. Si ya existe, se reutiliza.
3. Si el UID no está en `miembros`, se solicita un código de invitación.
4. Si no hay perfil, se solicita el nombre visible.
5. El UID autenticado queda registrado como autor de cada movimiento.

Cualquier visitante puede abrir la pantalla de acceso, pero no puede leer ni escribir proyectos o gastos sin una invitación válida.

No existe registro público ni panel de administración.

## Configuración manual en Firebase Console

Proyecto: `gsarq-90242`

La clave API entregada en el requerimiento tenía un carácter distinto al de la app web registrada. El sistema usa la configuración real obtenida desde Firebase CLI:
`AIzaSyAL_VFC4b-Zmz43_5aAebG7QZ-AHh5r6NE`.

1. Abra [Firebase Console](https://console.firebase.google.com/) y entre al proyecto `gsarq`.
2. Vaya a **Authentication > Sign-in method** y habilite **Anonymous**.
3. Vaya a **Authentication > Settings > Authorized domains** y confirme:
   - `localhost`
   - `gsarq-90242.firebaseapp.com`
   - `gsarq-90242.web.app`
4. Confirme que Cloud Firestore esté creado en modo nativo.
5. Publique las reglas e índices de este repositorio.
6. Cree la primera invitación desde Firestore, porque todavía no existe un miembro que pueda generarla desde la aplicación.

### Primera invitación

La autenticación anónima, las reglas y los índices ya quedaron publicados en `gsarq-90242`.

La base estaba vacía. Se creó la invitación inicial y se usó para comprobar el acceso. El código disponible para el siguiente arquitecto es:

`MS2V-KJ7T-QHM5`

Úselo una sola vez en la pantalla de acceso. Después, cualquier miembro puede generar nuevas invitaciones desde **Mi perfil**.

Si ese código ya fue usado, cree otro documento en Firestore:

- Colección: `invitaciones`
- ID del documento: un código con formato `XXXX-XXXX-XXXX`
- Campos:
  - `codigo` (string): el mismo código del ID
  - `usado` (boolean): `false`
  - `activo` (boolean): `true`
  - `creadoPor` (string): `consola`
  - `creadoEn` (timestamp): fecha actual

## Ejecutar en local

Los módulos ES6 requieren un servidor HTTP. No abra los archivos con `file://`.

Desde la carpeta del proyecto:

```bash
npx --yes serve .
```

Luego abra la URL local que indique el servidor, normalmente `http://localhost:3000/login.html`.

También puede usar Firebase Hosting en local:

```bash
firebase serve --project gsarq-90242
```

## Publicar reglas, índices y hosting

Con Firebase CLI autenticado:

```bash
firebase deploy --only firestore:rules,firestore:indexes --project gsarq-90242
firebase deploy --only hosting --project gsarq-90242
```

O todo junto:

```bash
firebase deploy --project gsarq-90242
```

La aplicación quedará disponible en:

- https://gsarq-90242.web.app
- https://gsarq-90242.firebaseapp.com

## Pruebas locales de lógica

```bash
node tests/unit.test.mjs
```

Estas pruebas validan montos, formatos, validaciones y exclusión de gastos anulados. No escriben datos en Firebase.

## Comprobantes

El plan Spark no se usa con Storage. Cada gasto puede guardar:

- número de factura o recibo
- referencia externa opcional

Si se selecciona una imagen local, solo permanece en la sesión del navegador. No se guarda en Base64 dentro de Firestore.

## Integridad financiera

- Los gastos no se eliminan: se anulan.
- Los proyectos con movimientos no se eliminan.
- El historial y el historial de presupuesto son de solo creación.
- Cada alta, edición o anulación de gasto actualiza el proyecto en la misma transacción.
- Las reglas de Firestore impiden alterar el UID del creador y bloquean cambios arbitrarios de totales.
- En el detalle del proyecto, los indicadores se verifican contra los gastos originales.

## Limitaciones vigentes

- Firebase Spark tiene cuotas diarias de lectura y escritura.
- El módulo global de gastos consulta los movimientos por proyecto; es adecuado para el volumen de una oficina de arquitectura, no para un histórico masivo.
- La autenticación anónima más invitación reduce el acceso público, pero no sustituye una identidad corporativa nominativa.
- Los comprobantes gráficos no quedan almacenados de forma permanente.
- Si se pierden todas las sesiones anónimas y no hay invitaciones disponibles, un miembro existente debe generar un código nuevo. Si no queda ningún miembro con sesión, hay que crear otra invitación desde Console.
