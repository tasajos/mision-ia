# Misión IA: Salva una vida

Juego educativo donde estudiantes interactúan con IA real (Claude) para tomar decisiones críticas en emergencias.

## Stack
- **Frontend:** React + Vite + Tailwind CSS (responsive, mobile-first)
- **Backend:** Node.js + Express + MySQL
- **IA:** Anthropic Claude (claude-sonnet-4)

## Estructura
```
mision-ia/
├── backend/      ← Node + Express + MySQL
└── frontend/     ← React + Vite
```

## Instalación

### 1. Backend

```bash
cd backend
npm install
cp .env.example .env
# Edita .env con tus credenciales de MySQL y tu API key de Anthropic
```

Crea la base de datos:
```bash
mysql -u root -p < schema.sql
```

Arranca el servidor:
```bash
npm run dev
# Servidor en http://localhost:3001
```

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
# App en http://localhost:5173
```

## Cómo se usa en clase

1. El profesor abre `http://localhost:5173/admin` en una pantalla grande.
   Aparece el QR + estadísticas en vivo.
2. Los estudiantes escanean el QR con sus celulares.
3. Cada uno ingresa su nombre, elige misión y juega.
4. La IA genera escenarios y opciones únicos por turno (4 turnos por misión).
5. El profesor ve los resultados en tiempo real y puede debatir las decisiones.

## Variables de entorno (backend/.env)

```
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=tu_password
DB_NAME=mision_ia
PORT=3001
ANTHROPIC_API_KEY=sk-ant-xxxxx
```

Obtén tu API key en https://console.anthropic.com/

## Notas para acceso desde celulares en la misma red WiFi

Cuando arranques `vite` con `--host`, Vite imprimirá una URL del tipo
`http://192.168.x.x:5173`. Esa URL es la que tienes que poner en el QR para
que los celulares de los estudiantes (en la misma red) puedan acceder.

Edita `frontend/src/pages/Admin.jsx` y reemplaza `window.location.origin` por
la IP local si es necesario, o ejecuta el panel admin desde la misma máquina
y red.

Para producción real (no LAN), sube backend a un VPS y frontend a Vercel/Netlify.
