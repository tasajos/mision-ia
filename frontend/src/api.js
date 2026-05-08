import axios from 'axios';

// En dev, vite hace proxy de /api → localhost:3001
// En producción, configurar la URL del backend aquí
const api = axios.create({
  baseURL: '/api',
  timeout: 60000, // 60s porque la IA puede tardar
});

export const getMissions = () => api.get('/missions').then(r => r.data);

export const getConfig = () => api.get('/config').then(r => r.data);

export const startSession = (data) =>
  api.post('/sessions', data).then(r => r.data);

export const sendDecision = (sessionId, choiceId) =>
  api.post(`/sessions/${sessionId}/decide`, { choice_id: choiceId }).then(r => r.data);

export const sendTimeout = (sessionId) =>
  api.post(`/sessions/${sessionId}/timeout`).then(r => r.data);

export const closeAllSessions = (adminToken) =>
  api.post('/admin/close-all-sessions', {}, {
    headers: { 'X-Admin-Token': adminToken || '' },
  }).then(r => r.data);

export const resetGame = (adminToken) =>
  api.post('/admin/reset', {}, {
    headers: { 'X-Admin-Token': adminToken || '' },
  }).then(r => r.data);

export const getResults = () => api.get('/results').then(r => r.data);
