# Usar una imagen ligera de Node.js
FROM node:18-slim

# Crear directorio de trabajo
WORKDIR /app

# Copiar archivos de dependencias
COPY package*.json ./

# Instalar solo dependencias de producción
RUN npm install --production

# Copiar el resto de los archivos del proyecto
COPY . .

# Exponer el puerto que usará Fly.io (por defecto 3000 o el que asigne la variable PORT)
EXPOSE 3000

# Comando para iniciar la aplicación
CMD ["npm", "start"]
