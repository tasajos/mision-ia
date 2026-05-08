import Anthropic from '@anthropic-ai/sdk';
import 'dotenv/config';

const client = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

const MODEL = 'claude-sonnet-4-20250514';

/**
 * Genera el primer escenario de la misión.
 * Devuelve: { scenario: string, options: [{id, text}] }
 */
export async function generarEscenarioInicial(missionContext, missionTitle) {
  const systemPrompt = `Eres una IA de asistencia en emergencias dentro de un juego educativo para estudiantes de colegio (12-17 años).
Tu rol: presentar situaciones críticas y opciones de decisión de forma clara, breve y educativa.
Hablas en español, en tono cercano pero serio. La situación debe ser tensa pero NO traumática (sin sangre explícita ni descripciones gráficas).
Importante: actúas como una IA real que ayuda al estudiante. Puedes equivocarte ocasionalmente o tener información limitada (esto es parte del aprendizaje: las IA no son infalibles).`;

  const userPrompt = `Misión: ${missionTitle}
Contexto: ${missionContext}

Genera el PRIMER turno del juego. Responde SOLO en JSON con este formato exacto:
{
  "scenario": "Descripción de 2-3 frases de la situación inicial. Pon al estudiante en la escena.",
  "options": [
    {"id": "A", "text": "Primera opción de acción (clara y específica)"},
    {"id": "B", "text": "Segunda opción de acción"},
    {"id": "C", "text": "Tercera opción de acción"}
  ]
}

Las 3 opciones deben ser plausibles, pero solo 1-2 son realmente correctas. Que el estudiante tenga que pensar.`;

  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 1000,
    system: systemPrompt,
    messages: [{ role: 'user', content: userPrompt }],
  });

  const text = response.content[0].text;
  return parseJSON(text);
}

/**
 * Evalúa la decisión del estudiante y genera el siguiente turno (o el desenlace).
 */
export async function evaluarDecisionYContinuar({
  missionTitle,
  missionContext,
  history,           // array de {scenario, options, choice_made}
  currentTurn,
  maxTurns = 4,
}) {
  const isFinalTurn = currentTurn >= maxTurns;

  const systemPrompt = `Eres una IA de asistencia en emergencias dentro de un juego educativo en español para estudiantes de colegio.
Evalúas decisiones de forma educativa: explicas por qué fue buena o mala, sin regañar.
Mantén tono cercano y claro. NO uses contenido gráfico ni traumático.`;

  const historyText = history.map((h, i) =>
    `Turno ${i + 1}:
Situación: ${h.scenario_text}
Opciones: ${JSON.stringify(h.options)}
Eligió: ${h.choice_made}`
  ).join('\n\n');

  const userPrompt = isFinalTurn
    ? `Misión: ${missionTitle}
Contexto: ${missionContext}

Historial de decisiones del estudiante:
${historyText}

Este es el TURNO FINAL. Genera el desenlace de la historia. Responde SOLO en JSON:
{
  "evaluation": "Evaluación corta (1-2 frases) de la última decisión.",
  "is_correct": true o false,
  "final_outcome": "saved" o "lost",
  "final_narrative": "Cierre narrativo de 3-4 frases que cuente cómo terminó la situación, basado en la suma de todas las decisiones.",
  "lesson": "Una frase con la lección educativa principal."
}

Si tomó al menos 60% de buenas decisiones → final_outcome: "saved". Si no → "lost".`
    : `Misión: ${missionTitle}
Contexto: ${missionContext}

Historial de decisiones del estudiante:
${historyText}

Genera el SIGUIENTE turno basándote en la decisión que acaba de tomar. Responde SOLO en JSON:
{
  "evaluation": "Evaluación corta (1-2 frases) de la decisión que acaba de tomar. Sé honesto pero educativo.",
  "is_correct": true o false,
  "scenario": "Descripción de la nueva situación (consecuencia de la decisión anterior). 2-3 frases.",
  "options": [
    {"id": "A", "text": "..."},
    {"id": "B", "text": "..."},
    {"id": "C", "text": "..."}
  ]
}`;

  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 1500,
    system: systemPrompt,
    messages: [{ role: 'user', content: userPrompt }],
  });

  const text = response.content[0].text;
  return parseJSON(text);
}

/**
 * Extrae JSON del texto que devuelve la IA, tolerando markdown fences.
 */
function parseJSON(text) {
  const cleaned = text
    .replace(/```json\s*/gi, '')
    .replace(/```\s*/g, '')
    .trim();
  // Buscar el primer { y el último } por si la IA agregó texto extra
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end === -1) {
    throw new Error('La IA no devolvió JSON válido: ' + text);
  }
  return JSON.parse(cleaned.slice(start, end + 1));
}
