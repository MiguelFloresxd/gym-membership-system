const PagoModel = require('../models/pago.model');
const MembresiaModel = require('../models/membresia.model');
const { camposDesconocidos } = require('../utils/validacion');
const { hoy, esFechaValida } = require('../utils/fechas');

const CAMPOS_DEL_PAGO = ['monto', 'metodo', 'fechaPago'];
const METODOS = ['efectivo', 'yape', 'tarjeta', 'transferencia'];

const PagosController = {
  // GET /api/membresias/:id/pagos
  async listarDeMembresia(req, res) {
    const membresiaId = Number(req.params.id);
    if (!(await MembresiaModel.buscarPorId(membresiaId))) {
      return res.status(404).json({ mensaje: 'Membresía no encontrada' });
    }
    return res.json(await PagoModel.listarPorMembresia(membresiaId));
  },

  // POST /api/membresias/:id/pagos   { monto, metodo?, fechaPago? }
  // Se paga UNA membresía: la URL dice cuál.
  async registrar(req, res) {
    const membresiaId = Number(req.params.id);
    const membresia = await MembresiaModel.buscarPorId(membresiaId);
    if (!membresia) {
      return res.status(404).json({ mensaje: 'Membresía no encontrada' });
    }

    const cuerpo = req.body ?? {};
    const desconocidos = camposDesconocidos(cuerpo, CAMPOS_DEL_PAGO);
    if (desconocidos.length > 0) {
      return res.status(400).json({ mensaje: `Campo no permitido: ${desconocidos.join(', ')}` });
    }

    // Un pago de 0 o negativo no es un pago. Pagar MÁS que el saldo sí se
    // permite: queda como saldo a favor (un adelanto).
    const { monto } = cuerpo;
    if (typeof monto !== 'number' || monto <= 0) {
      return res.status(400).json({ mensaje: 'monto debe ser un número mayor que 0' });
    }

    const metodo = cuerpo.metodo ?? 'efectivo';
    if (!METODOS.includes(metodo)) {
      return res.status(400).json({ mensaje: `metodo solo admite: ${METODOS.join(', ')}` });
    }

    const fechaPago = cuerpo.fechaPago ?? hoy();
    if (!esFechaValida(fechaPago)) {
      return res.status(400).json({ mensaje: 'fechaPago debe ser una fecha real con el formato YYYY-MM-DD' });
    }
    if (fechaPago > hoy()) {
      return res.status(400).json({ mensaje: 'No se puede registrar un pago con fecha futura' });
    }

    // Una membresía congelada o vencida también se cobra: congelar pausa
    // los días, no la deuda.
    const pago = await PagoModel.crear({
      membresiaId,
      monto: Math.round(monto * 100) / 100,
      metodo,
      fechaPago,
    });

    return res.status(201).location(`/api/pagos/${pago.id}`).json(pago);
  },

  // DELETE /api/pagos/:id
  // Borrado FÍSICO. Un pago mal digitado (S/ 500 en lugar de S/ 50) se
  // corrige borrándolo y registrándolo de nuevo. A diferencia de un socio,
  // no tiene sentido una papelera: nadie va a querer "restaurar" un error.
  async eliminar(req, res) {
    const id = Number(req.params.id);
    if (!(await PagoModel.buscarPorId(id))) {
      return res.status(404).json({ mensaje: 'Pago no encontrado' });
    }

    await PagoModel.eliminar(id);
    return res.status(204).send();
  },
};

module.exports = PagosController;
