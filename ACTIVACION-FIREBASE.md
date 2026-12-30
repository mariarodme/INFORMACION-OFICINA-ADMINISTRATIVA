# Oficina administrativa compartida

La oficina utiliza exclusivamente el proyecto Firebase **oficina-administrativa**.
No utiliza el proyecto de Feriados ni el de Electricidad. Tareas, notas,
calendario, categorías, textos, tablas y papelera se guardan en Realtime Database.
Los temas, fuentes y tamaño de letra se conservan en cada navegador.

## Activación de la oficina pública

1. Abre el proyecto **oficina-administrativa** en Firebase Console.
2. En Authentication → Método de acceso, habilita **Anónimo**. No se requiere
   inicio de sesión visible, cuenta de Google ni contraseña.
3. En Realtime Database → Reglas, publica el archivo completo
   `database.rules.json` de este repositorio. No toques otros proyectos.
4. Publica la versión final en GitHub Pages.
5. Los registros anteriores de cada navegador se conservan localmente. En
   Configuración → Datos de la oficina, descarga una copia anterior y decide
   si deseas importar los registros anteriores. La importación es explícita; una vez publicada
   en Firebase, cualquier visitante de la oficina puede ver y modificar esos
   registros. No importes información confidencial, de identidad ni credenciales.

El acceso anónimo se crea automáticamente en cada navegador; las reglas no
convierten toda la base de datos en pública, sino que permiten el acceso
exclusivamente al nodo compartido de la oficina por las sesiones anónimas.
Esta configuración **no es un acceso privado**: cualquier visitante puede
obtener una sesión anónima y modificar la información compartida.

## Sincronización

Los registros compartidos se escriben con transacciones, un número de revisión y
validación. Cambios en registros diferentes se combinan; cambios incompatibles
en un mismo registro se detienen y permiten descargar una copia antes de cargar
la versión remota. Las tablas se consideran un registro completo.
Si se pierde internet, los cambios pendientes permanecen en memoria hasta que
se confirme el guardado; mantener esa pestaña abierta o descargar una copia.

Las reglas permiten lectura/escritura a cualquier visitante mediante una sesión anónima, solo en el nodo compartido de la oficina.
Los permisos de OneDrive son independientes: los enlaces ya presentes en el
HTML del repositorio se mantienen, y sus archivos deben tener permisos privados
configurados en OneDrive. No se agregan credenciales ni datos de oficina al repo.

## Pruebas

`node test-model.mjs` valida combinación de registros, colisiones, importaciones
y estructura de datos. La conexión real con Firebase debe probarse cuando se
publiquen las reglas públicas y se habilite el método Anónimo.
