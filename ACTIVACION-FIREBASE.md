# Oficina administrativa compartida

Esta versión mantiene el sitio y sus funciones actuales, pero almacena categorías,
subcategorías, textos, notas, tareas, eventos, tablas y papelera en un proyecto
Firebase **exclusivo de Oficina Administrativa Monte Carlo**. No utiliza el proyecto
Control de Feriados ni la base de datos de electricidad.
El sitio utiliza sesión de Google aislada y los permisos son independientes.
Los temas, fuentes y tamaño de letra siguen siendo locales.

## Antes de publicar esta versión

1. En [Firebase Console](https://console.firebase.google.com/), crea un **proyecto
   nuevo** llamado Oficina Administrativa Monte Carlo. No selecciones un proyecto
   existente. La página sigue alojada en GitHub Pages.
2. En el proyecto nuevo, crea Realtime Database en **modo bloqueado**. Abre la
   pestaña Reglas y publica el archivo completo `database.rules.json` de este
   repositorio, exclusivamente en el proyecto nuevo.
3. En Authentication, habilita Google como proveedor y agrega
   `mariarodme.github.io` a los dominios autorizados. No hace falta activar el
   acceso anónimo para este espacio privado.
4. En Configuración del proyecto → General → Tus apps, registra una app web
   (sin Firebase Hosting). Copia la configuración web completa, con
   `apiKey`, `authDomain`, `databaseURL`, `projectId` y `appId`. Si no
   aparece `databaseURL`, copia la URL de Realtime Database del proyecto nuevo.
   Guárdala en `office-config.js`. No uses contraseñas ni claves de servicio.
5. En la versión preparada, inicia sesión una vez para registrar la cuenta
   administradora en Authentication. Desde Authentication → Usuarios, copia
   el UID **del proyecto nuevo** de su cuenta Google. En Realtime Database →
   Datos, crea el nodo `officeAdminMembers` y añade un hijo con nombre igual a
   ese UID y valor de tipo texto `admin`. **No importes ni sustituyas el JSON
   de ninguna otra aplicación.** La administradora puede autorizar o retirar
   miembros de tipo `staff` desde Configuración. Alternativamente puedes crear
   esa cuenta mediante el flujo de prueba antes de publicar.
6. Verifica que solo la administradora y los colaboradores autorizados puedan
   ingresar. Publica la versión final en GitHub Pages cuando esté comprobada.
7. Desde cada navegador que usó el sitio anterior: inicia sesión, entra en
   Configuración → Datos de la oficina, descarga la copia anterior e importa
   los datos de esa computadora. La importación inicial conserva los datos
   existentes; las importaciones posteriores agregan nuevos registros sin
   reemplazar coincidencias distintas. Si existen conflictos, se conservan en
   la copia local anterior para resolverlos manualmente. No se eliminan claves
   `mio_*` previas.

## Sincronización

Los registros compartidos se escriben con transacciones, un número de revisión y
validación. Cambios en registros diferentes se combinan; cambios incompatibles
en un mismo registro se detienen y permiten descargar una copia antes de cargar
la versión remota. Las tablas se consideran un registro completo.
Si se pierde internet, los cambios pendientes permanecen en memoria hasta que
se confirme el guardado; mantener esa pestaña abierta o descargar una copia.

Las reglas restringen lectura/escritura a las cuentas autorizadas por Google.
Los permisos de OneDrive son independientes: los enlaces ya presentes en el
HTML del repositorio se mantienen, y sus archivos deben tener permisos privados
configurados en OneDrive. No se agregan credenciales ni datos de oficina al repo.

## Pruebas

`node test-model.mjs` valida combinación de registros, colisiones, importaciones
y estructura de datos. La conexión real con Firebase debe probarse cuando se
publiquen las reglas y se autorice la cuenta administradora.
