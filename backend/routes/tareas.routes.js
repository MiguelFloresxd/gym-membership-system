const { Router } = require('express');

// CRUD de práctica de la semana 1, trasladado sin cambios desde server.js.
// Lo usa el componente http-demo del frontend. Es público (sin token) y
// guarda los datos en memoria: se pierden al reiniciar el servidor.
const router = Router();

// Arreglo en memoria que simula una base de datos de tareas
let tareas = [
  { id: 1, titulo: 'Preparar informe semanal', completada: false },
  { id: 2, titulo: 'Revisar pull request', completada: true }
];

// GET - listar todas las tareas
router.get('/', (req, res) => {
  res.json(tareas);
});

// GET - obtener una tarea por id
router.get('/:id', (req, res) => {
  const tarea = tareas.find(t => t.id === Number(req.params.id));
  if (!tarea) return res.status(404).json({ error: 'Tarea no encontrada' });
  res.json(tarea);
});

// POST - crear una tarea nueva
router.post('/', (req, res) => {
  const nueva = { id: tareas.length + 1, completada: false, ...req.body };
  tareas.push(nueva);
  res.status(201).json(nueva);
});

// PUT - reemplazar una tarea completa
router.put('/:id', (req, res) => {
  const idx = tareas.findIndex(t => t.id === Number(req.params.id));
  if (idx === -1) return res.status(404).json({ error: 'Tarea no encontrada' });
  tareas[idx] = { id: Number(req.params.id), ...req.body };
  res.json(tareas[idx]);
});

// PATCH - actualizar parcialmente una tarea
router.patch('/:id', (req, res) => {
  const idx = tareas.findIndex(t => t.id === Number(req.params.id));
  if (idx === -1) return res.status(404).json({ error: 'Tarea no encontrada' });
  tareas[idx] = { ...tareas[idx], ...req.body };
  res.json(tareas[idx]);
});

// DELETE - eliminar una tarea
router.delete('/:id', (req, res) => {
  const idx = tareas.findIndex(t => t.id === Number(req.params.id));
  if (idx === -1) return res.status(404).json({ error: 'Tarea no encontrada' });
  const eliminada = tareas.splice(idx, 1);
  res.json({ mensaje: 'Tarea eliminada', tarea: eliminada[0] });
});

module.exports = router;
