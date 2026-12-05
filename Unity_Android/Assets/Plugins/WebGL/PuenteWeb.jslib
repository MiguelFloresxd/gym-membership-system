// Funciones JavaScript que Unity llama desde C# (AndroidPuente.cs, con [DllImport("__Internal")]).
mergeInto(LibraryManager.library, {
  // Unity -> Angular: unity-puente.ts escucha el evento 'unity-mensaje'.
  EnviarAlHostWeb: function (tipo, valor) {
    var detalle = { tipo: UTF8ToString(tipo), valor: UTF8ToString(valor) };
    window.dispatchEvent(new CustomEvent('unity-mensaje', { detail: detalle }));
  },

  // Angular deja la configuración en window.visorConfig ANTES de crear Unity.
  ObtenerConfigInicialWeb: function () {
    var texto = window.visorConfig || '';
    var largo = lengthBytesUTF8(texto) + 1;
    var memoria = _malloc(largo);
    stringToUTF8(texto, memoria, largo);
    return memoria;
  },
});
