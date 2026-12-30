# Oficina administrativa compartida

Esta versión mantiene el sitio y sus funciones actuales, pero almacena categorías,
subcategorías, textos, notas, tareas, eventos, tablas y papelera en el proyecto
Firebase **Control de Feriados**. No usa la base de datos pública de electricidad.
El sitio utiliza una aplicación web con nombre separado y sesión de Google por
pestaña/navegador. Los temas, fuentes y tamaño de letra siguen siendo locales.

## Antes de publicar esta versión

1. En Firebase Console, copia y guarda las reglas actuales de Realtime Database.
   Añade **solo** los dos nodos de `firebase-office-rules.fragment.json` al objeto
   `rules` existente. Conserva todas las demás reglas y el acceso predeterminado
   denegado a la raíz (`.read: false`, `.write: false`); si hay algún permiso
   más amplio en la raíz, revisa las reglas antes de publicar.
2. En Authentication, comprueba que Google esté habilitado. En los dominios
   autorizados debe figurar `mariarodme.github.io`.
3. Desde Authentication → Usuarios, copia el UID de la cuenta Google de la
   administradora. En Realtime Database → Datos, crea el nodo
   `officeAdminMembers` si no existe y añade un hijo con nombre igual a ese UID
   y valor de tipo texto `admin`. **No sustituyas el JSON completo de la base.**
   La cuenta administradora puede después autorizar o retirar miembros de tipo
   `staff` desde Configuración.
4. Publícalo en GitHub Pages cuando estén listos los permisos. Inicia sesión con
   la cuenta administradora y confirma que abre la oficina; prueba una cuenta
   no autorizada y después autorízala para verificar acceso.
5. Desde cada navegador que usó el sitio anterior: inicia sesión, entra en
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
