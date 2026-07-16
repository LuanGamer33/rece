const express = require('express');
const cors = require('cors');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());

// Servir archivos estáticos del frontend si es necesario (útil para despliegue unificado)
app.use(express.static(path.join(__dirname)));

// Conexión a SQLite
const dbPath = path.join(__dirname, 'recetas.db');
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Error al abrir la base de datos:', err.message);
  } else {
    console.log('Conectado a la base de datos SQLite en:', dbPath);
    initializeDatabase();
  }
});

// Inicializar la tabla
function initializeDatabase() {
  db.run(`
    CREATE TABLE IF NOT EXISTS recipes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      ingredients TEXT NOT NULL,
      instructions TEXT NOT NULL,
      prep_time TEXT,
      temperature TEXT,
      tip TEXT
    )
  `, (err) => {
    if (err) {
      console.error('Error al crear la tabla recipes:', err.message);
    } else {
      console.log('Tabla "recipes" lista (creada o ya existente).');
    }
  });
}

// --- Rutas del API ---

// 1. Obtener todas las recetas
app.get('/api/recipes', (req, res) => {
  db.all('SELECT * FROM recipes ORDER BY id DESC', [], (err, rows) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.json(rows);
  });
});

// 2. Agregar una nueva receta
app.post('/api/recipes', (req, res) => {
  const { title, ingredients, instructions, prep_time, temperature, tip } = req.body;
  
  if (!title || !ingredients || !instructions) {
    res.status(400).json({ error: 'Título, ingredientes e instrucciones son requeridos.' });
    return;
  }

  const sql = `
    INSERT INTO recipes (title, ingredients, instructions, prep_time, temperature, tip)
    VALUES (?, ?, ?, ?, ?, ?)
  `;
  const params = [title, ingredients, instructions, prep_time || '', temperature || '', tip || ''];

  db.run(sql, params, function (err) {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.status(201).json({
      id: this.lastID,
      title,
      ingredients,
      instructions,
      prep_time,
      temperature,
      tip
    });
  });
});

// 3. Eliminar una receta
app.delete('/api/recipes/:id', (req, res) => {
  const { id } = req.params;
  
  db.run('DELETE FROM recipes WHERE id = ?', id, function (err) {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    if (this.changes === 0) {
      res.status(404).json({ message: 'Receta no encontrada' });
      return;
    }
    res.json({ message: 'Receta eliminada correctamente', id: parseInt(id) });
  });
});

// Iniciar servidor
app.listen(PORT, () => {
  console.log(`Servidor de recetas corriendo en http://localhost:${PORT}`);
});
