# 🃏 DESCONFIADO | Juego de Cartas en Vivo

¡Bienvenido a **Desconfiado**! Un juego de cartas multijugador en tiempo real basado en el engaño, la estrategia y la velocidad. Desarrollado con **Node.js**, **Socket.io** y una interfaz moderna con **Vanilla CSS**.

## 🚀 Características

- **Multijugador en Tiempo Real**: Chat en vivo y jugadas instantáneas mediante WebSockets.
- **Visuales Premium**: Efectos de cartas en 3D, pilas de descarte realistas y modo oscuro.
- **Persistencia de Sesión**: ¿Recargaste la página? No pasa nada, el sistema te reconecta automáticamente a tu partida.
- **Reglas Automatizadas**: Detección de cuartetos y validación de turnos estricta.

## 🛠️ Instalación y Uso

### Requisitos

- [Node.js](https://nodejs.org/) (v16 o superior recomendado)

### Pasos

1. Clona o descarga este repositorio.
2. Abre una terminal en la carpeta del proyecto.
3. Instala las dependencias:
   ```bash
   npm install
   ```
4. Inicia el servidor:
   ```bash
   npm start
   ```
5. Abre en tu navegador: `http://localhost:3000`

## 📖 Reglas del Juego

### Objetivo

Ser el primero en quedarse sin cartas en la mano.

### Dinámica

- Se reparten **todas** las cartas entre los jugadores (3-4).
- Si tienes 4 cartas del mismo número, se descartan automáticamente al pozo.
- En tu turno, debes bajar 1 o 2 cartas y declarar su número (ej: "Dos Reyes").
- **El Engaño**: No es obligatorio que las cartas que bajas coincidan con lo que declaras. ¡Puedes mentir!
- **¡SOSPECHOSO!**: Únicamente el jugador siguiente puede dudar. Si duda y mentiste, recoges todo el pozo. Si duda y dijiste la verdad, él recoge todo el pozo.

## 💻 Tecnologías Utilizadas

- **Backend**: Node.js, Express, Socket.io
- **Frontend**: HTML5, CSS3 (Glassmorphism), JavaScript (ES6+)
- **Fuentes**: Google Fonts (Outfit)

## 🎨 Diseño

El proyecto utiliza una estética **Dark Mode** con gradientes radiales y efectos de desenfoque (_backdrop-filter_) para una experiencia de usuario moderna y fluida.

---

Desarrollado por Liao Miguel para amigos con ❤️ | [Liao.com.ar](https://liao.com.ar)
