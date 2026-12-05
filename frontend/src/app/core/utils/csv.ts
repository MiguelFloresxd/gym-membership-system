/**
 * Descarga una tabla como archivo .csv, sin pedir nada al servidor: el
 * archivo se arma aquí, en el navegador, con los datos que ya se muestran.
 *
 * - Una celda con coma, comillas o salto de línea va entre comillas, y sus
 *   comillas se duplican ("Pérez, Ana" -> "\"Pérez, Ana\"").
 * - \uFEFF al inicio (BOM) le avisa a Excel que el texto es UTF-8; sin
 *   eso, «Lucía» se abre como «LucÃ­a».
 */
export function descargarCsv(nombreArchivo: string, encabezados: string[], filas: (string | number)[][]): void {
  const celda = (valor: string | number): string => {
    const texto = String(valor);
    return /[",\r\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
  };

  const lineas = [encabezados, ...filas].map((fila) => fila.map(celda).join(','));
  const archivo = new Blob(['\uFEFF' + lineas.join('\r\n')], { type: 'text/csv;charset=utf-8' });

  // Un enlace temporal con "download" hace que el navegador guarde el
  // archivo en vez de abrirlo. Se hace clic por código y se descarta.
  const url = URL.createObjectURL(archivo);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombreArchivo;
  enlace.click();
  URL.revokeObjectURL(url);
}
