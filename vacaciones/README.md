# Calendario de vacaciones

Complemento independiente del portal: no modifica su página, sus módulos ni su API. La sesión existente del empleado se valida contra el portal y la respuesta del calendario se limita a su unidad.

## Desarrollo y publicación

- El sitio no necesita compilación; su raíz es esta carpeta.
- Incluye una función de Netlify (`netlify/functions/vacaciones.js`) que consulta la acción autenticada del Apps Script del portal; el Apps Script filtra las vacaciones antes de devolver únicamente los datos de la unidad validada.
- En Netlify, establece `vacaciones/` como **Base directory**; deja vacío el comando de build y usa `.` como **Publish directory**. La configuración de funciones y encabezados está en `netlify.toml`.
- No reemplaces el sitio con una carga manual de archivos estáticos desde Netlify: ese método no publica la función. Conecta el repositorio de GitHub usando `vacaciones/` como carpeta base, o despliega con Netlify CLI desde esa carpeta.
- GitHub Pages por sí solo no puede ejecutar el validador de sesión ni filtrar la respuesta en el servidor. Para publicar allí se requiere alojar esta función en un backend equivalente y configurar la URL de la API; no se debe reemplazar por un filtro de unidad solo en JavaScript.

## Activar acceso privado a la planilla

El Apps Script del portal debe actualizarse con el nuevo manejador `getCalendarioVacaciones` de `Codigo_GS_actual.gs.txt` y desplegarse como una nueva versión de la aplicación web. La aplicación web debe ejecutarse con la cuenta propietaria de la planilla; el manejador valida el token del portal y filtra los datos en el servidor. No despliegues el enlace del calendario en el portal hasta que la nueva acción esté publicada.

Luego, en la planilla, cambia **Acceso general** a **Restringido** y desactiva cualquier publicación desde **Archivo → Compartir → Publicar en la web**. El Apps Script ejecutado por su propietario seguirá leyendo la planilla; el navegador y Netlify ya no consultan Google Sheets directamente. Verifica una sesión válida desde el portal antes de activar el enlace para empleados.

## Enlace desde el portal

El portal muestra el enlace al seleccionar un permiso marcado como vacaciones y pasa el token de sesión actual en el fragmento de la URL. El fragmento no se envía en la solicitud HTTP y el calendario lo elimina de la barra de direcciones después de leerlo:

```js
const token = sessionStorage.getItem('ceez_sesion_token');
calendarLink.href = `https://TU-SITIO.netlify.app/#token=${encodeURIComponent(token || '')}`;
```

La aplicación no muestra otra unidad, no permite elegir una persona o unidad, y no guarda la simulación. El resumen lista solo las vacaciones próximas aprobadas de la unidad autenticada.

## Fuente y privacidad

El Apps Script valida el token contra la sesión del portal y devuelve solo los períodos aprobados de la unidad del empleado. La función Netlify solo adapta esa respuesta; no consulta Google Sheets directamente. Se incluyen únicamente filas marcadas como vacaciones y con estado `Aprobado_RRHH` o `Finalizado_RRHH`.

La planilla debe tener **Acceso general: Restringido** y no estar publicada en la web. Hasta completar ambos pasos, alguien podría consultar los datos fuera del calendario. La función y el calendario no escriben ni modifican la planilla.

## Pruebas

```sh
node --test tests/vacaciones.test.js tests/apps-script-calendar.test.js
```
