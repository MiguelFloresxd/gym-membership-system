const SocioModel = require('../models/socio.model');
const RostroModel = require('../models/rostro.model');
const ConfiguracionModel = require('../models/configuracion.model');
const { camposDesconocidos } = require('../utils/validacion');
const { normalizar, coseno, peorParecidoEntrePares, esVectorValido } = require('../utils/similitud');

const MUESTRAS_MINIMAS = 3; // como el sistema original: con menos, el registro no es confiable
const MUESTRAS_MAXIMAS = 10;
const FOTO_MAXIMA_BYTES = 100 * 1024; // un recorte de 112x112 pesa unos 5 KB

// "data:image/jpeg;base64,/9j/..." -> Buffer, o null si no es un JPEG.
function leerFoto(texto) {
  if (typeof texto !== 'string') return null;
  const base64 = texto.replace(/^data:image\/jpeg;base64,/, '');
  const bytes = Buffer.from(base64, 'base64');
  // Todo JPEG empieza con los bytes FF D8.
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  return bytes;
}

const RostrosController = {
  // POST /api/socios/:id/rostro   { muestras: [[128 números] x 5], foto: "data:image/jpeg;base64,..." }
  // Lo usa recepción desde la ficha, con el socio frente a la cámara.
  //   201 registrado (reemplaza las muestras anteriores)
  //   400 datos mal formados · 404 socio · 409 papelera o rostro de OTRO socio
  //   422 las muestras no son todas de la misma persona
  async registrar(req, res) {
    const cuerpo = req.body ?? {};
    const desconocidos = camposDesconocidos(cuerpo, ['muestras', 'foto']);
    if (desconocidos.length > 0) {
      return res.status(400).json({ mensaje: `Campo no permitido: ${desconocidos.join(', ')}` });
    }

    const socio = await SocioModel.buscarPorId(Number(req.params.id));
    if (!socio) return res.status(404).json({ mensaje: 'Socio no encontrado' });
    if (socio.enPapelera) {
      return res.status(409).json({ mensaje: 'El socio está en la papelera. Restáuralo antes de registrar su rostro' });
    }

    const { muestras } = cuerpo;
    if (!Array.isArray(muestras) || muestras.length < MUESTRAS_MINIMAS || muestras.length > MUESTRAS_MAXIMAS) {
      return res.status(400).json({ mensaje: `Se necesitan entre ${MUESTRAS_MINIMAS} y ${MUESTRAS_MAXIMAS} muestras` });
    }
    if (!muestras.every(esVectorValido)) {
      return res.status(400).json({ mensaje: 'Cada muestra debe ser un vector de 128 números' });
    }

    let foto = null;
    if (cuerpo.foto !== undefined && cuerpo.foto !== null) {
      foto = leerFoto(cuerpo.foto);
      if (!foto) return res.status(400).json({ mensaje: 'La foto debe ser una imagen JPEG' });
      if (foto.length > FOTO_MAXIMA_BYTES) return res.status(400).json({ mensaje: 'La foto pesa más de 100 KB' });
    }

    const vectores = muestras.map(normalizar);
    const { umbralRostro } = await ConfiguracionModel.obtener();

    // 1. Las muestras entre sí. Si en algún instante se coló otra cara, el par
    //    más distinto no llega ni al umbral con el que se autoriza un ingreso.
    const peorParecido = peorParecidoEntrePares(vectores);
    if (peorParecido < umbralRostro) {
      return res.status(422).json({
        mensaje: 'Las muestras no son todas de la misma persona. Repite el registro con solo el socio frente a la cámara',
        peorParecido: Number(peorParecido.toFixed(3)),
      });
    }

    // 2. Contra los demás socios: ¿esta cara ya está registrada a nombre de otro?
    for (const guardado of await RostroModel.todos()) {
      if (guardado.socioId === socio.id) continue; // sus propias muestras viejas se reemplazan
      if (vectores.some((v) => coseno(v, guardado.vector) >= umbralRostro)) {
        const otro = await SocioModel.buscarPorId(guardado.socioId);
        return res.status(409).json({
          mensaje: `Este rostro ya está registrado a nombre de ${otro ? otro.nombreCompleto : 'otro socio'}. No se guardó nada`,
          socioId: guardado.socioId,
        });
      }
    }

    // 3. Se guardan (reemplazando el juego anterior) y la foto de la ficha.
    await RostroModel.reemplazar(socio.id, vectores, req.usuario.id);
    if (foto) await RostroModel.guardarFoto(socio.id, foto);

    return res.status(201).json({
      socioId: socio.id,
      muestras: vectores.length,
      peorParecido: Number(peorParecido.toFixed(3)),
    });
  },

  // DELETE /api/socios/:id/rostro  -> 204. Borra muestras y foto: el socio
  // vuelve a marcar solo con DNI.
  async borrar(req, res) {
    const socio = await SocioModel.buscarPorId(Number(req.params.id));
    if (!socio) return res.status(404).json({ mensaje: 'Socio no encontrado' });

    const borradas = await RostroModel.borrarDeSocio(socio.id);
    await RostroModel.borrarFoto(socio.id);
    if (borradas === 0) {
      return res.status(404).json({ mensaje: 'El socio no tiene un rostro registrado' });
    }
    return res.status(204).end();
  },
};

module.exports = RostrosController;
